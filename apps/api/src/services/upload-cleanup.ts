import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { query } from "../domain.ts";
import { deleteObject, objectStorageReady } from "./object-storage.ts";

export async function cleanupExpiredUploads(db: Database) {
  if (!objectStorageReady("r2")) return;
  const rows = await query<{ id: string; staging_key: string }>(
    db,
    sql`SELECT id,staging_key FROM media_uploads WHERE expires_at<now() ORDER BY expires_at LIMIT 3`,
  );
  await Promise.allSettled(
    rows.map(async (row) => {
      await deleteObject(row.staging_key, "r2");
      await db.execute(sql`DELETE FROM media_uploads WHERE id=${row.id} AND expires_at<now()`);
    }),
  );
}
