import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { query } from "../domain.ts";
import { conflict, notFound } from "../errors.ts";
import { requireAdmin } from "./access.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function moderationWorkflows(app: FastifyInstance) {
  app.post("/admin/organisations/:slug/review", async (request, reply) => {
    const user = requireAdmin(request),
      b = z
        .object({ decision: z.enum(["verified", "rejected"]), note: z.string().min(10).max(2000) })
        .parse(request.body);
    const orgSlug = (request.params as { slug: string }).slug;
    await app.db.transaction(async (tx) => {
      const updated = await query(
        tx,
        sql`UPDATE organisations SET verified=${b.decision === "verified"},verification_status=${b.decision},verification_note=${b.note} WHERE slug=${orgSlug} AND verification_status='pending' RETURNING owner_id`,
      );
      if (!updated.length) throw conflict("No pending verification request was found.");
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'organisation.review',${orgSlug},${b.note})`,
      );
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) VALUES(${String(updated[0].owner_id)},${`Organisation verification: ${b.decision}`},'/workspace')`,
      );
    });
    return reply.data({ saved: true });
  });
  app.post("/admin/issues/:slug/moderate", async (request, reply) => {
    const user = requireAdmin(request),
      b = z
        .object({ status: z.enum(["rejected", "reopened"]), note: z.string().min(10).max(2000) })
        .parse(request.body),
      issueSlug = (request.params as { slug: string }).slug;
    await app.db.transaction(async (tx) => {
      const [issue] = await query<{ id: number }>(
        tx,
        sql`UPDATE issues SET status=${b.status} WHERE slug=${issueSlug} RETURNING id`,
      );
      if (!issue) throw notFound("Report not found.");
      await tx.execute(
        sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${issue.id},${b.status === "reopened" ? "Reopened" : "Moderated"},${b.note},now())`,
      );
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'issue.moderate',${issueSlug},${b.note})`,
      );
    });
    return reply.data({ saved: true });
  });
}
