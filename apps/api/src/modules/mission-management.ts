import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { query } from "../domain.ts";
import { badRequest, conflict, notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { requireLiveRecord } from "../services/civic-eligibility.ts";
import { ownedMedia } from "../services/media-records.ts";
import { requireDemoParticipation } from "../services/demo-data.ts";

export async function missionManagementRoutes(app: FastifyInstance) {
  app.post("/missions/:slug/withdraw", async (request, reply) => {
    const user = requireViewer(request),
      slug = (request.params as { slug: string }).slug;
    await app.db.transaction(async (tx) => {
      const [mission] = await query<{ id: number; demo: boolean; status: string; starts_at: Date }>(
        tx,
        sql`SELECT id,demo,status,starts_at FROM missions WHERE slug=${slug} FOR UPDATE`,
      );
      if (!mission) throw notFound("Mission not found.");
      await requireDemoParticipation(tx, { ...mission, slug });
      if (mission.status !== "open" || new Date(mission.starts_at).getTime() <= Date.now())
        throw conflict("Registration changes are closed for this mission.");
      await tx.execute(
        sql`DELETE FROM mission_signups WHERE mission_id=${mission.id} AND user_id=${user.id}`,
      );
    });
    return reply.data({ saved: true });
  });
  app.post("/missions/:slug/manage", async (request, reply) => {
    const user = requireViewer(request),
      slug = (request.params as { slug: string }).slug;
    const b = z
      .object({
        action: z.enum(["edit", "cancel", "complete"]),
        expectedRevision: z.number().int().positive(),
        note: z.string().trim().min(10).max(2000),
        title: z.string().trim().min(8).max(120).optional(),
        summary: z.string().trim().min(20).max(2000).optional(),
        startsAt: z.string().datetime({ offset: true }).optional(),
        goal: z.number().int().min(1).max(1000).optional(),
        photo: z.string().max(240).optional(),
      })
      .strict()
      .parse(request.body);
    await app.db.transaction(async (tx) => {
      const [parent] = await query<{ slug: string }>(
        tx,
        sql`SELECT o.slug FROM organisations o JOIN missions m ON m.org_id=o.id WHERE m.slug=${slug}`,
      );
      if (!parent) throw notFound("Mission not found.");
      await lockOrganisation(tx, parent.slug, user.id);
      const [m] = await query<{
        id: number;
        demo: boolean;
        status: string;
        revision: number;
        issue_id: number | null;
        starts_at: Date;
        title: string;
        summary: string;
        volunteer_goal: number;
        base_volunteers: number;
      }>(tx, sql`SELECT * FROM missions WHERE slug=${slug} FOR UPDATE`);
      requireLiveRecord(m);
      if (m.revision !== b.expectedRevision)
        throw conflict("The mission changed. Reload before saving.");
      if (m.status !== "open") throw conflict("Only an open mission can be changed.");
      if (b.action === "edit") {
        if (!b.startsAt || new Date(b.startsAt).getTime() <= Date.now())
          throw badRequest("Choose a future date and time.");
        const [count] = await query<{ n: number }>(
          tx,
          sql`SELECT count(*)::int AS n FROM mission_signups WHERE mission_id=${m.id}`,
        );
        if ((b.goal ?? m.volunteer_goal) < Number(count.n) + m.base_volunteers)
          throw conflict("Capacity cannot be less than the registered volunteers.");
        await tx.execute(
          sql`UPDATE missions SET title=${b.title ?? m.title},summary=${b.summary ?? m.summary},starts_at=${b.startsAt},volunteer_goal=${b.goal ?? m.volunteer_goal},revision=revision+1 WHERE id=${m.id}`,
        );
      } else {
        if (b.action === "complete" && m.issue_id)
          throw conflict(
            "Submit completion evidence on the related report so the community can verify it.",
          );
        if (b.action === "complete" && new Date(m.starts_at).getTime() > Date.now())
          throw conflict("A mission cannot be completed before it starts.");
        if (b.action === "complete" && !b.photo) throw badRequest("Upload a completion photo.");
        const photo =
          b.action === "complete" ? await ownedMedia({ db: tx }, user.id, b.photo!) : null;
        if (photo) await tx.execute(sql`UPDATE media SET retained=true WHERE key=${photo}`);
        await tx.execute(
          sql`UPDATE missions SET status=${b.action === "cancel" ? "cancelled" : "completed"},outcome_note=${b.note},completion_photo=${photo},revision=revision+1 WHERE id=${m.id}`,
        );
      }
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},${`mission.${b.action}`},${slug},${b.note})`,
      );
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) SELECT user_id,${b.action === "cancel" ? "A mission you joined was cancelled." : b.action === "edit" ? "A mission you joined has updated details." : "Your mission has a completion update."},${`/missions/${slug}`} FROM mission_signups WHERE mission_id=${m.id} AND user_id<>${user.id}`,
      );
    });
    return reply.data({ saved: true });
  });
}
