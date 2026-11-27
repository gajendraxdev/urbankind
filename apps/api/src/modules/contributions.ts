import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { query, slugify } from "../domain.ts";
import { AppError, badRequest } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { resourceManagementRoutes } from "./resource-management.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function contributionsWorkflows(app: FastifyInstance) {
  await resourceManagementRoutes(app);
  app.post("/campaigns", async (request, reply) => {
    const user = requireViewer(request);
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
    const campaignSlug = `${slugify(b.title)}-${randomBytes(3).toString("hex")}`;
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, b.organisation, user.id);
      if (!org.verified)
        throw new AppError(
          403,
          "verification_required",
          "Your organisation must be verified before publishing a fundraising campaign.",
        );
      const [mission] = await query<{ id: number }>(
        tx,
        sql`SELECT id FROM missions WHERE slug=${b.mission} AND org_id=${org.id}`,
      );
      if (!mission) throw badRequest("Choose a mission managed by your organisation.");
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
