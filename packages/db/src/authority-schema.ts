import {
  bigint,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { organisations, issues, profiles, media } from "./schema.ts";
export const authorityProfiles = pgTable(
  "authority_profiles",
  {
    orgId: bigint("org_id", { mode: "number" })
      .primaryKey()
      .references(() => organisations.id, { onDelete: "cascade" }),
    subtype: text("subtype").notNull(),
    officialWebsite: text("official_website").notNull(),
    officialEmail: text("official_email").notNull(),
    phone: text("phone").notNull(),
    services: text("services").notNull(),
    communities: jsonb("communities").$type<string[]>().notNull(),
    categories: jsonb("categories").$type<string[]>().notNull(),
    evidenceNote: text("evidence_note").notNull(),
    reviewNote: text("review_note"),
    status: text("status").notNull().default("pending"),
    revision: integer("revision").notNull().default(1),
    identityRevision: integer("identity_revision").notNull(),
    reviewedAt: timestamp("reviewed_at"),
    submittedAt: timestamp("submitted_at").notNull().defaultNow(),
  },
  (t) => [index("authority_profiles_review_idx").on(t.status, t.orgId)],
);
export const authorityAssignments = pgTable(
  "authority_assignments",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    issueId: bigint("issue_id", { mode: "number" })
      .notNull()
      .unique()
      .references(() => issues.id, { onDelete: "cascade" }),
    orgId: bigint("org_id", { mode: "number" })
      .notNull()
      .references(() => authorityProfiles.orgId),
    assigneeId: text("assignee_id")
      .notNull()
      .references(() => profiles.userId),
    status: text("status").notNull().default("assigned"),
    revision: integer("revision").notNull().default(1),
    round: integer("round").notNull().default(1),
    completedBy: text("completed_by").references(() => profiles.userId),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("authority_assignments_team_idx").on(t.orgId, t.assigneeId, t.id)],
);
export const authorityUpdates = pgTable(
  "authority_updates",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    assignmentId: bigint("assignment_id", { mode: "number" })
      .notNull()
      .references(() => authorityAssignments.id, { onDelete: "cascade" }),
    actorId: text("actor_id")
      .notNull()
      .references(() => profiles.userId),
    kind: text("kind").notNull(),
    body: text("body").notNull(),
    photoKey: text("photo_key").references(() => media.key),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("authority_updates_assignment_idx").on(t.assignmentId, t.id)],
);
export const authorityVerifications = pgTable(
  "authority_verifications",
  {
    assignmentId: bigint("assignment_id", { mode: "number" })
      .notNull()
      .references(() => authorityAssignments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId),
    round: integer("round").notNull(),
    note: text("note").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.assignmentId, t.userId, t.round] })],
);
