import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query } from "../domain.ts";
import { notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import {
  createInvitation,
  createJoinRequest,
  lockMembershipOrganisation,
  requireMembershipOwner,
  respondInvitation,
  revokeInvitation,
  respondJoinRequest,
} from "../services/organisation-membership.ts";
import {
  membershipKind,
  ownMembershipPage,
  pendingMembership,
} from "../services/membership-queries.ts";

const slugParams = z.object({ slug: z.string().min(1).max(100) });
const decisionParams = slugParams.extend({ id: z.string().uuid() });
export async function organisationMembershipRoutes(app: FastifyInstance) {
  app.get("/memberships", async (request, reply) => {
    const user = requireViewer(request);
    const invitations = await ownMembershipPage(app.db, user.id, "invitations", 100);
    const requests = await ownMembershipPage(app.db, user.id, "requests", 100);
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      invitations: invitations.items,
      requests: requests.items,
      cursors: { invitations: invitations.nextCursor, requests: requests.nextCursor },
      totals: { invitations: invitations.total, requests: requests.total },
    });
  });
  app.get("/memberships/:kind", async (request, reply) => {
    const user = requireViewer(request);
    const { kind } = z.object({ kind: membershipKind }).parse(request.params);
    const { before, limit } = z
      .object({
        before: z.string().min(1).max(600).optional(),
        limit: z.coerce.number().int().min(1).max(100).default(25),
      })
      .strict()
      .parse(request.query);
    const page = await ownMembershipPage(app.db, user.id, kind, limit, before);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(page);
  });
  app.get("/organisations/:slug/membership", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = slugParams.parse(request.params);
    const [org] = await query<{ id: number }>(
      app.db,
      sql`SELECT id FROM organisations WHERE slug=${slug}`,
    );
    if (!org) throw notFound("Organisation not found.");
    reply.header("Cache-Control", "private,no-store");
    const [member] = await query(
      app.db,
      sql`SELECT role FROM organisation_members WHERE org_id=${org.id} AND user_id=${user.id}`,
    );
    const [invitation] = await query(
      app.db,
      sql`SELECT id,role FROM organisation_invitations WHERE org_id=${org.id} AND email=${user.id} AND status='pending' AND expires_at>now()`,
    );
    const [application] = await query(
      app.db,
      sql`SELECT id FROM organisation_join_requests WHERE org_id=${org.id} AND user_id=${user.id} AND status='pending'`,
    );
    return reply.data({
      member: member ?? null,
      invitation: invitation ?? null,
      request: application ?? null,
    });
  });
  app.get("/workspace/:slug/membership", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = slugParams.parse(request.params);
    const data = await app.db.transaction(async (tx) => {
      const org = await lockMembershipOrganisation(tx, slug);
      requireMembershipOwner(org, user.id);
      return pendingMembership(tx, org.id);
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });
  app.post("/organisations/:slug/invitations", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = slugParams.parse(request.params);
    const b = z
      .object({
        email: z
          .string()
          .trim()
          .email()
          .max(254)
          .transform((v) => v.toLowerCase()),
        role: z.enum(["member", "admin"]),
      })
      .strict()
      .parse(request.body);
    return reply.data(await createInvitation(app.db, slug, user.id, b.email, b.role), 201);
  });
  app.post("/organisation-invitations/:id/respond", async (request, reply) => {
    const user = requireViewer(request),
      { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { action } = z
      .object({ action: z.enum(["accept", "decline"]) })
      .strict()
      .parse(request.body);
    return reply.data(await respondInvitation(app.db, id, user.id, action));
  });
  app.post("/organisations/:slug/invitations/:id/revoke", async (request, reply) => {
    const user = requireViewer(request),
      { slug, id } = decisionParams.parse(request.params);
    z.object({}).strict().parse(request.body);
    return reply.data(await revokeInvitation(app.db, slug, id, user.id));
  });
  app.post("/organisations/:slug/join-requests", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = slugParams.parse(request.params);
    const { message } = z
      .object({ message: z.string().trim().max(500).default("") })
      .strict()
      .parse(request.body);
    return reply.data(await createJoinRequest(app.db, slug, user.id, message), 201);
  });
  app.post("/organisations/:slug/join-requests/:id/respond", async (request, reply) => {
    const user = requireViewer(request),
      { slug, id } = decisionParams.parse(request.params);
    const { action } = z
      .object({ action: z.enum(["approve", "decline", "withdraw"]) })
      .strict()
      .parse(request.body);
    return reply.data(await respondJoinRequest(app.db, slug, id, user.id, action));
  });
}
