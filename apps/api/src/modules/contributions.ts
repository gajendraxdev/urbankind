import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { query, slugify } from "../domain.ts";
import { AppError, badRequest, conflict, notFound } from "../errors.ts";
import { demoVisible } from "../services/demo-data.ts";
import { requireOrg, requireViewer, everywhere } from "./access.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function contributionsWorkflows(app: FastifyInstance) {
  app.get("/workspace/:slug/resources", async (request, reply) => {
    const org = await requireOrg(app, request, (request.params as { slug: string }).slug);
    return reply.data({
      requests: await query(
        app.db,
        sql`SELECT id,title,quantity,unit FROM resource_requests WHERE org_id=${org.id} ORDER BY created_at DESC`,
      ),
      pledges: await query(
        app.db,
        sql`SELECT p.request_id,p.quantity,p.note,f.display_name FROM resource_pledges p JOIN resource_requests r ON r.id=p.request_id JOIN profiles f ON f.user_id=p.user_id WHERE r.org_id=${org.id} ORDER BY p.created_at DESC`,
      ),
    });
  });
  app.get("/resource-requests", async (request, reply) => {
    const { selectedCity } = await import("./access.ts");
    const city = await selectedCity(app, request);
    return reply.data({
      requests: await query(
        app.db,
        sql`SELECT r.*,o.slug AS org_slug,o.name AS org_name,o.demo,COALESCE((SELECT SUM(p.quantity) FROM resource_pledges p WHERE p.request_id=r.id),0)::int AS pledged FROM resource_requests r JOIN organisations o ON o.id=r.org_id WHERE ${everywhere(request) ? sql`true` : sql`r.city_slug=${city.slug}`} AND ${demoVisible("o")} ORDER BY r.created_at DESC LIMIT 60`,
      ),
    });
  });
  app.post("/resource-requests", async (request, reply) => {
    requireViewer(request);
    const b = z
        .object({
          organisation: slug,
          kind: z.enum(["resources", "skills"]),
          title: z.string().min(5).max(120),
          description: z.string().min(20).max(2000),
          quantity: z.number().int().min(1).max(10000),
          unit: z.string().min(2).max(40),
        })
        .parse(request.body),
      org = await requireOrg(app, request, b.organisation);
    await app.db.execute(
      sql`INSERT INTO resource_requests(org_id,city_slug,kind,title,description,quantity,unit) VALUES(${org.id},${org.city_slug},${b.kind},${b.title},${b.description},${b.quantity},${b.unit})`,
    );
    return reply.data({ saved: true }, 201);
  });
  app.post("/resource-requests/:id/pledge", async (request, reply) => {
    const user = requireViewer(request),
      id = z.coerce
        .number()
        .int()
        .positive()
        .parse((request.params as { id: string }).id),
      b = z
        .object({
          quantity: z.number().int().min(1).max(10000),
          note: z.string().min(10).max(1000),
        })
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const [r] = await query<{ quantity: number; org_id: number; demo: boolean }>(
        tx,
        sql`SELECT r.quantity,r.org_id,o.demo FROM resource_requests r JOIN organisations o ON o.id=r.org_id WHERE r.id=${id} FOR UPDATE OF r`,
      );
      if (!r) throw notFound("This request is unavailable.");
      if (r.demo) throw conflict("Demo requests do not accept real pledges.");
      const [total] = await query<{ n: number }>(
        tx,
        sql`SELECT COALESCE(SUM(quantity),0)::int AS n FROM resource_pledges WHERE request_id=${id}`,
      );
      if (Number(total.n) + b.quantity > r.quantity)
        throw conflict("Your pledge exceeds the amount still needed.");
      const rows = await query(
        tx,
        sql`INSERT INTO resource_pledges(request_id,user_id,quantity,note) VALUES(${id},${user.id},${b.quantity},${b.note}) ON CONFLICT DO NOTHING RETURNING user_id`,
      );
      if (!rows.length) throw conflict("You already pledged to this request.");
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) SELECT user_id,'A neighbour pledged to your resource request.','/workspace' FROM organisation_members WHERE org_id=${r.org_id} AND role IN ('owner','admin')`,
      );
    });
    return reply.data({ saved: true }, 201);
  });
  app.post("/campaigns", async (request, reply) => {
    requireViewer(request);
    const b = z
      .object({
        organisation: slug,
        mission: slug,
        title: z.string().min(8).max(120),
        summary: z.string().min(20).max(1000),
        items: z
          .array(
            z.object({
              label: z.string().min(2).max(100),
              estimate: z.number().int().min(1).max(1000000),
            }),
          )
          .min(1)
          .max(20),
      })
      .parse(request.body);
    const org = await requireOrg(app, request, b.organisation);
    if (!org.verified)
      throw new AppError(
        403,
        "verification_required",
        "Your organisation must be verified before publishing a fundraising campaign.",
      );
    const [mission] = await query<{ id: number }>(
      app.db,
      sql`SELECT id FROM missions WHERE slug=${b.mission} AND org_id=${org.id}`,
    );
    if (!mission) throw badRequest("Choose a mission managed by your organisation.");
    const campaignSlug = `${slugify(b.title)}-${randomBytes(3).toString("hex")}`;
    await app.db.transaction(async (tx) => {
      const [c] = await query<{ id: number }>(
        tx,
        sql`INSERT INTO campaigns(slug,mission_id,org_id,title,summary,target_inr,simulated) VALUES(${campaignSlug},${mission.id},${org.id},${b.title},${b.summary},${b.items.reduce((s, i) => s + i.estimate, 0)},true) RETURNING id`,
      );
      for (const [i, item] of b.items.entries())
        await tx.execute(
          sql`INSERT INTO campaign_items(campaign_id,label,estimate_inr,sort_order) VALUES(${c.id},${item.label},${item.estimate},${i})`,
        );
    });
    return reply.data({ slug: campaignSlug }, 201);
  });
}
