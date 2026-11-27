import { homeStatsSchema } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  classify,
  clean,
  coord,
  knownCategory,
  knownSeverity,
  listIssues,
  listMissions,
  nearbyIssues,
  orgFromRow,
  orgWithMemberLinks,
  query,
  requireSlug,
  riskFor,
  slugify,
  toIso,
  wholeRupees,
} from "./domain.ts";
import { AppError, badRequest, conflict, notFound, unauthorized } from "./errors.ts";
import { selectedCity, everywhere } from "./modules/access.ts";
import { authRoutes } from "./modules/auth.ts";
import { insightRoutes } from "./modules/insights.ts";
import { integrationRoutes } from "./modules/integrations.ts";
import { locationRoutes } from "./modules/locations.ts";
import { resolveLocation } from "./services/locations.ts";
import { mediaRoutes } from "./modules/media.ts";
import { platformRoutes } from "./modules/platform.ts";
import { profileRoutes } from "./modules/profiles.ts";
import { workflowRoutes } from "./modules/workflows.ts";
import { aiReady, integrationSettings } from "./services/integration-settings.ts";
import { putImage, removeImage } from "./services/storage.ts";
import { ownedMedia } from "./services/media-records.ts";
import { joinMission } from "./services/mission-signups.ts";
import { runtimeCommit } from "./services/runtime-release.ts";
import { config } from "./config.ts";
import { demoRoutes } from "./modules/demo.ts";
import { demoVisible } from "./services/demo-data.ts";

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);

function viewer(request: FastifyRequest) {
  if (!request.viewer) throw unauthorized();
  return request.viewer;
}

function displayName(user: { name: string; email: string }) {
  return (
    clean(user.name, 80) ||
    clean(user.email.split("@")[0]?.replace(/[._+-]+/g, " "), 80) ||
    "Neighbour"
  );
}

