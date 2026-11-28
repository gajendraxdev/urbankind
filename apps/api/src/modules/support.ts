import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query } from "../domain.ts";
import { conflict } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { resolveSupport, publicSupport } from "../services/support-targets.ts";
import {
  createDonation,
  readDonation,
  decideDonation,
  donationPage,
} from "../services/donations.ts";

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
const kind = z.enum(["organisation", "mission", "campaign"]);
const paging = z
  .object({
    before: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(60).default(25),
  })
  .strict();
const idParams = z.object({ id: z.string().uuid() });
export async function supportRoutes(app: FastifyInstance) {
  app.get("/support/:kind/:slug", async (request, reply) => {
    const p = z.object({ kind, slug }).parse(request.params);
    return reply.data(publicSupport(await resolveSupport(app.db, p.kind, p.slug)));
  });
  app.post("/donation-orders", async (request, reply) => {
    const user = requireViewer(request),
      body = z
        .object({
          kind,
          slug,
          amount: z.number().int().min(100).max(50000),
          requestKey: z.string().uuid(),
        })
        .strict()
        .parse(request.body);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await createDonation(app.db, user.id, body), 201);
  });
  app.get("/donation-orders/:id", async (request, reply) => {
    const user = requireViewer(request),
      { id } = idParams.parse(request.params);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await readDonation(app.db, id, user.id));
  });
  app.post("/donation-orders/:id/complete", async (request, reply) => {
    const user = requireViewer(request),
      { id } = idParams.parse(request.params),
      { outcome } = z
        .object({ outcome: z.enum(["success", "failure"]) })
        .strict()
        .parse(request.body);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await decideDonation(app.db, id, user.id, outcome));
  });
  app.post("/donation-orders/:id/cancel", async (request, reply) => {
    const user = requireViewer(request),
      { id } = idParams.parse(request.params);
    z.object({}).strict().parse(request.body);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await decideDonation(app.db, id, user.id, "cancel"));
  });
  app.get("/me/donations", async (request, reply) => {
    const user = requireViewer(request),
      p = paging.parse(request.query);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await donationPage(app.db, user.id, { userId: user.id }, p.limit, p.before));
  });
  app.get("/workspace/:slug/support", async (request, reply) => {
    const user = requireViewer(request),
      p = paging.parse(request.query),
      { slug: s } = z.object({ slug }).parse(request.params);
    const data = await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, s, user.id);
      const [settings] = await query<{ enabled: boolean; message: string; revision: number }>(
        tx,
        sql`SELECT enabled,message,revision FROM organisation_support_settings WHERE org_id=${org.id}`,
      );
      const [totals] = await query<{ mockAmount: number; mockCount: number }>(
        tx,
        sql`SELECT COALESCE(sum(amount_inr),0)::float8 AS "mockAmount",count(*)::int AS "mockCount" FROM donation_orders WHERE org_id=${org.id} AND status='succeeded' AND mode='mock'`,
      );
      return {
        settings: settings ?? { enabled: false, message: "", revision: 0 },
        verified: org.verified,
        canManageSettings: org.owner_id === user.id,
        totals: { ...totals, realAmount: 0 },
        orders: await donationPage(tx, user.id, { orgId: org.id }, p.limit, p.before),
      };
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });
  app.post("/organisations/:slug/support-settings", async (request, reply) => {
    const user = requireViewer(request),
      { slug: s } = z.object({ slug }).parse(request.params),
      b = z
        .object({
          enabled: z.boolean(),
          message: z.string().trim().max(1000).default(""),
          expectedRevision: z.number().int().nonnegative(),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, s, user.id, true);
      if (b.enabled && !org.verified)
        throw conflict("Complete organisation verification before enabling support.");
      const [current] = await query<{ revision: number }>(
        tx,
        sql`SELECT revision FROM organisation_support_settings WHERE org_id=${org.id}`,
      );
      if ((current?.revision ?? 0) !== b.expectedRevision)
        throw conflict("Support settings changed. Reload them before saving.");
      await tx.execute(
        sql`INSERT INTO organisation_support_settings(org_id,enabled,message,updated_by) VALUES(${org.id},${b.enabled},${b.message},${user.id}) ON CONFLICT(org_id) DO UPDATE SET enabled=excluded.enabled,message=excluded.message,revision=organisation_support_settings.revision+1,updated_by=excluded.updated_by,updated_at=now()`,
      );
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'organisation.support_settings',${s},${b.enabled ? "Mock organisation support enabled." : "Organisation support disabled."})`,
      );
    });
    return reply.data({ saved: true });
  });
}
