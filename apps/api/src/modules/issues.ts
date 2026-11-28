import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { aiReady, integrationSettings } from "../services/integration-settings.ts";
import { query } from "../domain.ts";
import { AppError, badRequest, conflict, notFound } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { needsQualifiedAuthority, adoptableStatuses } from "@urbankind/shared";
import { notifyUsers } from "../services/notifications.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function issuesWorkflows(app: FastifyInstance) {
  app.post("/issues/:slug/adopt", async (request, reply) => {
    const user = requireViewer(request);
    const b = z.object({ organisation: slug }).parse(request.body);
    const issueSlug = slug.parse((request.params as { slug: string }).slug);
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, b.organisation, user.id);
      if (org.kind === "government")
        throw conflict("Use the approved authority assignment workflow to handle this report.");
      const [issue] = await query<{
        id: number;
        org_id: number | null;
        city_slug: string;
        category: string;
        reporter_id: string | null;
        status: string;
        publication_status: string;
        demo: boolean;
      }>(tx, sql`SELECT * FROM issues WHERE slug=${issueSlug} FOR UPDATE`);
      if (!issue) throw notFound("Report not found.");

      if (issue.publication_status !== "published") throw conflict("This report is not published.");
      if (issue.org_id) throw conflict("An organisation has already adopted this report.");
      if (!adoptableStatuses.includes(issue.status))
        throw conflict("This report cannot be adopted in its current state.");
      if (needsQualifiedAuthority(issue.category))
        throw badRequest(
          "This issue requires qualified civic authorities. You can report or support it, but cannot adopt it for volunteer repair.",
        );
      await tx.execute(
        sql`UPDATE issues SET org_id=${org.id},status='action_planned' WHERE id=${issue.id}`,
      );
      await tx.execute(
        sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${issue.id},'Action planned','A community organisation adopted this report.',now())`,
      );
      await notifyUsers(tx, [issue.reporter_id], {
        title: "An organisation has adopted your report.",
        href: `/issues/${issueSlug}`,
        kind: "report_adopted",
      });
    });
    return reply.data({ saved: true });
  });
  app.post("/issues/:slug/completion", async (request, reply) => {
    const user = requireViewer(request),
      b = z
        .object({
          organisation: slug,
          photo: z.string().min(1),
          note: z.string().trim().min(20).max(2000),
        })
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, b.organisation, user.id);
      await ownedMedia({ db: tx }, user.id, b.photo);
      await tx.execute(sql`UPDATE media SET retained=true WHERE key=${b.photo}`);
      const [issue] = await query<{
        id: number;
        org_id: number;
        reporter_id: string;
        publication_status: string;
        status: string;
        demo: boolean;
      }>(
        tx,
        sql`SELECT * FROM issues WHERE slug=${(request.params as { slug: string }).slug} FOR UPDATE`,
      );
      if (!issue || Number(issue.org_id) !== Number(org.id))
        throw new AppError(403, "forbidden", "Your organisation does not manage this issue.");

      if (issue.publication_status !== "published") throw conflict("This report is not published.");
      if (!["in_progress", "action_planned", "reopened"].includes(issue.status))
        throw conflict("This report is not ready for completion evidence.");
      await tx.execute(
        sql`UPDATE issues SET after_photo_url=${b.photo},completion_note=${b.note},completed_by=${user.id},status='resolution_submitted' WHERE id=${issue.id}`,
      );
      await tx.execute(
        sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${issue.id},'Resolution submitted',${b.note},now())`,
      );
      await notifyUsers(tx, [issue.reporter_id, user.id], {
        title: "Resolution evidence was submitted for independent review.",
        href: `/issues/${(request.params as { slug: string }).slug}`,
        kind: "resolution_submitted",
      });
    });
    return reply.data({ saved: true });
  });
  app.post("/issues/:slug/verify", async (request, reply) => {
    const user = requireViewer(request),
      b = z.object({ note: z.string().trim().min(10).max(1000) }).parse(request.body);
    await app.db.transaction(async (tx) => {
      const [issue] = await query<{
        id: number;
        org_id: number | null;
        reporter_id: string | null;
        completed_by: string | null;
        publication_status: string;
        resolution_round: number;
        status: string;
        demo: boolean;
      }>(
        tx,
        sql`SELECT * FROM issues WHERE slug=${(request.params as { slug: string }).slug} FOR UPDATE`,
      );
      if (!issue) throw notFound("Report not found.");

      if (issue.publication_status !== "published") throw conflict("This report is not published.");
      if (issue.status !== "resolution_submitted")
        throw conflict("Completion evidence must be submitted before verification.");
      const members = await query(
        tx,
        sql`SELECT 1 FROM organisation_members WHERE org_id=${issue.org_id} AND user_id=${user.id}`,
      );
      if (members.length || issue.reporter_id === user.id || issue.completed_by === user.id)
        throw new AppError(
          403,
          "independent_review",
          "An independent community member must verify this resolution.",
        );
      await tx.execute(
        sql`INSERT INTO resolution_verifications(issue_id,user_id,round,note) VALUES(${issue.id},${user.id},${issue.resolution_round},${b.note})`,
      );
      await tx.execute(sql`UPDATE issues SET status='verified_resolved' WHERE id=${issue.id}`);
      await tx.execute(
        sql`UPDATE missions SET status='completed',revision=revision+1 WHERE issue_id=${issue.id} AND status='open'`,
      );
      await tx.execute(
        sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${issue.id},'Community verified',${b.note},now())`,
      );
      await notifyUsers(tx, [issue.reporter_id, issue.completed_by], {
        title: "The community verified this resolution.",
        href: `/issues/${(request.params as { slug: string }).slug}`,
        kind: "resolution_verified",
      });
    });
    return reply.data({ saved: true });
  });
  app.post("/issues/:slug/analysis", async (request, reply) => {
    const user = requireViewer(request);
    if (!aiReady((await integrationSettings(app.db)).settings))
      throw new AppError(
        503,
        "not_configured",
        "OpenAI photo analysis is not available. Contact the platform administrator.",
      );
    const [issue] = await query<{
      id: number;
      reporter_id: string;
      analysis_status: string;
      demo: boolean;
    }>(app.db, sql`SELECT * FROM issues WHERE slug=${(request.params as { slug: string }).slug}`);
    if (!issue || issue.reporter_id !== user.id)
      throw new AppError(403, "forbidden", "Only the reporter can request image analysis.");

    if (!["not_configured", "failed", "not_requested"].includes(issue.analysis_status))
      throw conflict("Analysis is already queued or completed.");
    await app.db.transaction(async (tx) => {
      const changed = await query(
        tx,
        sql`UPDATE issues SET analysis_status='queued' WHERE id=${issue.id} AND analysis_status IN ('not_configured','failed','not_requested') RETURNING id`,
      );
      if (!changed.length) throw conflict("Analysis is already queued or completed.");
      await tx.execute(sql`INSERT INTO image_jobs(issue_id) VALUES(${issue.id})`);
    });
    return reply.data({ queued: true });
  });
}
