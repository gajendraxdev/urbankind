import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { query } from "../domain.ts";
import { mediaReferences } from "./media-records.ts";
import { removeImage } from "./storage.ts";

// A seven-day grace period protects unfinished drafts. Claiming and attaching
// share row locks; once claimed, a key cannot be newly attached to a record.
export async function cleanupUnusedMedia(db: Database) {
  const claimed = await db.transaction(async (tx) => {
    const rows = await query<{ key: string; provider: string }>(
      tx,
      sql`
      SELECT m.key,m.provider FROM media m
      WHERE (m.deleting OR m.created_at<now()-interval '7 days')
      AND NOT m.retained
      AND m.cleanup_after<=now()
      AND NOT ${mediaReferences(sql`m.key`)}
      ORDER BY m.created_at LIMIT 3 FOR UPDATE OF m SKIP LOCKED
    `,
    );
    for (const row of rows)
      await tx.execute(
        sql`UPDATE media SET deleting=true,cleanup_after=now()+interval '5 minutes' WHERE key=${row.key}`,
      );
    return rows;
  });
  let removed = 0;
  for (const row of claimed) {
    try {
      await removeImage(row.key, row.provider);
      await db.execute(sql`DELETE FROM media WHERE key=${row.key} AND deleting`);
      removed++;
    } catch {
      // Keep the claim for retry after provider outages or a worker restart.
    }
  }
  return removed;
}
