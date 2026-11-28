import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

function createdAt() {
  return timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();
}

export const organisations = pgTable("organisations", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  summary: text("summary").notNull(),
  about: text("about").notNull(),
  focus: text("focus").notNull(),
  neighbourhood: text("neighbourhood").notNull(),
  city: text("city").notNull().default("Pune"),
  verified: boolean("verified").notNull().default(false),
  coverUrl: text("cover_url").notNull(),
  website: text("website"),
  logoUrl: text("logo_url"),
  serviceAreas: jsonb("service_areas").$type<string[]>().notNull().default([]),
  languages: jsonb("languages").$type<string[]>().notNull().default([]),
  foundingYear: integer("founding_year"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  publicAddress: text("public_address"),
  links: jsonb("links").notNull().default([]),
  citySlug: text("city_slug").notNull().default("pune"),
  ownerId: text("owner_id").references(() => profiles.userId),
  verificationStatus: text("verification_status").notNull().default("unverified"),
  profileRevision: integer("profile_revision").notNull().default(1),
  teamRevision: integer("team_revision").notNull().default(1),
  reviewRevision: integer("review_revision").notNull().default(0),
  registrationNumber: text("registration_number"),
  verificationNote: text("verification_note"),
  demo: boolean("demo").notNull().default(false),
  createdAt: createdAt(),
});

export const issues = pgTable(
  "issues",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    category: text("category").notNull(),
    severity: text("severity").notNull(),
    status: text("status").notNull(),
    neighbourhood: text("neighbourhood").notNull(),
    address: text("address").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    photoUrl: text("photo_url").notNull(),
    afterPhotoUrl: text("after_photo_url"),
    reporterName: text("reporter_name").notNull(),
    reporterId: text("reporter_id"),
    orgId: bigint("org_id", { mode: "number" }).references(() => organisations.id),
    baseConfirms: integer("base_confirms").notNull().default(0),
    riskNote: text("risk_note"),
    citySlug: text("city_slug").notNull().default("pune"),
    demo: boolean("demo").notNull().default(false),
    analysisStatus: text("analysis_status").notNull().default("not_requested"),
    publicationStatus: text("publication_status").notNull().default("pending"),
    analysis: jsonb("analysis"),
    completionNote: text("completion_note"),
    completedBy: text("completed_by"),
    resolutionRound: integer("resolution_round").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    index("issues_city_created_idx").on(t.citySlug, t.createdAt),
    index("issues_org_discovery_idx")
      .on(
        t.orgId,
        sql`(${t.status} NOT IN ('verified_resolved','duplicate','rejected')) DESC`,
        t.createdAt.desc(),
        t.id.desc(),
      )
      .where(sql`${t.publicationStatus}='published'`),
  ],
);

export const issueEvents = pgTable("issue_events", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  issueId: bigint("issue_id", { mode: "number" })
    .notNull()
    .references(() => issues.id),
  label: text("label").notNull(),
  detail: text("detail"),
  happenedAt: timestamp("happened_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const confirmations = pgTable(
  "confirmations",
  {
    issueId: bigint("issue_id", { mode: "number" })
      .notNull()
      .references(() => issues.id),
    userId: text("user_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.issueId] })],
);

export const missions = pgTable(
  "missions",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    issueId: bigint("issue_id", { mode: "number" }).references(() => issues.id),
    orgId: bigint("org_id", { mode: "number" })
      .notNull()
      .references(() => organisations.id),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    neighbourhood: text("neighbourhood").notNull(),
    address: text("address").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    volunteerGoal: integer("volunteer_goal").notNull(),
    baseVolunteers: integer("base_volunteers").notNull().default(0),
    photoUrl: text("photo_url").notNull(),
    safety: text("safety").notNull(),
    bring: text("bring").notNull(),
    citySlug: text("city_slug").notNull().default("pune"),
    status: text("status").notNull().default("open"),
    revision: integer("revision").notNull().default(1),
    outcomeNote: text("outcome_note"),
    completionPhoto: text("completion_photo"),
    demo: boolean("demo").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("missions_city_starts_idx").on(t.citySlug, t.startsAt),
    index("missions_org_starts_idx").on(t.orgId, t.startsAt, t.id),
  ],
);

export const missionSignups = pgTable(
  "mission_signups",
  {
    missionId: bigint("mission_id", { mode: "number" })
      .notNull()
      .references(() => missions.id),
    userId: text("user_id").notNull(),
    displayName: text("display_name").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.missionId, table.userId] })],
);

