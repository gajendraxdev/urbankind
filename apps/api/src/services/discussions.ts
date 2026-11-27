import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import type { DiscussionComment, DiscussionKind } from "@urbankind/shared";
import type { Viewer } from "../app.ts";
import { config } from "../config.ts";
import { query, toIso } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import { interactiveDemo } from "./demo-data.ts";

export type Executor = Pick<Database, "execute">;
export type DiscussionTarget = {
  id: number;
  kind: DiscussionKind;
  ref: string;
  href: string;
  recipient: string | null;
  canModerate: boolean;
  demo?: boolean;
};
export type Thread = { id: number; locked: boolean; revision: number };
export async function discussionTarget(
  db: Executor,
  kind: DiscussionKind,
  ref: string,
  viewer: Viewer | null,
  lock = false,
): Promise<DiscussionTarget> {
  const share = lock ? sql`FOR SHARE OF p` : sql``;
  let row:
    { id: number; org_id: number | null; recipient: string | null; demo?: boolean } | undefined;
  if (kind === "issue")
    [row] = await query<{ id: number; org_id: number | null; recipient: string | null }>(
      db,
      sql`SELECT p.id,p.demo,NULL::bigint AS org_id,p.reporter_id AS recipient FROM issues p WHERE p.slug=${ref} AND p.publication_status='published' AND (NOT p.demo OR ${interactiveDemo("p")}) ${share}`,
    );
  else if (kind === "post")
    [row] = await query<{ id: number; org_id: number | null; recipient: string | null }>(
      db,
      sql`SELECT p.id,p.org_id,p.author_id AS recipient FROM posts p JOIN organisations o ON o.id=p.org_id WHERE p.id::text=${ref} AND NOT o.demo ${share}`,
    );
  else
    [row] = await query<{ id: number; org_id: number | null; recipient: string | null }>(
      db,
      sql`SELECT p.id,p.demo,p.org_id,o.owner_id AS recipient FROM missions p JOIN organisations o ON o.id=p.org_id WHERE p.slug=${ref} AND ((NOT p.demo AND NOT o.demo) OR ${interactiveDemo("p")}) ${share}`,
    );
  if (!row) throw notFound("This discussion is unavailable.");
  const admin = !!viewer && config.admins.includes(viewer.email);
  const manager =
    viewer && row.org_id
      ? (
          await query(
            db,
            sql`SELECT 1 FROM organisation_members WHERE org_id=${row.org_id} AND user_id=${viewer.id} AND role IN ('owner','admin')`,
          )
        ).length > 0
      : false;
  return {
    id: Number(row.id),
    kind,
    ref,
    href:
      kind === "issue"
        ? `/issues/${ref}#discussion`
        : kind === "post"
          ? `/updates/${ref}#discussion`
          : `/missions/${ref}#discussion`,
    recipient: row.recipient,
    canModerate: admin || !!manager,
    demo: row.demo === true,
  };
}
export async function discussionThread(
  db: Executor,
  target: DiscussionTarget,
  create = false,
): Promise<Thread | null> {
  if (create)
    await db.execute(
      sql`INSERT INTO discussion_threads(kind,ref,issue_id,post_id,mission_id) VALUES(${target.kind},${target.ref},${target.kind === "issue" ? target.id : null},${target.kind === "post" ? target.id : null},${target.kind === "mission" ? target.id : null}) ON CONFLICT(kind,ref) DO NOTHING`,
    );
  const [row] = await query<Thread>(
    db,
    sql`SELECT id,locked,revision FROM discussion_threads WHERE kind=${target.kind} AND ref=${target.ref} ${create ? sql`FOR UPDATE` : sql``}`,
  );
  return row ? { ...row, id: Number(row.id), revision: Number(row.revision) } : null;
}
export async function communityRate(db: Executor, userId: string, kind: "comment" | "report") {
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"community-rate:" + userId}))`);
  const [row] =
    kind === "comment"
      ? await query<{ count: number }>(
          db,
          sql`SELECT count(*)::int AS count FROM discussion_comments WHERE author_id=${userId} AND created_at>now()-interval '1 minute'`,
        )
      : await query<{ count: number }>(
          db,
          sql`SELECT count(*)::int AS count FROM community_reports WHERE reporter_id=${userId} AND created_at>now()-interval '1 minute'`,
        );
  if (Number(row.count) >= (kind === "comment" ? 6 : 5))
    throw new AppError(429, "community_rate_limit", "Please wait a minute before posting again.");
}
export type CommentRow = Record<string, unknown> & {
  id: number;
  thread_id: number;
  author_id: string;
  parent_id: number | null;
  body: string;
  state: "visible" | "removed" | "hidden";
  pinned: boolean;
  revision: number;
  created_at: Date;
  edited_at: Date | null;
  display_name?: string;
  public_id?: string | null;
  avatar_key?: string;
  visibility?: string;
  reply_count?: number;
};
export function commentDto(
  row: CommentRow,
  viewer: Viewer | null,
  moderator = false,
): DiscussionComment {
  const readable = row.state === "visible" || moderator || row.author_id === viewer?.id;
  return {
    id: Number(row.id),
    parentId: row.parent_id === null ? null : Number(row.parent_id),
    body: readable ? row.body : null,
    state: row.state,
    pinned: row.pinned,
    revision: Number(row.revision),
    createdAt: toIso(row.created_at)!,
    editedAt: toIso(row.edited_at),
    author:
      row.state === "visible"
        ? {
            name: row.display_name ?? "Community member",
            publicId: row.public_id ?? null,
            avatarUrl:
              row.avatar_key && (row.visibility === "public" || row.author_id === viewer?.id)
                ? `/media/${row.avatar_key}`
                : null,
          }
        : null,
    owns: !!viewer && row.author_id === viewer.id,
    replies: [],
    replyCount: Number(row.reply_count ?? 0),
  };
}
export async function commentRow(db: Executor, threadId: number, id: number, lock = true) {
  const [row] = await query<CommentRow>(
    db,
    sql`SELECT * FROM discussion_comments WHERE id=${id} AND thread_id=${threadId} ${lock ? sql`FOR UPDATE` : sql``}`,
  );
  if (!row) throw notFound("Comment not found.");
  return row;
}
export function checkRevision(actual: number, expected: number) {
  if (Number(actual) !== expected)
    throw conflict(
      "This record changed. Reload it before trying again; your changes were not applied.",
    );
}
export function requireDiscussionModerator(target: DiscussionTarget) {
  if (!target.canModerate)
    throw new AppError(403, "discussion_moderator", "You cannot moderate this discussion.");
}
export async function discussionAudit(
  db: Executor,
  user: Viewer,
  target: DiscussionTarget,
  action: string,
  note: string,
) {
  await db.execute(
    sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},${`discussion.${action}`},${`${target.kind}:${target.ref}`},${note})`,
  );
}
export async function moderateComment(
  db: Executor,
  user: Viewer,
  target: DiscussionTarget,
  thread: Thread,
  row: CommentRow,
  action: "hide" | "restore" | "pin" | "unpin",
  note: string,
) {
  requireDiscussionModerator(target);
  if (action === "restore" && row.state !== "hidden")
    throw conflict("Only moderator-hidden comments can be restored here.");
  if (action === "hide" && row.state === "removed")
    throw conflict("The author already removed this comment.");
  if (["pin", "unpin"].includes(action) && (row.parent_id !== null || row.state !== "visible"))
    throw conflict("Only visible root comments can be pinned.");
  if (action === "pin" && !row.pinned) {
    const [count] = await query<{ count: number }>(
      db,
      sql`SELECT count(*)::int AS count FROM discussion_comments WHERE thread_id=${thread.id} AND pinned`,
    );
    if (count.count >= 3)
      throw conflict("Unpin an announcement before pinning another. Up to three are allowed.");
  }
  await db.execute(
    sql`UPDATE discussion_comments SET state=${action === "hide" ? "hidden" : action === "restore" ? "visible" : row.state},pinned=${action === "pin" ? true : action === "unpin" || action === "hide" ? false : row.pinned},revision=revision+1 WHERE id=${row.id}`,
  );
  await discussionAudit(db, user, target, action, note);
}
