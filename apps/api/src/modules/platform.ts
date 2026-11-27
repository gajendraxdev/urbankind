import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.ts";
import { listIssues, query } from "../domain.ts";
import { aiReady, emailReady, integrationSettings } from "../services/integration-settings.ts";
import { storageProvider } from "../services/storage.ts";
import { requireAdmin, requireViewer } from "./access.ts";
import { adminReviewRoutes } from "./admin-reviews.ts";
import { activityRoutes } from "./activity.ts";
export async function platformRoutes(app: FastifyInstance) {
  await adminReviewRoutes(app);
  await activityRoutes(app);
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
