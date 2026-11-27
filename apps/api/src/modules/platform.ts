import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.ts";
import { listIssues, listMissions, orgFromRow, query } from "../domain.ts";
import { aiReady, emailReady, integrationSettings } from "../services/integration-settings.ts";
import { storageProvider } from "../services/storage.ts";
import { demoVisible } from "../services/demo-data.ts";
import { requireAdmin, requireViewer, selectedCity, everywhere } from "./access.ts";
import { adminReviewRoutes } from "./admin-reviews.ts";
export async function platformRoutes(app: FastifyInstance) {
  await adminReviewRoutes(app);
  app.get("/cities", async (_req, reply) =>
    reply.data({ cities: await query(app.db, sql`SELECT * FROM cities ORDER BY name`) }),
  );
  app.get("/integrations", async (_req, reply) =>
    reply.data({
      google: !!(config.googleClientId && config.googleSecret),
      maps: !!config.googleMapsKey,
      mapsKey: config.googleMapsKey,
      ai: aiReady((await integrationSettings(app.db)).settings),
      email: emailReady((await integrationSettings(app.db)).settings),
      development: config.devAuth,
      storage: storageProvider(),
      payments: "simulation",
    }),
  );
  app.get("/activity", async (request, reply) => {
    const user = requireViewer(request);
    const reports = await listIssues(
      app.db,
      sql`WHERE i.reporter_id=${user.id} ORDER BY i.created_at DESC LIMIT 100`,
      true,
    );
    const missions = await listMissions(
      app.db,
      sql`WHERE EXISTS(SELECT 1 FROM mission_signups s WHERE s.mission_id=m.id AND s.user_id=${user.id}) ORDER BY m.starts_at`,
    );
    const contributions = await query(
      app.db,
      sql`SELECT c.amount_inr AS amount,c.created_at,c.simulated,p.slug,p.title FROM contributions c JOIN campaigns p ON p.id=c.campaign_id WHERE c.user_id=${user.id} ORDER BY c.created_at DESC`,
    );
    const organisations = (
      await query(
        app.db,
        sql`SELECT o.* FROM organisations o JOIN organisation_members m ON o.id=m.org_id WHERE m.user_id=${user.id}`,
      )
    ).map(orgFromRow);
    return reply.data({ reports, missions, contributions, organisations });
  });
  app.get("/feed", async (request, reply) => {
    const city = await selectedCity(app, request);
    const posts = await query(
      app.db,
      sql`SELECT p.id,p.body,p.photo_url,p.created_at,o.slug AS org_slug,o.name AS org_name,o.verified,o.demo FROM posts p JOIN organisations o ON o.id=p.org_id WHERE ${everywhere(request) ? sql`true` : sql`p.city_slug=${city.slug}`} AND ${demoVisible("o")} ORDER BY p.created_at DESC LIMIT 60`,
    );
    return reply.data({ posts });
  });
  app.get("/notifications", async (request, reply) => {
    const user = requireViewer(request);
    return reply.data({
      notifications: await query(
        app.db,
        sql`SELECT * FROM notifications WHERE user_id=${user.id} ORDER BY created_at DESC LIMIT 50`,
      ),
    });
  });
  app.post("/notifications/read", async (request, reply) => {
    const user = requireViewer(request);
    await app.db.execute(sql`UPDATE notifications SET read=true WHERE user_id=${user.id}`);
    return reply.data({ saved: true });
  });
  app.get("/admin", async (request, reply) => {
    requireAdmin(request);
    return reply.data({
      organisations: await query(
        app.db,
        sql`SELECT slug,name,city,verification_status,registration_number,website,verification_note,review_revision FROM organisations WHERE NOT demo AND kind<>'government' AND verification_status='pending' ORDER BY id ASC LIMIT 100`,
      ),
      issues: await listIssues(
        app.db,
        sql`WHERE NOT i.demo ORDER BY (i.publication_status IN ('pending','review')) DESC,i.created_at DESC LIMIT 100`,
        true,
      ),
      audit: await query(
        app.db,
        sql`SELECT action,target,detail,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 40`,
      ),
      jobs: await query(
        app.db,
        sql`SELECT id,status,attempts,error,created_at FROM image_jobs ORDER BY created_at DESC LIMIT 30`,
      ),
    });
  });
  app.post("/admin/cities", async (request, reply) => {
    requireAdmin(request);
    const b = z
      .object({
        slug: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(80),
        name: z.string().min(2).max(100),
        region: z.string().max(100),
        country: z.string().length(2),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        timezone: z.string().max(80),
      })
      .parse(request.body);
    new Intl.DateTimeFormat("en", { timeZone: b.timezone }).format();
    await app.db.execute(
      sql`INSERT INTO cities(slug,name,region,country,lat,lng,timezone) VALUES(${b.slug},${b.name},${b.region},${b.country},${b.lat},${b.lng},${b.timezone}) ON CONFLICT(slug) DO NOTHING`,
    );
    return reply.data({ saved: true }, 201);
  });
}