export const campaigns = pgTable("campaigns", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  missionId: bigint("mission_id", { mode: "number" })
    .notNull()
    .references(() => missions.id),
  orgId: bigint("org_id", { mode: "number" })
    .notNull()
    .references(() => organisations.id),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  targetInr: integer("target_inr").notNull(),
  simulated: boolean("simulated").notNull().default(true),
  createdAt: createdAt(),
});

export const campaignItems = pgTable("campaign_items", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  campaignId: bigint("campaign_id", { mode: "number" })
    .notNull()
    .references(() => campaigns.id),
  label: text("label").notNull(),
  estimateInr: integer("estimate_inr").notNull(),
  sortOrder: integer("sort_order").notNull(),
});

export const organisationSupportSettings = pgTable("organisation_support_settings", {
  orgId: bigint("org_id", { mode: "number" })
    .primaryKey()
    .references(() => organisations.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  message: text("message").notNull().default(""),
  revision: integer("revision").notNull().default(1),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const donationOrders = pgTable(
  "donation_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId),
    orgId: bigint("org_id", { mode: "number" })
      .notNull()
      .references(() => organisations.id),
    missionId: bigint("mission_id", { mode: "number" }).references(() => missions.id),
    campaignId: bigint("campaign_id", { mode: "number" }).references(() => campaigns.id),
    kind: text("kind").notNull(),
    targetSlug: text("target_slug").notNull(),
    targetTitle: text("target_title").notNull(),
    organisationName: text("organisation_name").notNull(),
    donorName: text("donor_name").notNull(),
    amountInr: integer("amount_inr").notNull(),
    currency: text("currency").notNull().default("INR"),
    mode: text("mode").notNull().default("mock"),
    status: text("status").notNull().default("pending"),
    requestKey: uuid("request_key").notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`now()+interval '30 minutes'`),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("donation_orders_user_id_request_key_key").on(t.userId, t.requestKey),
    index("donation_orders_user_recent_idx").on(t.userId, t.createdAt.desc(), t.id.desc()),
    index("donation_orders_org_recent_idx").on(t.orgId, t.createdAt.desc(), t.id.desc()),
    index("donation_orders_campaign_success_idx")
      .on(t.campaignId)
      .where(sql`${t.status}='succeeded'`),
  ],
);

export const contributions = pgTable(
  "contributions",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    campaignId: bigint("campaign_id", { mode: "number" })
      .notNull()
      .references(() => campaigns.id),
    userId: text("user_id"),
    displayName: text("display_name").notNull(),
    amountInr: integer("amount_inr").notNull(),
    kind: text("kind").notNull().default("money"),
    simulated: boolean("simulated").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("contributions_user_campaign_unique").on(table.userId, table.campaignId)],
);

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: text("user_id").notNull(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const loginCodes = pgTable("login_codes", {
  email: text("email").primaryKey(),
  code: text("code").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  attempts: integer("attempts").notNull().default(0),
});

export const profiles = pgTable("profiles", {
  discussionNotifications: boolean("discussion_notifications").notNull().default(true),
  notificationEmails: boolean("notification_emails").notNull().default(true),
  userId: text("user_id").primaryKey(),
  revision: integer("revision").notNull().default(1),
  publicId: uuid("public_id").notNull().defaultRandom().unique(),
  bio: text("bio").notNull().default(""),
  avatarKey: text("avatar_key").notNull().default(""),
  avatarSource: text("avatar_source").notNull().default(""),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  languages: jsonb("languages").$type<string[]>().notNull().default([]),
  availability: text("availability").notNull().default("not_specified"),
  visibility: text("visibility").notNull().default("private"),
  showCommunity: boolean("show_community").notNull().default(false),
  links: jsonb("links").notNull().default([]),
  displayName: text("display_name").notNull(),
  neighbourhood: text("neighbourhood"),
  citySlug: text("city_slug").notNull().default("pune"),
  role: text("role").notNull().default("citizen"),
  interests: text("interests").notNull().default(""),
  onboarded: boolean("onboarded").notNull().default(false),
  createdAt: createdAt(),
});

export const googlePhotoJobs = pgTable(
  "google_photo_jobs",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    pictureUrl: text("picture_url").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lease: uuid("lease"),
    lockedAt: timestamp("locked_at", { withTimezone: true, mode: "date" }),
    availableAt: timestamp("available_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("google_photo_jobs_claim_idx").on(t.status, t.availableAt)],
);

export const cities = pgTable("cities", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  region: text("region").notNull(),
  country: text("country").notNull().default("IN"),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
});
export const organisationMembers = pgTable(
  "organisation_members",
  {
    orgId: bigint("org_id", { mode: "number" })
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: text("role").notNull().default("member"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);
export const media = pgTable("media", {
  key: text("key").primaryKey(),
  variantVersion: integer("variant_version").notNull().default(0),
  cleanupAfter: timestamp("cleanup_after", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
  deleting: boolean("deleting").notNull().default(false),
  retained: boolean("retained").notNull().default(false),
  ownerId: text("owner_id").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  provider: text("provider").notNull(),
  createdAt: createdAt(),
});
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  revision: integer("revision").notNull().default(1),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const mediaUploads = pgTable(
  "media_uploads",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    stagingKey: text("staging_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    status: text("status").notNull().default("pending"),
    mediaKey: text("media_key"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("media_uploads_owner_idx").on(t.ownerId, t.status, t.expiresAt)],
);
export const imageJobs = pgTable(
  "image_jobs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    issueId: bigint("issue_id", { mode: "number" })
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
    lockedAt: timestamp("locked_at", { mode: "date", withTimezone: true }),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("image_jobs_claim_idx").on(t.status, t.availableAt)],
);
export const resolutionVerifications = pgTable(
  "resolution_verifications",
  {
    issueId: bigint("issue_id", { mode: "number" })
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    round: integer("round").notNull().default(1),
    note: text("note").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.issueId, t.userId, t.round] })],
);
export const posts = pgTable("posts", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  orgId: bigint("org_id", { mode: "number" })
    .notNull()
    .references(() => organisations.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull(),
  body: text("body").notNull(),
  photoUrl: text("photo_url"),
  citySlug: text("city_slug").notNull(),
  createdAt: createdAt(),
});
export const notifications = pgTable(
  "notifications",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    href: text("href").notNull(),
    kind: text("kind").notNull().default("activity"),
    read: boolean("read").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("notifications_unread_owner_idx")
      .on(t.userId, t.id)
      .where(sql`NOT ${t.read}`),
    index("notifications_owner_recent_idx").on(t.userId, t.createdAt.desc(), t.id.desc()),
  ],
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    notificationId: bigint("notification_id", { mode: "number" })
      .primaryKey()
      .references(() => notifications.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
    lease: uuid("lease"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
    invitationId: uuid("invitation_id").references(() => organisationInvitations.id, {
      onDelete: "cascade",
    }),
  },
  (t) => [index("notification_deliveries_claim_idx").on(t.status, t.availableAt)],
);
export const auditLogs = pgTable("audit_logs", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
  detail: text("detail"),
  createdAt: createdAt(),
});

