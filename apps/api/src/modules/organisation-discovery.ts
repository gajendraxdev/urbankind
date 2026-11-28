import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { query, requireSlug } from "../domain.ts";
import { notFound } from "../errors.ts";
import {
  organisationIssues,
  organisationMissions,
  organisationIssuePage,
  organisationMissionPage,
} from "../services/organisation-discovery.ts";

export async function organisationDiscoveryRoutes(app: FastifyInstance) {
  async function orgId(params: unknown) {
    const slug = requireSlug((params as { slug: string }).slug, "Unknown organisation.");
    const [org] = await query<{ id: number }>(
      app.db,
      sql`SELECT id FROM organisations WHERE slug=${slug}`,
    );
    if (!org) throw notFound("This organisation could not be found.");
    return Number(org.id);
  }
  app.get("/organisations/:slug/issues", async (request, reply) => {
    const input = organisationIssuePage.parse(request.query);
    return reply.data(await organisationIssues(app.db, await orgId(request.params), input));
  });
  app.get("/organisations/:slug/missions", async (request, reply) => {
    const input = organisationMissionPage.parse(request.query);
    return reply.data(await organisationMissions(app.db, await orgId(request.params), input));
  });
}
