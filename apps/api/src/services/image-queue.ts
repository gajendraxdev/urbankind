import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { aiReady, integrationSettings } from "./integration-settings.ts";
import { query } from "../domain.ts";
import { getImage } from "./storage.ts";
import { analyseImage } from "./vision.ts";
export async function processNextJob(db: Database) {
  const { settings, revision } = await integrationSettings(db);
  if (!aiReady(settings)) return false;
  await db.transaction(async (tx) => {
    const stale = await query<{ issue_id: number }>(
      tx,
      sql`UPDATE image_jobs SET status='failed',error='Worker lease expired after the final attempt.' WHERE status='processing' AND locked_at<now()-interval '2 minutes' AND attempts>=3 RETURNING issue_id`,
    );
    for (const row of stale)
      await tx.execute(sql`UPDATE issues SET analysis_status='failed' WHERE id=${row.issue_id}`);
  });
  // One atomic claim; stale leases recover after a crashed worker.
  const [job] = await query<{ id: number; issue_id: number; attempts: number }>(
    db,
    sql`
    UPDATE image_jobs SET status='processing',attempts=attempts+1,locked_at=now()
    WHERE id=(SELECT id FROM image_jobs WHERE
      ((status='queued' AND available_at<=now()) OR (status='processing' AND locked_at<now()-interval '2 minutes'))
      AND attempts<3 ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,
  );
  if (!job) return false;
  try {
    const [image] = await query<{ key: string; mime: string; provider: string }>(
      db,
      sql`SELECT m.* FROM media m JOIN issues i ON i.photo_url=m.key WHERE i.id=${job.issue_id}`,
    );
    if (!image) throw new Error("Image metadata is missing.");
    const result = await analyseImage(
      await getImage(image.key, image.provider),
      image.mime,
      settings.ai,
    );
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`UPDATE issues SET analysis=${JSON.stringify({ ...result, provider: "openai", model: settings.ai.model, settingsRevision: revision, analysedAt: new Date().toISOString() })}::jsonb,analysis_status='completed' WHERE id=${job.issue_id}`,
      );
      await tx.execute(sql`UPDATE image_jobs SET status='completed',error=NULL WHERE id=${job.id}`);
    });
  } catch {
    const failed = job.attempts >= 3;
    await db.execute(
      sql`UPDATE image_jobs SET status=${failed ? "failed" : "queued"},error='Analysis failed. Check provider configuration or retry later.',available_at=now()+interval '30 seconds' WHERE id=${job.id}`,
    );
    await db.execute(
      sql`UPDATE issues SET analysis_status=${failed ? "failed" : "queued"} WHERE id=${job.issue_id}`,
    );
  }
  return true;
}
