import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { mediaVariantVersion } from "@urbankind/shared";
import { query } from "../domain.ts";
import { originalImageKey } from "./image-variants.ts";
import { getImage, writeImageVariants } from "./storage.ts";

/** Explicit, bounded maintenance; never runs on startup or in a page request. */
export async function backfillMediaVariants(
  db: Database,
  { limit = 20, after = "" }: { limit?: number; after?: string } = {},
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Choose a backfill batch between 1 and 100 images.");
  if (after) originalImageKey(after);
  let attempted = 0,
    completed = 0,
    failed = 0,
    cursor = after;
  for (; attempted < limit;) {
    let selected = "";
    try {
      const found = await db.transaction(async (tx) => {
        const [image] = await query<{ key: string; provider: string }>(
          tx,
          sql`SELECT key,provider FROM media WHERE variant_version<${mediaVariantVersion} AND NOT deleting AND key>${cursor} ORDER BY key LIMIT 1 FOR UPDATE SKIP LOCKED`,
        );
        if (!image) return false;
        selected = image.key;
        originalImageKey(image.key);
        const bytes = await getImage(image.key, image.provider);
        await writeImageVariants(image.key, bytes, image.provider);
        await tx.execute(
          sql`UPDATE media SET variant_version=${mediaVariantVersion} WHERE key=${image.key}`,
        );
        return true;
      });
      if (!found) break;
      completed++;
    } catch (error) {
      if (!selected) throw error;
      failed++;
    }
    attempted++;
    cursor = selected;
  }
  // Failed rows retain version 0. Restart without a cursor to retry after recovery.
  return { attempted, completed, failed, nextCursor: attempted === limit ? cursor : null };
}
