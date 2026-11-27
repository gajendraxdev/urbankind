import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { query, slugify } from "../domain.ts";
import { badRequest, conflict } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { resolveLocation } from "../services/locations.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { requireLiveRecord } from "../services/civic-eligibility.ts";
import { missionManagementRoutes } from "./mission-management.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function missionsWorkflows(app: FastifyInstance) {
  await missionManagementRoutes(app);
  app.post("/missions", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({
        organisation: slug,
        issue: slug.optional(),
        title: z.string().trim().min(8).max(120),
        summary: z.string().trim().min(20).max(2000),
        startsAt: z.string().datetime({ offset: true }),
        goal: z.number().int().min(1).max(1000),
        neighbourhood: z.string().min(2).max(80),
        address: z.string().min(4).max(200),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        safety: z.string().min(10).max(1000),
        bring: z.string().max(500).default(""),
        photo: z.string().default(""),
      })
      .parse(request.body);
    if (new Date(b.startsAt).getTime() <= Date.now())
      throw badRequest("Choose a future mission date.");
    const { city } = await resolveLocation(app.db, b.lat, b.lng);
    const missionSlug = `${slugify(b.title)}-${randomBytes(3).toString("hex")}`;
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, b.organisation, user.id);
      const photo = await ownedMedia({ db: tx }, user.id, b.photo);
      let issueId: number | null = null;
      if (b.issue) {
        const [issue] = await query<{
          id: number;
          org_id: number;
          status: string;
          publication_status: string;
          demo: boolean;
        }>(tx, sql`SELECT * FROM issues WHERE slug=${b.issue} FOR UPDATE`);
        if (!issue || Number(issue.org_id) !== Number(org.id))
          throw badRequest("Adopt this issue before creating its mission.");
        requireLiveRecord(issue);
        if (issue.publication_status !== "published")
          throw conflict("This report is not published.");
        if (!["action_planned", "in_progress", "reopened"].includes(issue.status))
          throw conflict("This issue is not open for a new mission.");
        issueId = issue.id;
      }
      await tx.execute(
        sql`INSERT INTO missions(slug,issue_id,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug) VALUES(${missionSlug},${issueId},${org.id},${b.title},${b.summary},${b.neighbourhood},${b.address},${b.lat},${b.lng},${new Date(b.startsAt).toISOString()},${b.goal},${photo ?? ""},${b.safety},${b.bring},${city.slug})`,
      );
      if (issueId) {
        await tx.execute(sql`UPDATE issues SET status='in_progress' WHERE id=${issueId}`);
        await tx.execute(
          sql`INSERT INTO issue_events(issue_id,label,detail,happened_at) VALUES(${issueId},'Work underway',${b.title},now())`,
        );
      }
    });
    return reply.data({ slug: missionSlug }, 201);
  });
}
