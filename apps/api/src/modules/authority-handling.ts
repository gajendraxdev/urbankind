import { sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { authorityActionSchema, moderationNoteSchema, positiveId } from "@urbankind/shared";
import { query } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import {
  authorityApproved,
  authorityAudit,
  authorityContext,
  authorityManager,
  authorityScope,
  requireAuthorityApproval,
  requireAuthorityStaff,
} from "../services/authorities.ts";
import { checkRevision } from "../services/discussions.ts";
import { ownedMedia } from "../services/media-records.ts";
type IssueRow = {
  id: number;
  slug: string;
  city_slug: string;
  category: string;
  org_id: number | null;
  reporter_id: string | null;
  status: string;
};
type Assignment = {
  id: number;
  org_id: number;
  assignee_id: string;
  status: string;
  revision: number;
  round: number;
  completed_by: string | null;
};
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function authorityHandlingRoutes(app: FastifyInstance) {
  app.get("/workspace/:slug/authority/reports", async (request, reply) => {
    const user = requireViewer(request),
      p = z.object({ slug }).parse(request.params),
      b = z
        .object({
          before: positiveId.optional(),
          mode: z.enum(["eligible", "assigned"]).default("assigned"),
        })
        .parse(request.query);
    const data = await app.db.transaction(async (tx) => {
      const a = await authorityContext(tx, p.slug, user, true);
      requireAuthorityStaff(a);
      requireAuthorityApproval(a);
      const manager = authorityManager(a);
      const rows = await query(
        tx,
        sql`SELECT i.id,i.slug,i.title,i.category,i.city_slug,a.status,a.revision,p.display_name AS assignee,p.public_id AS assignee_ref FROM issues i LEFT JOIN authority_assignments a ON a.issue_id=i.id LEFT JOIN profiles p ON p.user_id=a.assignee_id WHERE i.publication_status='published' AND NOT i.demo AND (${JSON.stringify(a.communities)}::jsonb ? i.city_slug) AND (${JSON.stringify(a.categories)}::jsonb ? i.category) AND ${b.mode === "eligible" && manager ? sql`a.id IS NULL AND i.status NOT IN ('verified_resolved','duplicate','rejected')` : sql`a.org_id=${a.id} AND ${manager ? sql`true` : sql`a.assignee_id=${user.id}`}`} ${b.before ? sql`AND i.id<${b.before}` : sql``} ORDER BY i.id DESC LIMIT 31`,
      );
      return {
        reports: rows.slice(0, 30),
        nextBefore: rows.length > 30 ? Number(rows[29].id) : null,
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });
  app.post("/organisations/:slug/authority/assign", async (request, reply) => {
    const user = requireViewer(request),
      p = z.object({ slug }).parse(request.params),
      b = z
        .object({
          issue: slug,
          assignee: z.string().uuid(),
          expectedRevision: z.number().int().nonnegative(),
          note: moderationNoteSchema,
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const a = await authorityContext(tx, p.slug, user, true);
      requireAuthorityStaff(a, true);
      requireAuthorityApproval(a);
      const [staff] = await query<{ user_id: string }>(
        tx,
        sql`SELECT p.user_id FROM profiles p JOIN organisation_members m ON m.user_id=p.user_id WHERE m.org_id=${a.id} AND p.public_id=${b.assignee}`,
      );
      if (!staff) throw notFound("Choose a current authority team member.");
      const [i] = await query<IssueRow>(
        tx,
        sql`SELECT id,slug,city_slug,category,org_id,reporter_id,status FROM issues WHERE slug=${b.issue} AND publication_status='published' AND NOT demo FOR UPDATE`,
      );
      if (!i) throw notFound("Published report not found.");
      authorityScope(a, i);
      const [current] = await query<Assignment>(
        tx,
        sql`SELECT * FROM authority_assignments WHERE issue_id=${i.id} FOR UPDATE`,
      );
      if (current && Number(current.org_id) !== Number(a.id))
        throw conflict("Another authority already handles this report.");
      checkRevision(current?.revision ?? 0, b.expectedRevision);
      if (
        current?.status === "closed" ||
        (!current && ["verified_resolved", "duplicate", "rejected"].includes(i.status))
      )
        throw conflict("This report is closed. Reopen it before assignment.");
      const [saved] = await query<{ id: number }>(
        tx,
        sql`INSERT INTO authority_assignments(issue_id,org_id,assignee_id) VALUES(${i.id},${a.id},${staff.user_id}) ON CONFLICT(issue_id) DO UPDATE SET assignee_id=excluded.assignee_id,revision=authority_assignments.revision+1 RETURNING id`,
      );
      await tx.execute(
        sql`INSERT INTO authority_updates(assignment_id,actor_id,kind,body) VALUES(${saved.id},${user.id},'assignment',${b.note})`,
      );
      if (!i.org_id && !current)
        await tx.execute(sql`UPDATE issues SET status='under_review' WHERE id=${i.id}`);
      await authorityAudit(tx, user, i.slug, "assignment", b.note);
      if (staff.user_id !== user.id)
        await tx.execute(
          sql`INSERT INTO notifications(user_id,title,href) VALUES(${staff.user_id},'A report was assigned to your authority team.',${`/workspace?organisation=${a.slug}`})`,
        );
    });
    return reply.data({ saved: true });
  });
  app.get("/issues/:slug/authority", async (request, reply) => {
    const p = z.object({ slug }).parse(request.params),
      b = z.object({ before: positiveId.optional() }).parse(request.query);
    const data = await app.db.transaction(async (tx) => {
      const [i] = await query<{ id: number; reporter_id: string | null }>(
        tx,
        sql`SELECT id,reporter_id FROM issues WHERE slug=${p.slug} AND publication_status='published' AND NOT demo FOR SHARE`,
      );
      if (!i) throw notFound("Published report not found.");
      const [a] = await query<Assignment & { slug: string; name: string; kind: string }>(
        tx,
        sql`SELECT a.*,o.slug,o.name,o.kind FROM authority_assignments a JOIN organisations o ON o.id=a.org_id WHERE a.issue_id=${i.id}`,
      );
      if (!a) return { handling: null };
      const context = await authorityContext(tx, a.slug, request.viewer),
        approved = authorityApproved(context);
      const updates = await query(
        tx,
        sql`SELECT id,kind,body,photo_key,created_at FROM authority_updates WHERE assignment_id=${a.id} ${b.before ? sql`AND id<${b.before}` : sql``} ORDER BY id DESC LIMIT 21`,
      );
      const [verifier] = request.viewer
        ? await query(
            tx,
            sql`SELECT 1 FROM authority_verifications WHERE assignment_id=${a.id} AND user_id=${request.viewer.id}`,
          )
        : [];
      const independent =
        !!request.viewer &&
        !context.role &&
        i.reporter_id !== request.viewer.id &&
        a.completed_by !== request.viewer.id;
      return {
        handling: {
          organisation: { slug: a.slug, name: a.name },
          status: a.status,
          revision: Number(a.revision),
          approved,
          updates: updates.slice(0, 20),
          nextBefore: updates.length > 20 ? Number(updates[19].id) : null,
          canVerify: approved && independent && a.status === "resolution_submitted",
          canReopen:
            !!request.viewer &&
            a.status === "closed" &&
            (i.reporter_id === request.viewer.id || !!verifier),
        },
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });
  app.post("/issues/:slug/authority", async (request, reply) => {
    const user = requireViewer(request),
      p = z.object({ slug }).parse(request.params),
      b = authorityActionSchema.parse(request.body);
    await app.db.transaction(async (tx) => {
      // Resolve the owning authority, then lock organisation -> issue -> assignment consistently.
      const [parent] = await query<{ slug: string }>(
        tx,
        sql`SELECT o.slug FROM authority_assignments a JOIN issues i ON i.id=a.issue_id JOIN organisations o ON o.id=a.org_id WHERE i.slug=${p.slug}`,
      );
      if (!parent) throw notFound("Authority assignment not found.");
      const context = await authorityContext(tx, parent.slug, user, true);
      const [i] = await query<IssueRow>(
        tx,
        sql`SELECT id,slug,city_slug,category,org_id,reporter_id,status FROM issues WHERE slug=${p.slug} AND publication_status='published' AND NOT demo FOR UPDATE`,
      );
      if (!i) throw notFound("Published report not found.");
      const [a] = await query<Assignment>(
        tx,
        sql`SELECT * FROM authority_assignments WHERE issue_id=${i.id} FOR UPDATE`,
      );
      if (!a) throw notFound("Authority assignment not found.");
      checkRevision(a.revision, b.expectedRevision);
      let next: string,
        photo: string | null = null;
      if (b.action === "progress" || b.action === "completion") {
        requireAuthorityStaff(context);
        requireAuthorityApproval(context);
        authorityScope(context, i);
        if (!authorityManager(context) && a.assignee_id !== user.id)
          throw new AppError(
            403,
            "assignment_owner",
            "Only assigned staff or an authority manager can update this work.",
          );
        if (!["assigned", "in_progress", "reopened"].includes(a.status))
          throw conflict("This assignment is not open for progress or completion.");
        if (b.action === "completion") {
          if (!b.photo) throw badCompletion();
          photo = await ownedMedia({ db: tx }, user.id, b.photo);
          await tx.execute(sql`UPDATE media SET retained=true WHERE key=${photo}`);
          next = "resolution_submitted";
        } else next = "in_progress";
      } else if (b.action === "verify") {
        requireAuthorityApproval(context);
        if (a.status !== "resolution_submitted")
          throw conflict("Completion evidence must be submitted first.");
        if (context.role || i.reporter_id === user.id || a.completed_by === user.id)
          throw new AppError(
            403,
            "independent_review",
            "An independent participant outside the reporting and authority team must verify completion.",
          );
        await tx.execute(
          sql`INSERT INTO authority_verifications(assignment_id,user_id,round,note) VALUES(${a.id},${user.id},${a.round},${b.note})`,
        );
        next = "closed";
      } else {
        if (a.status !== "closed")
          throw conflict("Only a closed authority resolution can be reopened.");
        const verifier = await query(
          tx,
          sql`SELECT 1 FROM authority_verifications WHERE assignment_id=${a.id} AND user_id=${user.id}`,
        );
        if (i.reporter_id !== user.id && !verifier.length)
          throw new AppError(
            403,
            "reopen_access",
            "The reporter or an independent verifier can reopen this resolution.",
          );
        next = "reopened";
      }
      await tx.execute(
        sql`UPDATE authority_assignments SET status=${next},revision=revision+1,round=round+${b.action === "reopen" ? 1 : 0},completed_by=CASE WHEN ${b.action}='completion' THEN ${user.id} WHEN ${b.action}='reopen' THEN NULL ELSE completed_by END WHERE id=${a.id}`,
      );
      await tx.execute(
        sql`INSERT INTO authority_updates(assignment_id,actor_id,kind,body,photo_key) VALUES(${a.id},${user.id},${b.action},${b.note},${photo})`,
      );
      if (!i.org_id)
        await tx.execute(
          sql`UPDATE issues SET status=${next === "closed" ? "verified_resolved" : next === "reopened" ? "reopened" : next === "in_progress" ? "in_progress" : "under_review"} WHERE id=${i.id}`,
        );
      await authorityAudit(tx, user, p.slug, b.action, b.note);
      const recipients = new Set([i.reporter_id, a.assignee_id]);
      for (const recipient of recipients)
        if (recipient && recipient !== user.id)
          await tx.execute(
            sql`INSERT INTO notifications(user_id,title,href) VALUES(${recipient},${`Authority work update: ${b.action}`},${`/issues/${p.slug}`})`,
          );
    });
    return reply.data({ saved: true });
  });
}
function badCompletion() {
  return new AppError(
    400,
    "completion_evidence",
    "Upload your completion photo before submitting evidence.",
  );
}
