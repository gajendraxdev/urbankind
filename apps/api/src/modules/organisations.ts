import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { organisationDetailsSchema } from "@urbankind/shared";
import { query, slugify } from "../domain.ts";
import { AppError, badRequest, conflict } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { requireViewer } from "./access.ts";
import { organisationProfileRoutes } from "./organisation-profiles.ts";
import { organisationTeamRoutes } from "./organisation-team.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { organisationMembershipRoutes } from "./organisation-membership.ts";
import { auditMembership, teamHref } from "../services/organisation-membership.ts";
import { notifyUsers } from "../services/notifications.ts";
import { pendingMembership } from "../services/membership-queries.ts";

const registrationSchema = organisationDetailsSchema
  .pick({
    name: true,
    kind: true,
    summary: true,
    about: true,
    focus: true,
    city: true,
    neighbourhood: true,
    website: true,
    cover: true,
  })
  .extend({
    website: organisationDetailsSchema.shape.website.default(""),
    cover: organisationDetailsSchema.shape.cover.default(""),
  });
export async function organisationsWorkflows(app: FastifyInstance) {
  await organisationProfileRoutes(app);
  await organisationTeamRoutes(app);
  await organisationMembershipRoutes(app);
  app.get("/workspace/:slug/team", async (request, reply) => {
    const user = requireViewer(request);
    const slug = z
      .string()
      .min(1)
      .max(100)
      .parse((request.params as { slug: string }).slug);
    const data = await app.db.transaction(async (tx) => {
      // A shared row lock keeps permissions, proposals, members and revision on one snapshot.
      const [org] = await query<{ id: number; owner_id: string; team_revision: number }>(
        tx,
        sql`SELECT id,owner_id,team_revision FROM organisations WHERE slug=${slug} FOR SHARE`,
      );
      if (!org) throw new AppError(403, "forbidden", "You are not on this organisation team.");
      const [member] = await query<{ role: string }>(
        tx,
        sql`SELECT role FROM organisation_members WHERE org_id=${org.id} AND user_id=${user.id}`,
      );
      if (!member) throw new AppError(403, "forbidden", "You are not on this organisation team.");
      return {
        revision: Number(org.team_revision),
        role: member.role,
        members: await query(
          tx,
          sql`SELECT p.public_id AS id,p.display_name,m.role FROM organisation_members m JOIN profiles p ON p.user_id=m.user_id WHERE m.org_id=${org.id} ORDER BY p.display_name,p.public_id`,
        ),
        volunteers: await query(
          tx,
          sql`SELECT s.display_name,m.title FROM mission_signups s JOIN missions m ON m.id=s.mission_id WHERE m.org_id=${org.id} ORDER BY m.starts_at`,
        ),
        membership: org.owner_id === user.id ? await pendingMembership(tx, org.id) : null,
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });
  app.post("/organisations", async (request, reply) => {
    const user = requireViewer(request);
    const b = registrationSchema.parse(request.body);
    const [city] = await query<{ name: string }>(
      app.db,
      sql`SELECT name FROM cities WHERE slug=${b.city}`,
    );
    if (!city) throw badRequest("Choose a supported city.");
    const orgSlug = `${slugify(b.name)}-${randomBytes(3).toString("hex")}`;
    await app.db.transaction(async (tx) => {
      const cover = await ownedMedia({ db: tx }, user.id, b.cover);
      const [org] = await query<{ id: number }>(
        tx,
        sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,website,owner_id) VALUES(${orgSlug},${b.name},${b.kind},${b.summary},${b.about},${b.focus},${b.neighbourhood},${city.name},${b.city},${cover ?? ""},${b.website || null},${user.id}) RETURNING id`,
      );
      await tx.execute(
        sql`INSERT INTO organisation_members(org_id,user_id,role) VALUES(${org.id},${user.id},'owner')`,
      );
    });
    return reply.data({ slug: orgSlug }, 201);
  });
  app.post("/organisations/:slug/verification", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({
        registrationNumber: z.string().trim().min(4).max(120),
        note: z.string().trim().min(20).max(2000),
      })
      .parse(request.body);
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, orgSlugFromRequest(request.params), user.id);
      if (org.kind === "government")
        throw conflict(
          "Submit your authority identity and service scope from the Authority section.",
        );
      const changed = await query(
        tx,
        sql`UPDATE organisations SET registration_number=${b.registrationNumber},verification_note=${b.note},verification_status='pending',review_revision=review_revision+1 WHERE id=${org.id} AND NOT verified RETURNING id`,
      );
      if (!changed.length) throw conflict("Your organisation has already been verified.");
    });
    return reply.data({ saved: true });
  });
  app.post("/organisations/:slug/members", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({
        member: z.string().uuid(),
        role: z.enum(["admin", "member"]),
        expectedRevision: z.number().int().positive(),
      })
      .strict()
      .parse(request.body);
    await app.db.transaction(async (tx) => {
      const current = await lockOrganisation(tx, orgSlugFromRequest(request.params), user.id, true);
      const [revision] = await query(
        tx,
        sql`SELECT team_revision FROM organisations WHERE id=${current.id}`,
      );
      if (revision.team_revision !== b.expectedRevision)
        throw conflict("The team changed. Reload it before continuing.");
      const [profile] = await query<{ user_id: string; role: string }>(
        tx,
        sql`SELECT p.user_id,m.role FROM profiles p JOIN organisation_members m ON m.user_id=p.user_id WHERE m.org_id=${current.id} AND p.public_id=${b.member}`,
      );
      if (!profile)
        throw badRequest("Choose a current team member. Use invitations to add someone new.");
      if (profile.user_id === current.owner_id)
        throw conflict("The owner's role cannot be changed here.");
      if (profile.role === b.role) return;
      if (b.role === "member") {
        const active = await query(
          tx,
          sql`SELECT 1 FROM authority_assignments WHERE org_id=${current.id} AND assignee_id=${profile.user_id} AND status<>'closed' LIMIT 1`,
        );
        if (active.length)
          throw conflict("Reassign this person's open authority work before changing their role.");
      }
      await tx.execute(
        sql`UPDATE organisation_members SET role=${b.role} WHERE org_id=${current.id} AND user_id=${profile.user_id}`,
      );
      await tx.execute(
        sql`UPDATE organisations SET team_revision=team_revision+1 WHERE id=${current.id}`,
      );
      await notifyUsers(tx, [profile.user_id], {
        title: "Your organisation role was updated.",
        href: teamHref(orgSlugFromRequest(request.params)),
        kind: "organisation_membership",
      });
      await auditMembership(
        tx,
        user.id,
        "role",
        orgSlugFromRequest(request.params),
        `Team member ${b.member}: ${profile.role} to ${b.role}.`,
      );
    });
    return reply.data({ saved: true });
  });
}

function orgSlugFromRequest(params: unknown) {
  return (params as { slug: string }).slug;
}
