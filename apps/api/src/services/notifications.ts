import { sql } from "drizzle-orm";
import type { Database } from "@urbankind/db";
import { query } from "../domain.ts";
type Executor = Pick<Database, "execute">;

export async function notifyUsers(
  db: Executor,
  recipients: (string | null | undefined)[],
  event: { title: string; href: string; kind: string },
) {
  for (const recipient of new Set(recipients.filter((id): id is string => !!id)))
    await db.execute(
      sql`INSERT INTO notifications(user_id,title,href,kind) VALUES(${recipient},${event.title},${event.href},${event.kind})`,
    );
}

export async function unreadCount(db: Executor, userId: string) {
  const [row] = await query<{ count: number }>(
    db,
    sql`SELECT count(*)::int AS count FROM notifications WHERE user_id=${userId} AND NOT read`,
  );
  return Number(row.count);
}

export async function notificationSnapshot(db: Executor, userId: string) {
  const [row] = await query<{
    notifications: unknown[];
    unread_count: number;
    latest_id: number | null;
  }>(
    db,
    sql`SELECT
    (SELECT count(*)::int FROM notifications WHERE user_id=${userId} AND NOT read) AS unread_count,
    (SELECT max(id) FROM notifications WHERE user_id=${userId}) AS latest_id,
    COALESCE((SELECT jsonb_agg(n ORDER BY n.created_at DESC,n.id DESC) FROM
      (SELECT id,title,href,kind,read,created_at FROM notifications WHERE user_id=${userId} ORDER BY created_at DESC,id DESC LIMIT 50) n),'[]'::jsonb) AS notifications`,
  );
  return {
    notifications: row.notifications,
    unreadCount: Number(row.unread_count),
    latestId: row.latest_id === null ? null : Number(row.latest_id),
  };
}
