import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { issues, missions, posts, profiles } from "./schema.ts";

export const discussionThreads = pgTable(
  "discussion_threads",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    kind: text("kind").notNull(),
    ref: text("ref").notNull(),
    issueId: bigint("issue_id", { mode: "number" }).references(() => issues.id, {
      onDelete: "cascade",
    }),
    postId: bigint("post_id", { mode: "number" }).references(() => posts.id, {
      onDelete: "cascade",
    }),
    missionId: bigint("mission_id", { mode: "number" }).references(() => missions.id, {
      onDelete: "cascade",
    }),
    locked: boolean("locked").notNull().default(false),
    revision: integer("revision").notNull().default(1),
  },
  (t) => [uniqueIndex("discussion_threads_target_idx").on(t.kind, t.ref)],
);
export const discussionComments = pgTable(
  "discussion_comments",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    threadId: bigint("thread_id", { mode: "number" })
      .notNull()
      .references(() => discussionThreads.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => profiles.userId),
    parentId: bigint("parent_id", { mode: "number" }),
    body: text("body").notNull(),
    state: text("state").notNull().default("visible"),
    pinned: boolean("pinned").notNull().default(false),
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("discussion_comments_id_thread_idx").on(t.id, t.threadId),
    foreignKey({ columns: [t.parentId, t.threadId], foreignColumns: [t.id, t.threadId] }),
    check("discussion_comments_body_check", sql`length(${t.body}) BETWEEN 2 AND 2000`),
    check("discussion_comments_state_check", sql`${t.state} IN ('visible','removed','hidden')`),
    check("discussion_comments_parent_check", sql`${t.parentId} IS NULL OR ${t.parentId}<>${t.id}`),
    check("discussion_comments_pin_check", sql`NOT ${t.pinned} OR ${t.parentId} IS NULL`),
    index("discussion_comments_page_idx").on(t.threadId, t.parentId, t.id),
    index("discussion_comments_rate_idx").on(t.authorId, t.createdAt),
  ],
);
export const communityReports = pgTable(
  "community_reports",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => profiles.userId),
    targetKind: text("target_kind").notNull(),
    targetRef: text("target_ref").notNull(),
    commentId: bigint("comment_id", { mode: "number" }).references(() => discussionComments.id),
    linkId: uuid("link_id"),
    snapshot: text("snapshot").notNull(),
    dedupKey: text("dedup_key").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("open"),
    revision: integer("revision").notNull().default(1),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("community_reports_once_idx").on(
      t.reporterId,
      t.targetKind,
      t.targetRef,
      t.dedupKey,
    ),
    index("community_reports_queue_idx").on(t.status, t.id),
    index("community_reports_rate_idx").on(t.reporterId, t.createdAt),
  ],
);
export const blockedCommunityLinks = pgTable(
  "blocked_community_links",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    targetKind: text("target_kind").notNull(),
    targetRef: text("target_ref").notNull(),
    url: text("url").notNull(),
    urlHash: text("url_hash").notNull(),
    reason: text("reason").notNull(),
    active: boolean("active").notNull().default(true),
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("blocked_community_links_once_idx").on(t.targetKind, t.targetRef, t.urlHash)],
);
