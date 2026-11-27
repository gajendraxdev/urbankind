import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { moderationNoteSchema, positiveId } from "@urbankind/shared";
import { query } from "../domain.ts";
import { conflict, notFound } from "../errors.ts";
import { requireAdmin, requireViewer } from "./access.ts";
import {
  checkRevision,
  commentRow,
  communityRate,
  discussionTarget,
  discussionThread,
  moderateComment,
} from "../services/discussions.ts";
import {
  blockCommunityLink,
  reportableLink,
  type LinkTargetKind,
} from "../services/community-links.ts";

export async function communityModerationRoutes(app: FastifyInstance) {
  app.post("/community/reports", async (request, reply) => {
    const user = requireViewer(request),
      b = z
        .discriminatedUnion("kind", [
          z
            .object({
              kind: z.literal("comment"),
              commentId: positiveId,
              reason: moderationNoteSchema,
            })
            .strict(),
          z
            .object({
              kind: z.enum(["profile_link", "organisation_link"]),
              ref: z.string().min(1).max(100),
              linkId: z.string().uuid(),
              reason: moderationNoteSchema,
            })
            .strict(),
        ])
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      await communityRate(tx, user.id, "report");
      let ref: string, snapshot: string;
      if (b.kind === "comment") {
        const [row] = await query<{
          kind: "issue" | "post" | "mission";
          ref: string;
          thread_id: number;
          state: string;
          body: string;
          revision: number;
        }>(
          tx,
          sql`SELECT t.kind,t.ref,c.thread_id,c.body,c.state,c.revision FROM discussion_comments c JOIN discussion_threads t ON t.id=c.thread_id WHERE c.id=${b.commentId}`,
        );
        if (!row || row.state !== "visible") throw notFound("This comment is unavailable.");
        await discussionTarget(tx, row.kind, row.ref, user, true);
        ref = String(b.commentId);
        snapshot = row.body;
      } else {
        ref = b.ref;
        snapshot = (await reportableLink(tx, b.kind, b.ref, b.linkId, user)).url;
      }
      const dedup = createHash("sha256").update(snapshot).digest("hex");
      const rows = await query(
        tx,
        sql`INSERT INTO community_reports(reporter_id,target_kind,target_ref,comment_id,link_id,snapshot,dedup_key,reason) VALUES(${user.id},${b.kind},${ref},${b.kind === "comment" ? b.commentId : null},${b.kind === "comment" ? null : b.linkId},${snapshot},${dedup},${b.reason}) ON CONFLICT(reporter_id,target_kind,target_ref,dedup_key) DO NOTHING RETURNING id`,
      );
      if (!rows.length) throw conflict("You have already reported this version of the content.");
    });
    return reply.data({ saved: true }, 201);
  });
  app.get("/admin/community/reports", async (request, reply) => {
    reply.header("Cache-Control", "private,no-store");
    requireAdmin(request);
    const b = z
      .object({
        before: positiveId.optional(),
        status: z.enum(["open", "resolved", "dismissed"]).default("open"),
      })
      .parse(request.query);
    const reports = await query(
      app.db,
      sql`SELECT r.id,r.target_kind,r.target_ref,r.comment_id,r.link_id,r.snapshot,r.reason,r.status,r.revision,r.decision_note,r.created_at,p.display_name AS reporter,t.kind AS discussion_kind,t.ref AS discussion_ref FROM community_reports r JOIN profiles p ON p.user_id=r.reporter_id LEFT JOIN discussion_comments c ON c.id=r.comment_id LEFT JOIN discussion_threads t ON t.id=c.thread_id WHERE r.status=${b.status} ${b.before ? sql`AND r.id<${b.before}` : sql``} ORDER BY r.id DESC LIMIT 31`,
    );
    return reply.data({
      reports: reports.slice(0, 30),
      nextBefore: reports.length > 30 ? Number(reports[29].id) : null,
    });
  });
  app.post("/admin/community/reports/:id/decision", async (request, reply) => {
    const user = requireAdmin(request),
      id = positiveId.parse((request.params as { id: string }).id),
      b = z
        .object({
          action: z.enum(["dismiss", "hide_comment", "block_link"]),
          note: moderationNoteSchema,
          expectedRevision: z.number().int().positive(),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const [report] = await query<{
        target_kind: string;
        target_ref: string;
        comment_id: number | null;
        snapshot: string;
        revision: number;
        status: string;
      }>(tx, sql`SELECT * FROM community_reports WHERE id=${id}`);
      if (!report) throw notFound("Report not found.");
      checkRevision(report.revision, b.expectedRevision);
      if (report.status !== "open") throw conflict("This report was already reviewed.");
      if (b.action === "hide_comment") {
        if (report.target_kind !== "comment")
          throw conflict("Choose a link decision for this report.");
        const [parent] = await query<{ kind: "issue" | "post" | "mission"; ref: string }>(
          tx,
          sql`SELECT t.kind,t.ref FROM discussion_comments c JOIN discussion_threads t ON t.id=c.thread_id WHERE c.id=${Number(report.comment_id)}`,
        );
        if (!parent) throw notFound("Discussion not found.");
        const target = await discussionTarget(tx, parent.kind, parent.ref, user, true),
          thread = (await discussionThread(tx, target, true))!,
          comment = await commentRow(tx, thread.id, Number(report.comment_id));
        if (comment.body !== report.snapshot)
          throw conflict(
            "The comment changed after it was reported. Review its current version in the discussion.",
          );
        if (comment.state === "visible")
          await moderateComment(tx, user, target, thread, comment, "hide", b.note);
      }
      if (b.action === "block_link") {
        if (report.target_kind === "comment")
          throw conflict("Choose a comment decision for this report.");
        await blockCommunityLink(
          tx,
          user,
          report.target_kind as LinkTargetKind,
          report.target_ref,
          report.snapshot,
          b.note,
        );
      }
      const changed = await query(
        tx,
        sql`UPDATE community_reports SET status=${b.action === "dismiss" ? "dismissed" : "resolved"},decision_note=${b.note},revision=revision+1 WHERE id=${id} AND revision=${b.expectedRevision} AND status='open' RETURNING id`,
      );
      if (!changed.length) throw conflict("This report was already reviewed. Reload the queue.");
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},${`community.report.${b.action}`},${String(id)},${b.note})`,
      );
    });
    return reply.data({ saved: true });
  });
  app.get("/admin/community/blocked-links", async (request, reply) => {
    reply.header("Cache-Control", "private,no-store");
    requireAdmin(request);
    const { before } = z.object({ before: positiveId.optional() }).parse(request.query);
    const links = await query(
      app.db,
      sql`SELECT id,target_kind,target_ref,url,reason,revision FROM blocked_community_links WHERE active ${before ? sql`AND id<${before}` : sql``} ORDER BY id DESC LIMIT 31`,
    );
    return reply.data({
      links: links.slice(0, 30),
      nextBefore: links.length > 30 ? Number(links[29].id) : null,
    });
  });
  app.post("/admin/community/blocked-links/:id/unblock", async (request, reply) => {
    const user = requireAdmin(request),
      id = positiveId.parse((request.params as { id: string }).id),
      b = z
        .object({ note: moderationNoteSchema, expectedRevision: z.number().int().positive() })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const changed = await query(
        tx,
        sql`UPDATE blocked_community_links SET active=false,revision=revision+1 WHERE id=${id} AND revision=${b.expectedRevision} AND active RETURNING id`,
      );
      if (!changed.length)
        throw conflict("This block changed. Reload the list before trying again.");
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'community.link_unblocked',${String(id)},${b.note})`,
      );
    });
    return reply.data({ saved: true });
  });
}
