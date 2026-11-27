import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { query, listMissions, orgFromRow } from "../domain.ts";
import { everywhere, selectedCity } from "./access.ts";
import { demoVisible } from "../services/demo-data.ts";
import { discoveryPage } from "../services/pagination.ts";
import { z } from "zod";

export async function publicDiscoveryRoutes(app: FastifyInstance) {
  app.get("/organisations", async (request, reply) => {
    const b = discoveryPage.parse(request.query),
      city = everywhere(request) ? null : await selectedCity(app, request);
    const filter = sql`${city ? sql`city_slug=${city.slug}` : sql`true`} AND ${demoVisible()}`;
    const [n] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM organisations WHERE ${filter}`,
    );
    const rows = await query(
      app.db,
      sql`SELECT * FROM organisations WHERE ${filter} ${b.before ? sql`AND id<${b.before}` : sql``} ORDER BY id DESC LIMIT ${b.limit + 1}`,
    );
    return reply.data({
      organisations: rows.slice(0, b.limit).map(orgFromRow),
      total: Number(n.n),
      nextCursor: rows.length > b.limit ? Number(rows[b.limit - 1].id) : null,
    });
  });
  app.get("/missions", async (request, reply) => {
    const b = discoveryPage
        .extend({ view: z.enum(["all", "upcoming", "archive"]).default("all") })
        .parse(request.query),
      city = everywhere(request) ? null : await selectedCity(app, request);
    const upcoming = sql`COALESCE(m.status='open' AND m.starts_at>now(),false)`;
    const filter = sql`${city ? sql`m.city_slug=${city.slug}` : sql`true`} AND ${demoVisible("m")} AND ${b.view === "upcoming" ? upcoming : b.view === "archive" ? sql`NOT (${upcoming})` : sql`true`}`;
    const [n] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM missions m WHERE ${filter}`,
    );
    const rows = await query<{ id: number }>(
      app.db,
      sql`SELECT m.id FROM missions m WHERE ${filter} ${b.before ? sql`AND m.id<${b.before}` : sql``} ORDER BY m.id DESC LIMIT ${b.limit + 1}`,
    );
    const ids = rows.slice(0, b.limit).map((r) => Number(r.id));
    const missions = ids.length
      ? await listMissions(
          app.db,
          sql`WHERE m.id IN (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`,`,
          )}) ORDER BY m.id DESC`,
        )
      : [];
    return reply.data({
      missions,
      total: Number(n.n),
      nextCursor: rows.length > b.limit ? ids.at(-1) : null,
    });
  });
  app.get("/feed", async (request, reply) => {
    const b = discoveryPage.parse(request.query),
      city = everywhere(request) ? null : await selectedCity(app, request);
    const filter = sql`${city ? sql`p.city_slug=${city.slug}` : sql`true`} AND ${demoVisible("o")}`;
    const [n] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM posts p JOIN organisations o ON o.id=p.org_id WHERE ${filter}`,
    );
    const rows = await query(
      app.db,
      sql`SELECT p.id,p.body,p.photo_url,p.created_at,o.slug AS org_slug,o.name AS org_name,o.verified,o.demo FROM posts p JOIN organisations o ON o.id=p.org_id WHERE ${filter} ${b.before ? sql`AND p.id<${b.before}` : sql``} ORDER BY p.id DESC LIMIT ${b.limit + 1}`,
    );
    return reply.data({
      posts: rows.slice(0, b.limit),
      total: Number(n.n),
      nextCursor: rows.length > b.limit ? Number(rows[b.limit - 1].id) : null,
    });
  });
  app.get("/campaigns", async (request, reply) => {
    const b = discoveryPage.parse(request.query),
      city = everywhere(request) ? null : await selectedCity(app, request);
    const filter = sql`${city ? sql`m.city_slug=${city.slug}` : sql`true`} AND ${demoVisible("o")}`;
    const [n] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM campaigns c JOIN missions m ON m.id=c.mission_id JOIN organisations o ON o.id=c.org_id WHERE ${filter}`,
    );
    const rows = await query(
      app.db,
      sql`SELECT c.id,c.slug,c.title,c.summary,c.target_inr AS target,COALESCE((SELECT SUM(amount_inr) FROM contributions WHERE campaign_id=c.id),0)::int AS raised,json_build_object('slug',o.slug,'name',o.name) AS org FROM campaigns c JOIN missions m ON m.id=c.mission_id JOIN organisations o ON o.id=c.org_id WHERE ${filter} ${b.before ? sql`AND c.id<${b.before}` : sql``} ORDER BY c.id DESC LIMIT ${b.limit + 1}`,
    );
    return reply.data({
      campaigns: rows.slice(0, b.limit),
      total: Number(n.n),
      nextCursor: rows.length > b.limit ? Number(rows[b.limit - 1].id) : null,
    });
  });
}
