import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { query } from "../domain.ts";
import { selectedCity } from "./access.ts";
export async function insightRoutes(app: FastifyInstance) {
  app.get("/insights", async (request, reply) => {
    const city = await selectedCity(app, request);
    const category = await query(
      app.db,
      sql`SELECT category AS label,COUNT(*)::int AS count FROM issues WHERE publication_status='published' AND city_slug=${city.slug} AND NOT demo GROUP BY category ORDER BY count DESC`,
    );
    const status = await query(
      app.db,
      sql`SELECT status AS label,COUNT(*)::int AS count FROM issues WHERE publication_status='published' AND city_slug=${city.slug} AND NOT demo GROUP BY status ORDER BY count DESC`,
    );
    const neighbourhood = await query(
      app.db,
      sql`SELECT neighbourhood AS label,COUNT(*)::int AS count FROM issues WHERE publication_status='published' AND city_slug=${city.slug} AND NOT demo GROUP BY neighbourhood ORDER BY count DESC LIMIT 20`,
    );
    const trend = await query(
      app.db,
      sql`SELECT to_char(date_trunc('month',created_at AT TIME ZONE ${city.timezone}),'YYYY-MM') AS label,COUNT(*)::int AS count FROM issues WHERE publication_status='published' AND city_slug=${city.slug} AND NOT demo GROUP BY label ORDER BY label DESC LIMIT 12`,
    );
    return reply.data({ city: city.name, category, status, neighbourhood, trend });
  });
}
