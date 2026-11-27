import { sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import {
  authorityApplicationSchema,
  categories,
  moderationNoteSchema,
  positiveId,
} from "@urbankind/shared";
import { query } from "../domain.ts";
import { conflict, badRequest, notFound } from "../errors.ts";
import { requireAdmin, requireViewer } from "./access.ts";
import {
  authorityApproved,
  authorityAudit,
  authorityContext,
  authorityManager,
  requireAuthorityStaff,
} from "../services/authorities.ts";
import { checkRevision } from "../services/discussions.ts";
import { authorityHandlingRoutes } from "./authority-handling.ts";
const slugParams = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(100),
});
export async function authorityRoutes(app: FastifyInstance) {
  await authorityHandlingRoutes(app);
  app.get("/workspace/:slug/authority", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = slugParams.parse(request.params);
    const data = await app.db.transaction(async (tx) => {
      const context = await authorityContext(tx, slug, user, true);
      requireAuthorityStaff(context);
      const manager = authorityManager(context);
      const [application] = await query(
        tx,
        manager
          ? sql`SELECT subtype,official_website,official_email,phone,services,communities,categories,evidence_note,review_note,status,revision,identity_revision FROM authority_profiles WHERE org_id=${context.id}`
          : sql`SELECT subtype,services,communities,categories,status,revision FROM authority_profiles WHERE org_id=${context.id}`,
      );
      const team = manager
        ? await query(
            tx,
            sql`SELECT p.public_id AS id,p.display_name AS name,m.role FROM organisation_members m JOIN profiles p ON p.user_id=m.user_id WHERE m.org_id=${context.id} ORDER BY p.display_name`,
          )
        : [];
      return {
        application: application ?? null,
        manager,
        approved: authorityApproved(context),
        identityRevision: context.review_revision,
        team,
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });
  app.post("/organisations/:slug/authority", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = slugParams.parse(request.params),
      b = authorityApplicationSchema.parse(request.body);
    if (b.categories.some((c) => !categories.includes(c as (typeof categories)[number])))
      throw badRequest("Choose supported reporting categories.");
    await app.db.transaction(async (tx) => {
      const context = await authorityContext(tx, slug, user, true);
      requireAuthorityStaff(context, true);
      checkRevision(context.revision ?? 0, b.expectedRevision);
      const supported = await query(
        tx,
        sql`SELECT slug FROM cities WHERE slug IN (${sql.join(
          b.communities.map((c) => sql`${c}`),
          sql`,`,
        )})`,
      );
      if (supported.length !== b.communities.length)
        throw badRequest("Choose existing service communities.");
      const outside = await query(
        tx,
        sql`SELECT a.id FROM authority_assignments a JOIN issues i ON i.id=a.issue_id WHERE a.org_id=${context.id} AND (NOT (${JSON.stringify(b.communities)}::jsonb ? i.city_slug) OR NOT (${JSON.stringify(b.categories)}::jsonb ? i.category)) LIMIT 1`,
      );
      if (outside.length)
        throw conflict(
          "Service scope must retain communities and categories with handling history. Contact a platform administrator before changing jurisdiction.",
        );
      await tx.execute(
        sql`UPDATE organisations SET verified=false,verification_status='pending',review_revision=review_revision+1 WHERE id=${context.id}`,
      );
      await tx.execute(
        sql`INSERT INTO authority_profiles(org_id,subtype,official_website,official_email,phone,services,communities,categories,evidence_note,identity_revision) VALUES(${context.id},${b.subtype},${b.officialWebsite},${b.officialEmail},${b.phone},${b.services},${JSON.stringify(b.communities)}::jsonb,${JSON.stringify(b.categories)}::jsonb,${b.evidenceNote},${context.review_revision + 1}) ON CONFLICT(org_id) DO UPDATE SET subtype=excluded.subtype,official_website=excluded.official_website,official_email=excluded.official_email,phone=excluded.phone,services=excluded.services,communities=excluded.communities,categories=excluded.categories,evidence_note=excluded.evidence_note,identity_revision=excluded.identity_revision,status='pending',review_note=NULL,reviewed_at=NULL,submitted_at=now(),revision=authority_profiles.revision+1`,
      );
      await authorityAudit(
        tx,
        user,
        slug,
        "application",
        "Identity and service scope submitted for manual review.",
      );
    });
    return reply.data({ saved: true });
  });
  app.get("/organisations/:slug/authority", async (request, reply) => {
    const { slug } = slugParams.parse(request.params);
    // The approval predicate and public projection must share one database snapshot.
    const [row] = await query<{
      approved_id: number | null;
      subtype: string;
      services: string;
      communities: string[];
      categories: string[];
    }>(
      app.db,
      sql`SELECT a.org_id AS approved_id,a.subtype,a.services,a.communities,a.categories FROM organisations o LEFT JOIN authority_profiles a ON a.org_id=o.id AND o.verified AND a.status='approved' AND a.identity_revision=o.review_revision WHERE o.slug=${slug} AND o.kind='government' AND NOT o.demo`,
    );
    if (!row) throw notFound("Public authority not found.");
    if (row.approved_id === null) return reply.data({ authority: null, status: "not_approved" });
    return reply.data({
      authority: {
        subtype: row.subtype,
        services: row.services,
        communities: row.communities,
        categories: row.categories,
      },
      status: "approved",
    });
  });
  app.get("/admin/authorities", async (request, reply) => {
    reply.header("Cache-Control", "private,no-store");
    requireAdmin(request);
    const { before } = z.object({ before: positiveId.optional() }).parse(request.query);
    const applications = await query(
      app.db,
      sql`SELECT o.slug,o.name,o.id,o.review_revision,o.verified,a.* FROM authority_profiles a JOIN organisations o ON o.id=a.org_id WHERE o.kind='government' ${before ? sql`AND o.id<${before}` : sql``} ORDER BY o.id DESC LIMIT 31`,
    );
    return reply.data({
      applications: applications.slice(0, 30),
      nextBefore: applications.length > 30 ? Number(applications[29].id) : null,
    });
  });
  app.post("/admin/authorities/:slug/suspend", async (request, reply) => {
    const user = requireAdmin(request),
      { slug } = slugParams.parse(request.params),
      b = z
        .object({
          note: moderationNoteSchema,
          expectedRevision: z.number().int().positive(),
          expectedIdentityRevision: z.number().int().nonnegative(),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const a = await authorityContext(tx, slug, user, true);
      checkRevision(a.revision ?? 0, b.expectedRevision);
      checkRevision(a.review_revision, b.expectedIdentityRevision);
      if (a.status !== "approved")
        throw conflict("Only an approved authority can be suspended here.");
      await tx.execute(
        sql`UPDATE organisations SET verified=false,verification_status='rejected',review_revision=review_revision+1 WHERE id=${a.id}`,
      );
      await tx.execute(
        sql`UPDATE authority_profiles SET status='rejected',review_note=${b.note},identity_revision=${a.review_revision + 1},revision=revision+1,reviewed_at=now() WHERE org_id=${a.id}`,
      );
      await authorityAudit(tx, user, slug, "suspend", b.note);
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) VALUES(${a.owner_id},'Authority handling was suspended after review.',${`/workspace?organisation=${slug}`})`,
      );
    });
    return reply.data({ saved: true });
  });
  app.post("/admin/authorities/:slug/review", async (request, reply) => {
    const user = requireAdmin(request),
      { slug } = slugParams.parse(request.params),
      b = z
        .object({
          decision: z.enum(["approved", "rejected"]),
          note: moderationNoteSchema,
          expectedRevision: z.number().int().positive(),
          expectedIdentityRevision: z.number().int().nonnegative(),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const context = await authorityContext(tx, slug, user, true);
      checkRevision(context.revision ?? 0, b.expectedRevision);
      checkRevision(context.review_revision, b.expectedIdentityRevision);
      if (context.status !== "pending" || context.identity_revision !== context.review_revision)
        throw conflict(
          "This authority identity changed. Ask its manager to resubmit the application.",
        );
      await tx.execute(
        sql`UPDATE organisations SET verified=${b.decision === "approved"},verification_status=${b.decision === "approved" ? "verified" : "rejected"},review_revision=review_revision+1 WHERE id=${context.id}`,
      );
      await tx.execute(
        sql`UPDATE authority_profiles SET status=${b.decision},review_note=${b.note},reviewed_at=now(),identity_revision=${context.review_revision + 1},revision=revision+1 WHERE org_id=${context.id}`,
      );
      await authorityAudit(tx, user, slug, `review.${b.decision}`, b.note);
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) VALUES(${context.owner_id},${`Authority application: ${b.decision}`},${`/workspace?organisation=${slug}`})`,
      );
    });
    return reply.data({ saved: true });
  });
}
