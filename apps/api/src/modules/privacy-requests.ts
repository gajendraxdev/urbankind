import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query } from "../domain.ts";
import { conflict, notFound } from "../errors.ts";
import { requireViewer, requireAdmin } from "./access.ts";

export async function privacyRequestRoutes(app: FastifyInstance) {
  app.get("/me/privacy-requests", async (request, reply) => {
    const user = requireViewer(request);
    const input = z
      .object({ after: z.coerce.number().int().positive().optional() })
      .parse(request.query);
    const rows = await query(
      app.db,
      sql`SELECT id,kind,note,status,response,revision,created_at,updated_at FROM privacy_requests WHERE user_id=${user.id} ${input.after ? sql`AND id>${input.after}` : sql``} ORDER BY id ASC LIMIT 21`,
    );
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      requests: rows.slice(0, 20),
      nextCursor: rows.length > 20 ? Number(rows[19].id) : null,
    });
  });
  app.post("/me/privacy-requests", async (request, reply) => {
    const user = requireViewer(request),
      b = z
        .object({
          kind: z.enum(["access", "export", "deletion", "concern"]),
          note: z.string().trim().min(10).max(2000),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      // Serialise per account, including simultaneous duplicate submissions.
      await tx.execute(sql`SELECT user_id FROM profiles WHERE user_id=${user.id} FOR UPDATE`);
      const existing = await query(
        tx,
        sql`SELECT 1 FROM privacy_requests WHERE user_id=${user.id} AND kind=${b.kind} AND status IN ('open','in_progress')`,
      );
      if (existing.length) throw conflict("You already have an open request of this type.");
      await tx.execute(
        sql`INSERT INTO privacy_requests(user_id,kind,note) VALUES(${user.id},${b.kind},${b.note})`,
      );
    });
    return reply.data({ saved: true }, 201);
  });
  app.get("/admin/privacy-requests", async (request, reply) => {
    requireAdmin(request);
    const b = z
      .object({ after: z.coerce.number().int().positive().optional() })
      .parse(request.query);
    const rows = await query(
      app.db,
      sql`SELECT r.id,r.kind,r.note,r.status,r.response,r.revision,r.created_at,p.display_name FROM privacy_requests r JOIN profiles p ON p.user_id=r.user_id WHERE r.status IN ('open','in_progress') ${b.after ? sql`AND r.id>${b.after}` : sql``} ORDER BY r.id ASC LIMIT 21`,
    );
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      requests: rows.slice(0, 20),
      nextCursor: rows.length > 20 ? Number(rows[19].id) : null,
    });
  });
  app.post("/admin/privacy-requests/:id", async (request, reply) => {
    const user = requireAdmin(request),
      id = z.coerce
        .number()
        .int()
        .positive()
        .parse((request.params as { id: string }).id),
      b = z
        .object({
          status: z.enum(["in_progress", "completed", "declined"]),
          response: z.string().trim().min(10).max(2000),
          expectedRevision: z.number().int().positive(),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const [r] = await query<{ user_id: string; revision: number; status: string }>(
        tx,
        sql`SELECT user_id,revision,status FROM privacy_requests WHERE id=${id} FOR UPDATE`,
      );
      if (!r) throw notFound("Privacy request not found.");
      if (r.revision !== b.expectedRevision || !["open", "in_progress"].includes(r.status))
        throw conflict("This request changed. Reload it first.");
      await tx.execute(
        sql`UPDATE privacy_requests SET status=${b.status},response=${b.response},revision=revision+1,updated_at=now() WHERE id=${id}`,
      );
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) VALUES(${r.user_id},'Your privacy request has a response.','/settings?section=Privacy')`,
      );
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'privacy.request.review',${String(id)},${`Request status: ${b.status}. Private response retained in the request.`})`,
      );
    });
    return reply.data({ saved: true });
  });
}
