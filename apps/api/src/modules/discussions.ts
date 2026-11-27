import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  commentBodySchema,
  discussionParamsSchema,
  moderationNoteSchema,
  positiveId,
} from "@urbankind/shared";
import { query } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { demoVisible } from "../services/demo-data.ts";
import {
  checkRevision,
  commentDto,
  commentRow,
  communityRate,
  discussionAudit,
  discussionTarget,
  discussionThread,
  moderateComment,
  requireDiscussionModerator,
  type CommentRow,
} from "../services/discussions.ts";

const commentParams = discussionParamsSchema.extend({ id: positiveId });
const revisionBody = z.object({ expectedRevision: z.number().int().positive() }).strict();
const commentSelect = sql`SELECT c.*,p.display_name,p.avatar_key,p.visibility,CASE WHEN p.visibility='public' THEN p.public_id::text ELSE NULL END AS public_id,(SELECT count(*)::int FROM discussion_comments r WHERE r.parent_id=c.id) AS reply_count FROM discussion_comments c JOIN profiles p ON p.user_id=c.author_id`;

export async function discussionRoutes(app: FastifyInstance) {
  app.get("/discussions/:kind/:ref", async (request, reply) => {
    const p = discussionParamsSchema.parse(request.params),
      { before } = z.object({ before: positiveId.optional() }).parse(request.query);
    const result = await app.db.transaction(async (tx) => {
      const target = await discussionTarget(tx, p.kind, p.ref, request.viewer, true);
      const thread = await discussionThread(tx, target);
      if (!thread)
        return {
          comments: [],
          nextBefore: null,
          locked: false,
          revision: 1,
          canModerate: target.canModerate,
          canWrite: !!request.viewer,
        };
      const roots = await query<CommentRow>(
        tx,
        sql`${commentSelect} WHERE c.thread_id=${thread.id} AND c.parent_id IS NULL AND NOT c.pinned ${before ? sql`AND c.id<${before}` : sql``} ORDER BY c.id DESC LIMIT 21`,
      );
      const pinned = before
        ? []
        : await query<CommentRow>(
            tx,
            sql`${commentSelect} WHERE c.thread_id=${thread.id} AND c.pinned ORDER BY c.id DESC LIMIT 3`,
          );
      const page = [...pinned, ...roots.slice(0, 20)];
      const ids = page.map((row) => Number(row.id));
      const children = ids.length
        ? await query<CommentRow>(
            tx,
            sql`SELECT * FROM (SELECT c.*,p.display_name,p.avatar_key,p.visibility,CASE WHEN p.visibility='public' THEN p.public_id::text ELSE NULL END AS public_id,row_number() OVER(PARTITION BY c.parent_id ORDER BY c.id) AS reply_rank FROM discussion_comments c JOIN profiles p ON p.user_id=c.author_id WHERE c.parent_id IN (${sql.join(
              ids.map((id) => sql`${id}`),
              sql`,`,
            )}) AND c.thread_id=${thread.id}) r WHERE reply_rank<=5 ORDER BY id`,
          )
        : [];
      return {
        comments: page.map((row) => ({
          ...commentDto(row, request.viewer, target.canModerate),
          replies: children
            .filter((child) => Number(child.parent_id) === Number(row.id))
            .map((child) => commentDto(child, request.viewer, target.canModerate)),
        })),
        nextBefore: roots.length > 20 ? Number(roots[19].id) : null,
        locked: thread.locked,
        revision: thread.revision,
        canModerate: target.canModerate,
        canWrite: !!request.viewer && !thread.locked,
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(result);
  });
  app.get("/discussions/:kind/:ref/comments/:id/replies", async (request, reply) => {
    const p = commentParams.parse(request.params),
      { after } = z.object({ after: positiveId.optional() }).parse(request.query);
    const result = await app.db.transaction(async (tx) => {
      const target = await discussionTarget(tx, p.kind, p.ref, request.viewer, true),
        thread = await discussionThread(tx, target);
      if (!thread) throw notFound("Discussion not found.");
      const root = await commentRow(tx, thread.id, p.id, false);
      if (root.parent_id !== null) throw conflict("Replies have only one level.");
      const rows = await query<CommentRow>(
        tx,
        sql`${commentSelect} WHERE c.thread_id=${thread.id} AND c.parent_id=${p.id} ${after ? sql`AND c.id>${after}` : sql``} ORDER BY c.id LIMIT 21`,
      );
      return {
        replies: rows
          .slice(0, 20)
          .map((row) => commentDto(row, request.viewer, target.canModerate)),
        nextAfter: rows.length > 20 ? Number(rows[19].id) : null,
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(result);
  });
  app.post("/discussions/:kind/:ref/comments", async (request, reply) => {
    const user = requireViewer(request),
      p = discussionParamsSchema.parse(request.params),
      b = z
        .object({ body: commentBodySchema, parentId: positiveId.optional() })
        .strict()
        .parse(request.body);
    const id = await app.db.transaction(async (tx) => {
      await communityRate(tx, user.id, "comment");
      const target = await discussionTarget(tx, p.kind, p.ref, user, true),
        thread = (await discussionThread(tx, target, true))!;
      if (thread.locked)
        throw conflict("This discussion is locked. You can still read existing comments.");
      let recipient = target.recipient;
      if (b.parentId) {
        const parent = await commentRow(tx, thread.id, b.parentId);
        if (parent.parent_id !== null || parent.state !== "visible")
          throw conflict("Reply to a visible top-level comment.");
        recipient = parent.author_id;
      }
      const [created] = await query<{ id: number }>(
        tx,
        sql`INSERT INTO discussion_comments(thread_id,author_id,parent_id,body) VALUES(${thread.id},${user.id},${b.parentId ?? null},${b.body}) RETURNING id`,
      );
      if (recipient && recipient !== user.id)
        await tx.execute(
          sql`INSERT INTO notifications(user_id,title,href) SELECT user_id,${target.demo ? "A new reply was added to your demo discussion." : b.parentId ? "Someone replied to your community comment." : "A new comment was added to your community discussion."},${target.href} FROM profiles WHERE user_id=${recipient} AND discussion_notifications`,
        );
      return Number(created.id);
    });
    return reply.data({ saved: true, id }, 201);
  });
  app.patch("/discussions/:kind/:ref/comments/:id", async (request, reply) => {
    const user = requireViewer(request),
      p = commentParams.parse(request.params),
      b = revisionBody.extend({ body: commentBodySchema }).parse(request.body);
    await app.db.transaction(async (tx) => {
      const target = await discussionTarget(tx, p.kind, p.ref, user, true),
        thread = (await discussionThread(tx, target, true))!,
        row = await commentRow(tx, thread.id, p.id);
      if (row.author_id !== user.id)
        throw new AppError(403, "comment_owner", "Only the author can edit this comment.");
      checkRevision(row.revision, b.expectedRevision);
      if (thread.locked || row.state !== "visible")
        throw conflict("This comment cannot be edited while removed, hidden or locked.");
      await tx.execute(
        sql`UPDATE discussion_comments SET body=${b.body},edited_at=now(),revision=revision+1 WHERE id=${row.id}`,
      );
    });
    return reply.data({ saved: true });
  });
  for (const action of ["remove", "restore"] as const)
    app.post(`/discussions/:kind/:ref/comments/:id/${action}`, async (request, reply) => {
      const user = requireViewer(request),
        p = commentParams.parse(request.params),
        b = revisionBody.parse(request.body);
      await app.db.transaction(async (tx) => {
        const target = await discussionTarget(tx, p.kind, p.ref, user, true),
          thread = (await discussionThread(tx, target, true))!,
          row = await commentRow(tx, thread.id, p.id);
        if (row.author_id !== user.id)
          throw new AppError(
            403,
            "comment_owner",
            "Only the author can remove or restore this comment.",
          );
        checkRevision(row.revision, b.expectedRevision);
        if (action === "restore" && (thread.locked || row.state !== "removed"))
          throw conflict("Only your own removed comment in an open discussion can be restored.");
        if (action === "remove" && row.state !== "visible")
          throw conflict("This comment is already unavailable.");
        await tx.execute(
          sql`UPDATE discussion_comments SET state=${action === "remove" ? "removed" : "visible"},pinned=false,revision=revision+1 WHERE id=${row.id}`,
        );
      });
      return reply.data({ saved: true });
    });
  app.post("/discussions/:kind/:ref/settings", async (request, reply) => {
    const user = requireViewer(request),
      p = discussionParamsSchema.parse(request.params),
      b = revisionBody
        .extend({ locked: z.boolean(), note: moderationNoteSchema })
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const target = await discussionTarget(tx, p.kind, p.ref, user, true);
      requireDiscussionModerator(target);
      const thread = (await discussionThread(tx, target, true))!;
      checkRevision(thread.revision, b.expectedRevision);
      await tx.execute(
        sql`UPDATE discussion_threads SET locked=${b.locked},revision=revision+1 WHERE id=${thread.id}`,
      );
      await discussionAudit(tx, user, target, b.locked ? "lock" : "unlock", b.note);
    });
    return reply.data({ saved: true });
  });
  app.post("/discussions/:kind/:ref/comments/:id/moderate", async (request, reply) => {
    const user = requireViewer(request),
      p = commentParams.parse(request.params),
      b = revisionBody
        .extend({ action: z.enum(["hide", "restore", "pin", "unpin"]), note: moderationNoteSchema })
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const target = await discussionTarget(tx, p.kind, p.ref, user, true);
      requireDiscussionModerator(target);
      const thread = (await discussionThread(tx, target, true))!,
        row = await commentRow(tx, thread.id, p.id);
      checkRevision(row.revision, b.expectedRevision);
      await moderateComment(tx, user, target, thread, row, b.action, b.note);
    });
    return reply.data({ saved: true });
  });
  app.patch("/me/discussion-preferences", async (request, reply) => {
    const user = requireViewer(request),
      b = z.object({ enabled: z.boolean() }).strict().parse(request.body);
    await app.db.execute(
      sql`UPDATE profiles SET discussion_notifications=${b.enabled} WHERE user_id=${user.id}`,
    );
    return reply.data({ saved: true, enabled: b.enabled });
  });
  app.get("/posts/:id", async (request, reply) => {
    const id = positiveId.parse((request.params as { id: string }).id);
    const [post] = await query(
      app.db,
      sql`SELECT p.id,p.body,p.photo_url,p.created_at,o.slug AS org_slug,o.name AS org_name,o.verified,o.demo FROM posts p JOIN organisations o ON o.id=p.org_id WHERE p.id=${id} AND ${demoVisible("o")}`,
    );
    if (!post) throw notFound("Update not found.");
    return reply.data({ post });
  });
}
