import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { query } from "../domain.ts";
import { conflict, notFound } from "../errors.ts";
import { requireAdmin } from "./access.ts";
import { notifyUsers } from "../services/notifications.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function moderationWorkflows(app: FastifyInstance) {
  app.post("/admin/organisations/:slug/review", async (request, reply) => {
    const user = requireAdmin(request),
      b = z
        .object({
          decision: z.enum(["verified", "rejected"]),
          note: z.string().min(10).max(2000),
          expectedRevision: z.number().int().nonnegative(),
        })
        .parse(request.body);
    const orgSlug = (request.params as { slug: string }).slug;
    await app.db.transaction(async (tx) => {
      const updated = await query(
        tx,
        sql`UPDATE organisations SET verified=${b.decision === "verified"},verification_status=${b.decision},verification_note=${b.note},review_revision=review_revision+1 WHERE slug=${orgSlug} AND kind<>'government' AND verification_status='pending' AND review_revision=${b.expectedRevision} RETURNING owner_id`,
      );
      if (!updated.length)
        throw conflict(
          "This review request changed or was already decided. Reload the review queue before approving it.",
        );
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
        .object({
          status: z.enum(["rejected", "reopened", "published"]),
          expectedPublicationStatus: z
            .enum(["pending", "review", "published", "rejected"])
            .optional(),
          note: z.string().min(10).max(2000),
        })
        .parse(request.body),
      issueSlug = (request.params as { slug: string }).slug;
    await app.db.transaction(async (tx) => {
      if (b.expectedPublicationStatus) {
        const [current] = await query<{ publication_status: string }>(
          tx,
          sql`SELECT publication_status FROM issues WHERE slug=${issueSlug} FOR UPDATE`,
        );
        if (current && current.publication_status !== b.expectedPublicationStatus)
          throw conflict("This report changed. Reload the review queue before deciding.");
      }
      const [issue] = await query<{
        id: number;
        reporter_id: string | null;
        completed_by: string | null;
      }>(
        tx,
        sql`UPDATE issues SET publication_status=${b.status === "rejected" ? "rejected" : "published"},resolution_round=CASE WHEN ${b.status}='reopened' AND status<>'reopened' THEN resolution_round+1 ELSE resolution_round END,status=CASE WHEN ${b.status}='published' THEN CASE WHEN status='rejected' THEN 'reported' ELSE status END ELSE ${b.status} END WHERE slug=${issueSlug} RETURNING id,reporter_id,completed_by`,
      );
      if (!issue) throw notFound("Report not found.");
      await notifyUsers(
        tx,
        [issue.reporter_id, ...(b.status === "reopened" ? [issue.completed_by] : [])],
        {
          title:
            b.status === "published"
              ? "Your report was published after review."
              : b.status === "reopened"
                ? "This report was reopened for further action."
                : "Your report was not approved for publication.",
          href: `/issues/${issueSlug}`,
          kind: "report_status",
        },
      );
      await tx.execute(
        sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${issue.id},${b.status === "published" ? "Published after review" : b.status === "reopened" ? "Reopened" : "Not published"},${b.note},now())`,
      );
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'issue.moderate',${issueSlug},${b.note})`,
      );
    });
    return reply.data({ saved: true, status: b.status });
  });
}
