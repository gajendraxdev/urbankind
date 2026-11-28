import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { query } from "../domain.ts";
import { googlePhotoUrl, importGoogleProfilePhoto } from "./google-profile-photo.ts";

/** Only verified OAuth claims reach this queue. Manual photo choices always win. */
export async function enqueueGooglePhoto(db: Database, userId: string, picture: unknown) {
  const url = googlePhotoUrl(picture);
  if (!url) return;
  await db.execute(sql`INSERT INTO google_photo_jobs(user_id,picture_url)
    SELECT user_id,${url.href} FROM profiles WHERE user_id=${userId} AND avatar_key='' AND avatar_source=''
    ON CONFLICT(user_id) DO UPDATE SET picture_url=excluded.picture_url,status='pending',attempts=0,available_at=now()
    WHERE google_photo_jobs.status IN ('failed','completed')`);
}

/** One bounded import at a time; crashed workers recover a five-minute lease. */
export async function processNextGooglePhoto(db: Database, fetcher: typeof fetch = fetch) {
  await db.execute(sql`UPDATE google_photo_jobs SET status='failed',lease=NULL,picture_url=''
    WHERE status='processing' AND locked_at<now()-interval '5 minutes' AND attempts>=3`);
  const lease = randomUUID();
  const [job] = await query<{ user_id: string; picture_url: string; attempts: number }>(
    db,
    sql`UPDATE google_photo_jobs SET status='processing',attempts=attempts+1,lease=${lease},locked_at=now()
    WHERE user_id=(SELECT user_id FROM google_photo_jobs WHERE attempts<3 AND
      ((status='pending' AND available_at<=now()) OR (status='processing' AND locked_at<now()-interval '5 minutes'))
      ORDER BY available_at,user_id FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING user_id,picture_url,attempts`,
  );
  if (!job) return false;
  const result = await importGoogleProfilePhoto(db, job.user_id, job.picture_url, fetcher);
  const retry = result === "unavailable" && job.attempts < 3;
  await db.execute(sql`UPDATE google_photo_jobs SET status=${retry ? "pending" : result === "unavailable" ? "failed" : "completed"},
    picture_url=${retry ? job.picture_url : ""},lease=NULL,available_at=now()+interval '30 seconds'
    WHERE user_id=${job.user_id} AND lease=${lease} AND status='processing'`);
  return true;
}
