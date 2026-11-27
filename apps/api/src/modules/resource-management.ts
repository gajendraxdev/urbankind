import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query } from "../domain.ts";
import { badRequest, conflict, notFound } from "../errors.ts";
import { demoVisible } from "../services/demo-data.ts";
import { requireLiveRecord } from "../services/civic-eligibility.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { requireOrg, requireViewer, selectedCity, everywhere } from "./access.ts";
import type { Executor } from "../services/discussions.ts";
import { discoveryPage } from "../services/pagination.ts";

const idOf = (params: unknown) =>
  z.coerce
    .number()
    .int()
    .positive()
    .parse((params as { id: string }).id);
const pledgeFields = {
  quantity: z.number().int().min(1).max(10000),
  note: z.string().trim().min(10).max(1000),
};
async function lockRequest(db: Executor, id: number) {
  const [r] = await query<{
    id: number;
    org_id: number;
    quantity: number;
    status: string;
    revision: number;
    demo: boolean;
  }>(
    db,
    sql`SELECT r.*,o.demo FROM resource_requests r JOIN organisations o ON o.id=r.org_id WHERE r.id=${id} FOR UPDATE OF r`,
  );
  if (!r) throw notFound("Request not found.");
  requireLiveRecord(r);
  return r;
}
async function lockRequestOrganisation(db: Executor, id: number, userId: string) {
  const [o] = await query<{ slug: string }>(
    db,
    sql`SELECT o.slug FROM organisations o JOIN resource_requests r ON r.org_id=o.id WHERE r.id=${id}`,
  );
  if (!o) throw notFound("Request not found.");
  return lockOrganisation(db, o.slug, userId);
}
export async function resourceManagementRoutes(app: FastifyInstance) {
  app.get("/resource-requests", async (request, reply) => {
    const b = discoveryPage.parse(request.query);
    const city = await selectedCity(app, request);
    const [total] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM resource_requests r JOIN organisations o ON o.id=r.org_id WHERE ${everywhere(request) ? sql`true` : sql`r.city_slug=${city.slug}`} AND ${demoVisible("o")}`,
    );
    const rows = await query(
      app.db,
      sql`SELECT r.*,o.slug AS org_slug,o.name AS org_name,o.demo,COALESCE((SELECT SUM(quantity) FROM resource_pledges WHERE request_id=r.id AND status<>'withdrawn'),0)::int AS pledged,(SELECT json_build_object('quantity',quantity,'note',note,'status',status,'revision',revision) FROM resource_pledges WHERE request_id=r.id AND user_id=${request.viewer?.id ?? ""}) AS viewer_pledge FROM resource_requests r JOIN organisations o ON o.id=r.org_id WHERE ${everywhere(request) ? sql`true` : sql`r.city_slug=${city.slug}`} AND ${demoVisible("o")} ${b.before ? sql`AND r.id<${b.before}` : sql``} ORDER BY r.id DESC LIMIT ${b.limit + 1}`,
    );
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      requests: rows.slice(0, b.limit),
      total: Number(total.n),
      nextCursor: rows.length > b.limit ? Number(rows[b.limit - 1].id) : null,
    });
  });
  app.get("/workspace/:slug/resources", async (request, reply) => {
    const o = await requireOrg(app, request, (request.params as { slug: string }).slug);
    return reply.data({
      requests: await query(
        app.db,
        sql`SELECT id,title,quantity,unit,status,revision FROM resource_requests WHERE org_id=${o.id} ORDER BY id DESC`,
      ),
      pledges: await query(
        app.db,
        sql`SELECT p.request_id,p.quantity,p.note,p.status,p.revision,f.display_name,f.public_id AS member FROM resource_pledges p JOIN resource_requests r ON r.id=p.request_id JOIN profiles f ON f.user_id=p.user_id WHERE r.org_id=${o.id} ORDER BY p.created_at DESC`,
      ),
    });
  });
  app.post("/resource-requests", async (request, reply) => {
    const user = requireViewer(request),
      b = z
        .object({
          organisation: z.string().max(100),
          kind: z.enum(["resources", "skills"]),
          title: z.string().trim().min(5).max(120),
          description: z.string().trim().min(20).max(2000),
          quantity: z.number().int().min(1).max(10000),
          unit: z.string().trim().min(2).max(40),
        })
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const o = await lockOrganisation(tx, b.organisation, user.id);
      const [c] = await query<{ city_slug: string }>(
        tx,
        sql`SELECT city_slug FROM organisations WHERE id=${o.id}`,
      );
      await tx.execute(
        sql`INSERT INTO resource_requests(org_id,city_slug,kind,title,description,quantity,unit) VALUES(${o.id},${c.city_slug},${b.kind},${b.title},${b.description},${b.quantity},${b.unit})`,
      );
    });
    return reply.data({ saved: true }, 201);
  });
  app.post("/resource-requests/:id/pledge", async (request, reply) => {
    const user = requireViewer(request),
      id = idOf(request.params),
      b = z.object(pledgeFields).parse(request.body);
    await app.db.transaction(async (tx) => {
      const r = await lockRequest(tx, id);
      if (r.status !== "open") throw conflict("This request is closed.");
      const [current] = await query<{ status: string }>(
        tx,
        sql`SELECT status FROM resource_pledges WHERE request_id=${id} AND user_id=${user.id}`,
      );
      if (current && current.status !== "withdrawn")
        throw conflict("You already pledged to this request. Update your existing pledge instead.");
      const [total] = await query<{ n: number }>(
        tx,
        sql`SELECT COALESCE(SUM(quantity),0)::int AS n FROM resource_pledges WHERE request_id=${id} AND status<>'withdrawn'`,
      );
      if (Number(total.n) + b.quantity > r.quantity)
        throw conflict("Your pledge exceeds the amount still needed.");
      await tx.execute(
        sql`INSERT INTO resource_pledges(request_id,user_id,quantity,note) VALUES(${id},${user.id},${b.quantity},${b.note}) ON CONFLICT(request_id,user_id) DO UPDATE SET quantity=excluded.quantity,note=excluded.note,status='pledged',revision=resource_pledges.revision+1`,
      );
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) SELECT user_id,'A neighbour pledged to your resource request.','/workspace' FROM organisation_members WHERE org_id=${r.org_id} AND role IN ('owner','admin')`,
      );
    });
    return reply.data({ saved: true }, 201);
  });
  app.patch("/resource-requests/:id/pledge", async (request, reply) => {
    const user = requireViewer(request),
      id = idOf(request.params),
      b = z
        .object({
          action: z.enum(["amend", "withdraw"]),
          expectedRevision: z.number().int().positive(),
          quantity: pledgeFields.quantity.optional(),
          note: pledgeFields.note.optional(),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const r = await lockRequest(tx, id),
        [p] = await query<{ status: string; revision: number }>(
          tx,
          sql`SELECT status,revision FROM resource_pledges WHERE request_id=${id} AND user_id=${user.id}`,
        );
      if (!p) throw notFound("Pledge not found.");
      if (p.revision !== b.expectedRevision)
        throw conflict("This pledge changed. Reload it first.");
      if (p.status !== "pledged") throw conflict("Only a pending pledge can be changed.");
      if (b.action === "amend") {
        if (r.status !== "open")
          throw conflict("This request is closed. You may still withdraw an undelivered pledge.");
        if (!b.quantity || !b.note) throw badRequest("Enter the quantity and a note.");
        const [total] = await query<{ n: number }>(
          tx,
          sql`SELECT COALESCE(SUM(quantity),0)::int AS n FROM resource_pledges WHERE request_id=${id} AND user_id<>${user.id} AND status<>'withdrawn'`,
        );
        if (Number(total.n) + b.quantity > r.quantity)
          throw conflict("Your pledge exceeds the amount still needed.");
        await tx.execute(
          sql`UPDATE resource_pledges SET quantity=${b.quantity},note=${b.note},revision=revision+1 WHERE request_id=${id} AND user_id=${user.id}`,
        );
      } else
        await tx.execute(
          sql`UPDATE resource_pledges SET status='withdrawn',revision=revision+1 WHERE request_id=${id} AND user_id=${user.id}`,
        );
    });
    return reply.data({ saved: true });
  });
  app.post("/resource-requests/:id/manage", async (request, reply) => {
    const user = requireViewer(request),
      id = idOf(request.params),
      b = z
        .object({
          action: z.enum(["close", "reopen", "deliver"]),
          expectedRevision: z.number().int().positive(),
          member: z.string().uuid().optional(),
          note: z.string().trim().min(10).max(1000),
        })
        .strict()
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      await lockRequestOrganisation(tx, id, user.id);
      const r = await lockRequest(tx, id);
      if (b.action === "deliver") {
        const [p] = await query<{ user_id: string; status: string; revision: number }>(
          tx,
          sql`SELECT p.* FROM resource_pledges p JOIN profiles f ON f.user_id=p.user_id WHERE request_id=${id} AND f.public_id=${b.member ?? "00000000-0000-0000-0000-000000000000"}`,
        );
        if (!p) throw notFound("Pledge not found.");
        if (p.revision !== b.expectedRevision || p.status !== "pledged")
          throw conflict("Reload the pending pledge before confirming delivery.");
        await tx.execute(
          sql`UPDATE resource_pledges SET status='delivered',revision=revision+1 WHERE request_id=${id} AND user_id=${p.user_id}`,
        );
        await tx.execute(
          sql`INSERT INTO notifications(user_id,title,href) VALUES(${p.user_id},'The organiser confirmed your pledge was delivered.','/support')`,
        );
      } else {
        if (r.revision !== b.expectedRevision)
          throw conflict("This request changed. Reload it first.");
        await tx.execute(
          sql`UPDATE resource_requests SET status=${b.action === "close" ? "closed" : "open"},revision=revision+1 WHERE id=${id}`,
        );
      }
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},${`resource.${b.action}`},${String(id)},${b.note})`,
      );
    });
    return reply.data({ saved: true });
  });
}
