import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";

/** Executes a cheap query against each critical migrated field, without exposing metadata. */
export async function databaseReady(db: Database) {
  await db.execute(sql`SELECT publication_status FROM issues LIMIT 0`);
  await db.execute(sql`SELECT revision,completion_photo FROM missions LIMIT 0`);
  await db.execute(sql`SELECT status,revision FROM resource_pledges LIMIT 0`);
  await db.execute(sql`SELECT id FROM privacy_requests LIMIT 0`);
  await db.execute(sql`SELECT team_revision FROM organisations LIMIT 0`);
  await db.execute(sql`SELECT avatar_source FROM profiles LIMIT 0`);
  await db.execute(sql`SELECT notification_emails FROM profiles LIMIT 0`);
  await db.execute(sql`SELECT kind FROM notifications LIMIT 0`);
  await db.execute(sql`SELECT lease,status FROM notification_deliveries LIMIT 0`);
  await db.execute(sql`SELECT invitation_id FROM notification_deliveries LIMIT 0`);
  await db.execute(sql`SELECT expires_at FROM organisation_invitations LIMIT 0`);
  await db.execute(sql`SELECT decided_by FROM organisation_join_requests LIMIT 0`);
  await db.execute(sql`SELECT enabled,revision FROM organisation_support_settings LIMIT 0`);
  await db.execute(sql`SELECT mode,status,request_key FROM donation_orders LIMIT 0`);
  await db.execute(sql`SELECT variant_version FROM media LIMIT 0`);
  await db.execute(sql`SELECT lease,picture_url FROM google_photo_jobs LIMIT 0`);
}
