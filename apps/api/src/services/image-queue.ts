import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { aiReady, integrationSettings } from "./integration-settings.ts";
import { query } from "../domain.ts";
import { reportImage } from "./report-image.ts";
import { analyseImage } from "./vision.ts";
import { notifyUsers } from "./notifications.ts";

async function recordAnalysisFailure(tx: Pick<Database, "execute">, issueId: number) {
  const [issue] = await query<{
    reporter_id: string | null;
    slug: string;
    publication_status: string;
  }>(
    tx,
    sql`UPDATE issues SET analysis_status='failed',publication_status=CASE WHEN publication_status='pending' THEN 'review' ELSE publication_status END WHERE id=${issueId} AND analysis_status<>'failed' RETURNING reporter_id,slug,publication_status`,
  );
  if (issue?.publication_status === "review")
    await notifyUsers(tx, [issue.reporter_id], {
      title: "Your report needs a publication review after photo analysis could not complete.",
      href: `/issues/${issue.slug}`,
      kind: "report_status",
    });
}
export async function processNextJob(db: Database) {
  const { settings, revision } = await integrationSettings(db);
  if (!aiReady(settings)) return false;
  await db.transaction(async (tx) => {
    const stale = await query<{ issue_id: number }>(
      tx,
      sql`UPDATE image_jobs SET status='failed',error='Worker lease expired after the final attempt.' WHERE status='processing' AND locked_at<now()-interval '2 minutes' AND attempts>=3 RETURNING issue_id`,
    );
    for (const row of stale) await recordAnalysisFailure(tx, row.issue_id);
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
    const [image] = await query<{
      key: string | null;
      mime: string | null;
      provider: string | null;
      photo_url: string;
      title: string;
      summary: string;
      category: string;
      address: string;
      neighbourhood: string;
      reporter_id: string | null;
      slug: string;
    }>(
      db,
      sql`SELECT m.key,m.mime,m.provider,i.photo_url,i.title,i.summary,i.category,i.address,i.neighbourhood,i.reporter_id,i.slug FROM issues i LEFT JOIN media m ON i.photo_url=m.key OR i.photo_url=('/uploads/' || m.key) OR i.photo_url=('/media/' || m.key) WHERE i.id=${job.issue_id}`,
    );
    if (!image) throw new Error("Image metadata is missing.");
    const source = await reportImage(image);
    const result = await analyseImage(source.bytes, source.mime, settings.ai, {
      title: image.title,
      summary: image.summary,
      category: image.category,
      address: image.address,
      neighbourhood: image.neighbourhood,
    });
    await db.transaction(async (tx) => {
      const claim = await query(
        tx,
        sql`UPDATE image_jobs SET status='completed',error=NULL WHERE id=${job.id} AND status='processing' AND attempts=${job.attempts} RETURNING id`,
      );
      if (!claim.length) return;
      const publication = result.relevant && !result.containsPersonalData ? "published" : "review";
      const changed = await query(
        tx,
        sql`UPDATE issues SET publication_status=${publication} WHERE id=${job.issue_id} AND publication_status='pending' RETURNING id`,
      );
      await tx.execute(
        sql`UPDATE issues SET analysis=${JSON.stringify({ ...result, provider: "openai", model: settings.ai.model, settingsRevision: revision, analysedAt: new Date().toISOString() })}::jsonb,analysis_status='completed' WHERE id=${job.issue_id}`,
      );
      if (changed.length) {
        await tx.execute(
          sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${job.issue_id},${publication === "published" ? "Published" : "Needs review"},${publication === "published" ? "Photo and description passed the automated relevance check. This does not verify the location or physical outcome." : "The automated check could not approve publication. An administrator can review this submission."},now())`,
        );
        await notifyUsers(tx, [image.reporter_id], {
          title:
            publication === "published"
              ? "Your report was published."
              : "Your report needs a publication review.",
          href: `/issues/${image.slug}`,
          kind: "report_status",
        });
      }
    });
  } catch {
    const failed = job.attempts >= 3;
    await db.transaction(async (tx) => {
      const claim = await query(
        tx,
        sql`UPDATE image_jobs SET status=${failed ? "failed" : "queued"},error='Analysis failed. Check provider configuration or retry later.',available_at=now()+interval '30 seconds' WHERE id=${job.id} AND status='processing' AND attempts=${job.attempts} RETURNING id`,
      );
      if (claim.length) {
        if (failed) await recordAnalysisFailure(tx, job.issue_id);
        else
          await tx.execute(
            sql`UPDATE issues SET analysis_status='queued' WHERE id=${job.issue_id}`,
          );
      }
    });
  }
  return true;
}
