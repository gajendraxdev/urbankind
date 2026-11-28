import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query } from "../domain.ts";
import { notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { notificationSnapshot, unreadCount } from "../services/notifications.ts";
const positiveId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export async function notificationRoutes(app: FastifyInstance) {
  app.get("/notifications", async (request, reply) => {
    const user = requireViewer(request);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await notificationSnapshot(app.db, user.id));
  });
  app.post("/notifications/:id/read", async (request, reply) => {
    const user = requireViewer(request),
      id = positiveId.parse(Number((request.params as { id: string }).id));
    const result = await app.db.transaction(async (tx) => {
      const rows = await query(
        tx,
        sql`UPDATE notifications SET read=true WHERE id=${id} AND user_id=${user.id} RETURNING id`,
      );
      if (!rows.length) throw notFound("Notification not found.");
      return { saved: true, unreadCount: await unreadCount(tx, user.id) };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(result);
  });
  app.post("/notifications/read", async (request, reply) => {
    const user = requireViewer(request),
      body = z
        .object({ throughId: positiveId.optional() })
        .strict()
        .parse(request.body ?? {});
    const result = await app.db.transaction(async (tx) => {
      const [latest] = await query<{ id: number | null }>(
        tx,
        sql`SELECT max(id) AS id FROM notifications WHERE user_id=${user.id}`,
      );
      const throughId = body.throughId ?? (latest.id === null ? null : Number(latest.id));
      if (throughId !== null)
        await tx.execute(
          sql`UPDATE notifications SET read=true WHERE user_id=${user.id} AND id<=${throughId} AND NOT read`,
        );
      return { saved: true, throughId, unreadCount: await unreadCount(tx, user.id) };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(result);
  });
  app.patch("/me/notification-preferences", async (request, reply) => {
    const user = requireViewer(request),
      body = z.object({ email: z.boolean() }).strict().parse(request.body);
    await app.db.execute(
      sql`UPDATE profiles SET notification_emails=${body.email} WHERE user_id=${user.id}`,
    );
    return reply.data({ saved: true, email: body.email });
  });
}