export const organisationInvitations = pgTable(
  "organisation_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: bigint("org_id", { mode: "number" })
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    status: text("status").notNull().default("pending"),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`now()+interval '7 days'`),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("organisation_invitation_pending_idx")
      .on(t.orgId, t.email)
      .where(sql`${t.status}='pending'`),
    index("organisation_invitations_recipient_idx").on(t.email, t.createdAt.desc()),
    index("organisation_invitations_org_recent_idx").on(t.orgId, t.createdAt.desc()),
  ],
);

export const organisationJoinRequests = pgTable(
  "organisation_join_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: bigint("org_id", { mode: "number" })
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId),
    message: text("message").notNull().default(""),
    status: text("status").notNull().default("pending"),
    createdAt: createdAt(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: text("decided_by"),
  },
  (t) => [
    uniqueIndex("organisation_join_request_pending_idx")
      .on(t.orgId, t.userId)
      .where(sql`${t.status}='pending'`),
    index("organisation_join_requests_applicant_idx").on(t.userId, t.createdAt.desc()),
  ],
);

export const resourceRequests = pgTable("resource_requests", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  orgId: bigint("org_id", { mode: "number" })
    .notNull()
    .references(() => organisations.id),
  missionId: bigint("mission_id", { mode: "number" }).references(() => missions.id),
  citySlug: text("city_slug").notNull(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull(),
  unit: text("unit").notNull(),
  status: text("status").notNull().default("open"),
  revision: integer("revision").notNull().default(1),
  createdAt: createdAt(),
});
export const resourcePledges = pgTable(
  "resource_pledges",
  {
    requestId: bigint("request_id", { mode: "number" })
      .notNull()
      .references(() => resourceRequests.id),
    userId: text("user_id").notNull(),
    quantity: integer("quantity").notNull(),
    note: text("note").notNull(),
    status: text("status").notNull().default("pledged"),
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.userId] })],
);

export const privacyRequests = pgTable(
  "privacy_requests",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId),
    kind: text("kind").notNull(),
    note: text("note").notNull(),
    status: text("status").notNull().default("open"),
    response: text("response"),
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("privacy_requests_status_id_idx").on(t.status, t.id)],
);
