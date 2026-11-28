import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database } from "@urbankind/db";
import { query } from "../domain.ts";
import { config } from "../config.ts";
import { emailReady, integrationSettings } from "./integration-settings.ts";
import { sendEmail } from "./email.ts";

export async function processNextNotification(db: Database) {
  const { settings } = await integrationSettings(db);
  if (!emailReady(settings)) return false;
  await db.execute(
    sql`UPDATE notification_deliveries SET status='failed',error='Delivery attempts exhausted.',lease=NULL WHERE status='processing' AND locked_at<now()-interval '2 minutes' AND attempts>=5`,
  );
  const lease = randomUUID();
  const [job] = await query<{ notification_id: number; attempts: number }>(
    db,
    sql`UPDATE notification_deliveries SET status='processing',attempts=attempts+1,lease=${lease},locked_at=now()
    WHERE notification_id=(SELECT notification_id FROM notification_deliveries WHERE attempts<5 AND
      ((status='pending' AND available_at<=now()) OR (status='processing' AND locked_at<now()-interval '2 minutes'))
      ORDER BY available_at,notification_id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING notification_id,attempts`,
  );
  if (!job) return false;
  try {
    const [notice] = await query<{
      user_id: string;
      title: string;
      href: string;
      expired: boolean;
      notification_emails: boolean;
      kind: string;
      invitation_valid: boolean | null;
    }>(
      db,
      sql`SELECT n.user_id,n.title,n.href,n.kind,n.created_at<now()-interval '3 days' AS expired,
        COALESCE(p.notification_emails,n.kind='organisation_invitation' AND i.id IS NOT NULL) AS notification_emails,
        CASE WHEN n.kind='organisation_invitation' THEN i.status='pending' AND i.expires_at>now() AND i.email=n.user_id ELSE true END AS invitation_valid
        FROM notifications n LEFT JOIN profiles p ON p.user_id=n.user_id
        JOIN notification_deliveries d ON d.notification_id=n.id
        LEFT JOIN organisation_invitations i ON i.id=d.invitation_id WHERE n.id=${job.notification_id}`,
    );
    if (
      !notice ||
      !notice.notification_emails ||
      !notice.invitation_valid ||
      notice.kind === "discussion" ||
      notice.expired
    ) {
      await db.execute(
        sql`UPDATE notification_deliveries SET status='skipped',lease=NULL WHERE notification_id=${job.notification_id} AND lease=${lease}`,
      );
      return true;
    }
    const origin = new URL(config.webOrigin);
    const destination = new URL(notice.href, origin);
    if (
      destination.origin !== origin.origin ||
      !notice.href.startsWith("/") ||
      notice.href.startsWith("//")
    )
      throw new Error("Invalid notification destination.");
    const id = createHash("sha256").update(`${origin.origin}:${job.notification_id}`).digest("hex");
    await sendEmail(
      notice.user_id,
      {
        subject:
          notice.kind === "organisation_invitation"
            ? "Invitation to join an UrbanKind team"
            : "UrbanKind update",
        text: `${notice.title}\n\n${notice.kind === "organisation_invitation" ? `Sign in or create an UrbanKind account with ${notice.user_id} to respond. Joining is optional.\n\n` : ""}View the update: ${destination.href}\n\nManage email updates: ${new URL("/settings?section=Notifications", origin).href}\n`,
      },
      settings,
      {
        messageId: `<notification-${id}@${origin.hostname}>`,
        idempotencyKey: `notification/${id}`,
      },
    );
    await db.execute(
      sql`UPDATE notification_deliveries SET status='sent',sent_at=now(),error=NULL,lease=NULL WHERE notification_id=${job.notification_id} AND lease=${lease} AND status='processing'`,
    );
  } catch {
    const delay = Math.min(3600, 30 * 2 ** (job.attempts - 1));
    await db.execute(
      sql`UPDATE notification_deliveries SET status=${job.attempts >= 5 ? "failed" : "pending"},error='Email delivery was not accepted. Check the configured provider.',available_at=now()+${delay}*interval '1 second',lease=NULL WHERE notification_id=${job.notification_id} AND lease=${lease} AND status='processing'`,
    );
  }
  return true;
}