export async function registerRoutes(app: FastifyInstance) {
  await demoRoutes(app);
  await authRoutes(app);
  await profileRoutes(app);
  await platformRoutes(app);
  await workflowRoutes(app);
  await mediaRoutes(app);
  await insightRoutes(app);
  await locationRoutes(app);
  await integrationRoutes(app);
  app.get("/health", async (_request, reply) => {
    const stats = homeStatsSchema.parse({
      issues: 0,
      resolved: 0,
      volunteers: 0,
      organisations: 0,
    });
    return reply.data({ service: "urbankind-api", stats, commit: runtimeCommit });
  });

  app.get("/home", async (request, reply) => {
    const city = await selectedCity(app, request);
    const statsRows = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT
        (SELECT COUNT(*)::int FROM issues WHERE city_slug=${city.slug} AND NOT demo AND publication_status='published') AS issues,
        (SELECT COUNT(*)::int FROM issues WHERE city_slug=${city.slug} AND NOT demo AND publication_status='published' AND status = 'verified_resolved') AS resolved,
        (SELECT COUNT(*)::int FROM mission_signups s JOIN missions m ON m.id=s.mission_id WHERE m.city_slug=${city.slug} AND NOT m.demo) AS volunteers,
        (SELECT COUNT(*)::int FROM organisations WHERE city_slug=${city.slug} AND NOT demo AND verified) AS organisations
    `,
    );
    const row = statsRows[0] ?? {};
    const featuredList = await listIssues(
      app.db,
      sql`WHERE i.city_slug=${city.slug} AND ${demoVisible("i")} ORDER BY (i.status = 'in_progress') DESC, i.created_at DESC LIMIT 1`,
    );
    const featured = featuredList[0] ?? null;
    const issues = (
      await listIssues(
        app.db,
        sql`WHERE i.city_slug=${city.slug} AND ${demoVisible("i")} ORDER BY i.created_at DESC LIMIT 12`,
      )
    ).filter((issue) => issue.slug !== featured?.slug);
    const missions = await listMissions(
      app.db,
      sql`WHERE m.city_slug=${city.slug} AND ${demoVisible("m")} ORDER BY m.starts_at ASC LIMIT 6`,
    );
    const orgs = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT *
      FROM organisations WHERE city_slug=${city.slug} AND ${demoVisible()} ORDER BY name ASC
    `,
    );
    return reply.data({
      city: city.name,
      citySlug: city.slug,
      stats: homeStatsSchema.parse({
        issues: Number(row.issues) || 0,
        resolved: Number(row.resolved) || 0,
        volunteers: Number(row.volunteers) || 0,
        organisations: Number(row.organisations) || 0,
      }),
      featured,
      issues,
      missions,
      organisations: orgs.map(orgFromRow),
    });
  });

  app.get("/issues", async (request, reply) => {
    const city = await selectedCity(app, request);
    const querystring = z
      .object({
        city: z.string().optional(),
        category: z.string().optional(),
        state: z.enum(["open", "resolved", "all"]).optional(),
      })
      .parse(request.query);
    const category = clean(querystring.category, 40);
    const filters = [
      demoVisible("i"),
      ...(everywhere(request) ? [] : [sql`i.city_slug=${city.slug}`]),
    ];
    if (category && category !== "all") {
      if (!knownCategory(category)) throw badRequest("Unknown category.");
      filters.push(sql`i.category = ${category}`);
    }
    if (querystring.state === "open")
      filters.push(sql`i.status NOT IN ('verified_resolved', 'duplicate', 'rejected')`);
    if (querystring.state === "resolved") filters.push(sql`i.status = 'verified_resolved'`);
    const where = filters.length
      ? sql`WHERE ${sql.join(filters, sql` AND `)} ORDER BY i.created_at DESC LIMIT 60`
      : sql`ORDER BY i.created_at DESC LIMIT 60`;
    return reply.data({ issues: await listIssues(app.db, where) });
  });

  app.get("/issues/nearby", async (request, reply) => {
    const querystring = z
      .object({
        lat: z.coerce.number(),
        lng: z.coerce.number(),
        city: z.string().optional(),
        category: z.string().optional(),
      })
      .parse(request.query);
    if (
      !Number.isFinite(querystring.lat) ||
      Math.abs(querystring.lat) > 90 ||
      !Number.isFinite(querystring.lng) ||
      Math.abs(querystring.lng) > 180
    )
      throw badRequest("Choose a valid location.");
    const category =
      querystring.category && knownCategory(querystring.category)
        ? querystring.category
        : undefined;
    const issues = await nearbyIssues(app.db, {
      lat: querystring.lat,
      lng: querystring.lng,
      category,
    });
    return reply.data({ issues });
  });

  app.post("/issues/suggest", async (request, reply) => {
    const body = z.object({ text: z.string().min(8).max(600) }).parse(request.body);
    return reply.data(classify(body.text));
  });

  app.get("/issues/:slug", async (request, reply) => {
    const slug = requireSlug((request.params as { slug: string }).slug, "Unknown report.");
    const isAdmin = !!request.viewer && config.admins.includes(request.viewer.email);
    const found = await listIssues(
      app.db,
      sql`WHERE i.slug = ${slug} AND (i.publication_status='published' OR i.reporter_id=${request.viewer?.id ?? ""} OR ${isAdmin})`,
      true,
    );
    const issue = found[0];
    if (!issue) throw notFound("This report could not be found.");
    const events = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT e.label, e.detail, e.happened_at
      FROM issue_events e
      JOIN issues i ON i.id = e.issue_id
      WHERE i.slug = ${slug}
      ORDER BY e.happened_at ASC, e.id ASC
    `,
    );
    const missions = await listMissions(
      app.db,
      sql`WHERE i.slug = ${slug} ORDER BY m.starts_at ASC`,
    );
    const nearby = await nearbyIssues(app.db, {
      lat: issue.lat,
      lng: issue.lng,
      category: issue.category,
      exceptSlug: issue.slug,
    });
    let confirmed = false;
    let owns = false;
    if (request.viewer) {
      const mine = await query(
        app.db,
        sql`
        SELECT 1 FROM confirmations c
        JOIN issues i ON i.id = c.issue_id
        WHERE i.slug = ${slug} AND c.user_id = ${request.viewer.id}
        LIMIT 1
      `,
      );
      confirmed = mine.length > 0;
      const owner = await query(
        app.db,
        sql`SELECT 1 FROM issues WHERE slug=${slug} AND reporter_id=${request.viewer.id}`,
      );
      owns = owner.length > 0;
    }
    return reply.data({
      issue,
      events: events.map((row) => ({
        label: String(row.label),
        detail: row.detail ? String(row.detail) : null,
        at: toIso(row.happened_at),
      })),
      missions,
      nearby,
      viewer: { confirmed, owns },
    });
  });

  app.post("/issues", async (request, reply) => {
    const user = viewer(request);
    const analyse = aiReady((await integrationSettings(app.db)).settings);
    const fields: Record<string, string> = {};
    let photo: Buffer | null = null;
    if (request.isMultipart()) {
      for await (const part of request.parts()) {
        if (part.type === "file") {
          const bytes = await part.toBuffer();
          if (part.fieldname !== "photo")
            throw badRequest("Use the photo field for your report image.");
          photo = bytes;
        } else fields[part.fieldname] = String(part.value);
      }
    } else {
      const body = z.record(z.string(), z.union([z.string(), z.number()])).parse(request.body);
      for (const [key, value] of Object.entries(body)) fields[key] = String(value);
    }
    const title = clean(fields.title, 90);
    const summary = clean(fields.summary, 600);
    const category = clean(fields.category, 40);
    const severity = clean(fields.severity, 20);
    const neighbourhood = clean(fields.neighbourhood, 60);
    const address = clean(fields.address, 120);
    const lat = coord(fields.lat);
    const lng = coord(fields.lng);
    if (title.length < 8) throw badRequest("Give the report a title of at least a few words.");
    if (summary.length < 20) throw badRequest("Describe what you saw in a sentence or two.");
    if (!knownCategory(category)) throw badRequest("Choose a category.");
    if (!knownSeverity(severity)) throw badRequest("Choose a severity.");
    if (neighbourhood.length < 2) throw badRequest("Name the neighbourhood.");
    if (address.length < 4) throw badRequest("Add a street or landmark.");
    if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180)
      throw badRequest("Choose a valid location.");
    if (!photo && !fields.photo) throw badRequest("Add a photo of the place.");
    let existingImage: { key: string; mime: string; size: number; provider: string } | undefined;
    if (!photo && fields.photo) {
      [existingImage] = await query<{ key: string; mime: string; size: number; provider: string }>(
        app.db,
        sql`SELECT key,mime,size,provider FROM media WHERE key=${fields.photo} AND owner_id=${user.id}`,
      );
      if (!existingImage) throw badRequest("Finish uploading a photo from your account first.");
    }
    const { city } = await resolveLocation(app.db, lat, lng);
    const image = existingImage ?? (await putImage(photo!));
    const name = displayName(user);
    const key = image.key;
    let slug = `${slugify(title)}-${randomBytes(3).toString("hex")}`;
    const insertOnce = async (nextSlug: string) =>
      app.db.transaction(async (tx) => {
        if (existingImage) await ownedMedia({ db: tx }, user.id, key);
        const rows = await query<{ id: number; slug: string }>(
          tx,
          sql`
      INSERT INTO issues (
        slug, title, summary, category, severity, status, neighbourhood, address,
        lat, lng, photo_url, reporter_name, reporter_id, base_confirms, risk_note, city_slug, analysis_status, publication_status
      ) VALUES (
        ${nextSlug}, ${title}, ${summary}, ${category}, ${severity}, 'reported', ${neighbourhood}, ${address},
        ${lat}, ${lng}, ${key}, ${name}, ${user.id}, 0, ${riskFor(category)}, ${city.slug}, ${analyse ? "queued" : "not_configured"}, ${analyse ? "pending" : "review"}
      )
      RETURNING id, slug
    `,
        );
        if (!existingImage)
          await tx.execute(
            sql`INSERT INTO media(key,owner_id,mime,size,provider) VALUES(${key},${user.id},${image.mime},${image.size},${image.provider})`,
          );
        await tx.execute(sql`UPDATE media SET retained=true WHERE key=${key}`);
        if (analyse) await tx.execute(sql`INSERT INTO image_jobs(issue_id) VALUES(${rows[0].id})`);
        await tx.execute(
          sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${rows[0].id},'Submitted for review','Private submission received; publication checks are pending.',now())`,
        );
        return rows;
      });
    let inserted;
    try {
      inserted = await insertOnce(slug);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "23505") {
        slug = `${slugify(title)}-${randomBytes(3).toString("hex")}`;
        inserted = await insertOnce(slug);
      } else {
        if (!existingImage) await removeImage(key, image.provider);
        throw error;
      }
    }
    const row = inserted[0];
    if (!row) throw new AppError(500, "internal", "The report was not saved.");
    const issue = (await listIssues(app.db, sql`WHERE i.slug = ${row.slug}`, true))[0];
    const nearby = await nearbyIssues(app.db, { lat, lng, category, exceptSlug: row.slug });
    return reply.data({ issue, nearby }, 201);
  });

  app.post("/issues/confirm", async (request, reply) => {
    const user = viewer(request);
    const body = z.object({ slug: slugSchema }).parse(request.body);
    const found = await query<{
      id: number;
      base_confirms: number;
      status: string;
      reporter_id: string | null;
      publication_status: string;
    }>(
      app.db,
      sql`
      SELECT id, base_confirms, status, reporter_id, publication_status FROM issues WHERE slug = ${body.slug}
    `,
    );
    const issue = found[0];
    if (!issue) throw notFound("This report could not be found.");
    if (issue.publication_status !== "published") throw conflict("This report is not published.");
    if (issue.reporter_id === user.id)
      throw conflict(
        "Your report already records your observation. Other neighbours can confirm it.",
      );
    if (issue.status === "rejected" || issue.status === "duplicate")
      throw conflict("This report is closed to new confirmations.");
    const inserted = await query(
      app.db,
      sql`
      INSERT INTO confirmations (issue_id, user_id)
      VALUES (${issue.id}, ${user.id})
      ON CONFLICT DO NOTHING
      RETURNING issue_id
    `,
    );
    const counted = await query<{ extra: number }>(
      app.db,
      sql`SELECT COUNT(*)::int AS extra FROM confirmations WHERE issue_id = ${issue.id}`,
    );
    if (Number(counted[0]?.extra) >= 2)
      await app.db.execute(
        sql`UPDATE issues SET status='community_verified' WHERE id=${issue.id} AND status='reported'`,
      );
    return reply.data({
      added: inserted.length > 0,
      confirms: Number(issue.base_confirms) + Number(counted[0]?.extra ?? 0),
    });
  });

  app.get("/organisations", async (request, reply) => {
    const city = await selectedCity(app, request);
    const orgs = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT *
      FROM organisations WHERE ${everywhere(request) ? sql`true` : sql`city_slug=${city.slug}`} AND ${demoVisible()} ORDER BY name ASC
    `,
    );
    return reply.data({ organisations: orgs.map(orgFromRow) });
  });

  app.get("/organisations/:slug", async (request, reply) => {
    reply.header("Cache-Control", "private,no-store");
    const slug = requireSlug((request.params as { slug: string }).slug, "Unknown organisation.");
    const found = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT *
      FROM organisations WHERE slug = ${slug}
    `,
    );
    const member =
      request.viewer && found[0]
        ? (
            await query(
              app.db,
              sql`SELECT 1 FROM organisation_members WHERE org_id=${Number(found[0].id)} AND user_id=${request.viewer.id}`,
            )
          ).length > 0
        : false;
    const organisation = found[0]
      ? member
        ? orgWithMemberLinks(found[0])
        : orgFromRow(found[0])
      : null;
    if (!organisation) throw notFound("This organisation could not be found.");
    const issues = await listIssues(app.db, sql`WHERE o.slug = ${slug} ORDER BY i.created_at DESC`);
    const missions = await listMissions(
      app.db,
      sql`WHERE o.slug = ${slug} ORDER BY m.starts_at ASC`,
    );
    return reply.data({ organisation, issues, missions });
  });

  app.get("/missions", async (request, reply) => {
    const city = await selectedCity(app, request);
    return reply.data({
      missions: await listMissions(
        app.db,
        sql`WHERE ${everywhere(request) ? sql`true` : sql`m.city_slug=${city.slug}`} AND ${demoVisible("m")} ORDER BY m.starts_at ASC`,
      ),
    });
  });

  app.get("/missions/:slug", async (request, reply) => {
    const slug = requireSlug((request.params as { slug: string }).slug, "Unknown mission.");
    const missions = await listMissions(app.db, sql`WHERE m.slug = ${slug}`);
    const mission = missions[0];
    if (!mission) throw notFound("That mission is not scheduled.");
    let joined = false;
    if (request.viewer) {
      const mine = await query(
        app.db,
        sql`
        SELECT 1 FROM mission_signups s
        JOIN missions m ON m.id = s.mission_id
        WHERE m.slug = ${slug} AND s.user_id = ${request.viewer.id}
        LIMIT 1
      `,
      );
      joined = mine.length > 0;
    }
    return reply.data({ mission, viewer: { joined } });
  });

  app.post("/missions/join", async (request, reply) => {
    const user = viewer(request);
    const body = z.object({ slug: slugSchema }).parse(request.body);
    return reply.data(
      await joinMission(app.db, body.slug, { id: user.id, name: displayName(user) }),
    );
  });

  app.get("/campaigns/:slug", async (request, reply) => {
    const slug = requireSlug((request.params as { slug: string }).slug, "Unknown campaign.");
    const found = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT c.id, c.slug, c.title, c.summary, c.target_inr, c.simulated,
             m.slug AS mission_slug, m.title AS mission_title,
             o.slug AS org_slug, o.name AS org_name,o.demo
      FROM campaigns c
      JOIN missions m ON m.id = c.mission_id
      JOIN organisations o ON o.id = c.org_id
      WHERE c.slug = ${slug}
    `,
    );
    const campaign = found[0];
    if (!campaign) throw notFound("This campaign could not be found.");
    const id = Number(campaign.id);
    const items = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT label, estimate_inr FROM campaign_items WHERE campaign_id = ${id} ORDER BY sort_order ASC
    `,
    );
    const gifts = await query<Record<string, unknown>>(
      app.db,
      sql`
      SELECT display_name, amount_inr, created_at
      FROM contributions
      WHERE campaign_id = ${id} AND kind = 'money'
      ORDER BY created_at DESC
      LIMIT 20
    `,
    );
    const total = await query<{ raised: number }>(
      app.db,
      sql`
      SELECT COALESCE(SUM(amount_inr), 0)::int AS raised
      FROM contributions WHERE campaign_id = ${id} AND kind = 'money'
    `,
    );
    let contributed = false;
    if (request.viewer) {
      const mine = await query(
        app.db,
        sql`
        SELECT 1 FROM contributions WHERE campaign_id = ${id} AND user_id = ${request.viewer.id} LIMIT 1
      `,
      );
      contributed = mine.length > 0;
    }
    return reply.data({
      campaign: {
        slug: String(campaign.slug),
        title: String(campaign.title),
        summary: String(campaign.summary),
        target: Number(campaign.target_inr),
        raised: Number(total[0]?.raised ?? 0),
        simulated: campaign.simulated !== false,
        demo: campaign.demo === true,
        mission: { slug: String(campaign.mission_slug), title: String(campaign.mission_title) },
        org: { slug: String(campaign.org_slug), name: String(campaign.org_name) },
        items: items.map((row) => ({
          label: String(row.label),
          estimate: Number(row.estimate_inr),
        })),
        gifts: gifts.map((row) => ({
          name: String(row.display_name),
          amount: Number(row.amount_inr),
          at: toIso(row.created_at),
        })),
      },
      viewer: { contributed },
    });
  });

  app.post("/campaigns/contribute", async (request, reply) => {
    const user = viewer(request);
    const body = z
      .object({ slug: slugSchema, amount: z.union([z.number(), z.string()]) })
      .parse(request.body);
    const amount = wholeRupees(body.amount);
    if (amount === null || amount < 100 || amount > 50000) {
      throw badRequest("A demonstration gift is a whole number of rupees between 100 and 50,000.");
    }
    const found = await query<{ id: number; target_inr: number }>(
      app.db,
      sql`SELECT id, target_inr FROM campaigns WHERE slug = ${body.slug}`,
    );
    const campaign = found[0];
    if (!campaign) throw notFound("This campaign could not be found.");
    const existing = await query(
      app.db,
      sql`
      SELECT 1 FROM contributions WHERE campaign_id = ${campaign.id} AND user_id = ${user.id} LIMIT 1
    `,
    );
    if (existing.length) throw conflict("You already added a demonstration gift to this campaign.");
    const name = displayName(user);
    const savedGift = await query(
      app.db,
      sql`
      INSERT INTO contributions (campaign_id, user_id, display_name, amount_inr, kind, simulated)
      VALUES (${campaign.id}, ${user.id}, ${name}, ${amount}, 'money', true)
      ON CONFLICT (user_id,campaign_id) DO NOTHING
      RETURNING id
    `,
    );
    if (!savedGift.length) throw conflict("You already supported this campaign.");
    const total = await query<{ raised: number }>(
      app.db,
      sql`
      SELECT COALESCE(SUM(amount_inr), 0)::int AS raised
      FROM contributions WHERE campaign_id = ${campaign.id} AND kind = 'money'
    `,
    );
    return reply.data(
      {
        added: true,
        simulated: true,
        raised: Number(total[0]?.raised ?? 0),
        target: Number(campaign.target_inr),
      },
      201,
    );
  });
}
