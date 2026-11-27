import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { resolveLocation } from "../services/locations.ts";
import { sql } from "drizzle-orm";
import { query } from "../domain.ts";
import { selectedCity, everywhere } from "./access.ts";

export async function locationRoutes(app: FastifyInstance) {
  app.get("/hotspots", async (request, reply) => {
    const city = await selectedCity(app, request);
    const hotspots = await query(
      app.db,
      sql`
      SELECT floor(lat*200)::int AS y, floor(lng*200)::int AS x,
             avg(lat)::float AS lat, avg(lng)::float AS lng,
             count(*)::int AS reports, min(neighbourhood) AS neighbourhood
      FROM issues WHERE publication_status='published' AND NOT demo AND status NOT IN ('verified_resolved','duplicate','rejected')
      AND ${everywhere(request) ? sql`true` : sql`city_slug=${city.slug}`}
      GROUP BY floor(lat*200),floor(lng*200) HAVING count(*)>=2
      ORDER BY reports DESC,y,x LIMIT 6`,
    );
    return reply.data({ hotspots });
  });
  app.post("/locations/resolve", async (request, reply) => {
    const { lat, lng } = z
      .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
      .parse(request.body);
    return reply.data(await resolveLocation(app.db, lat, lng));
  });
}
