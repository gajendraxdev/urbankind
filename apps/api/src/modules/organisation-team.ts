import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query } from "../domain.ts";
import { conflict, notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { requireLiveRecord } from "../services/civic-eligibility.ts";

export async function organisationTeamRoutes(app: FastifyInstance) {
  app.post("/organisations/:slug/team", async (request, reply) => {
    const user = requireViewer(request),
      slug = z
        .string()
        .max(100)
        .parse((request.params as { slug: string }).slug);
    const b = z
      .object({
        action: z.enum(["remove", "leave", "transfer"]),
        member: z.string().uuid().optional(),
        expectedRevision: z.number().int().positive(),
      })
      .strict()
      .parse(request.body);
    await app.db.transaction(async (tx) => {
      // A member may leave, but cannot remove others or transfer ownership.
      const [row] = await query<{
        owner_id: string;
        id: number;
        demo: boolean;
        team_revision: number;
      }>(
        tx,
        sql`SELECT id,owner_id,demo,team_revision FROM organisations WHERE slug=${slug} FOR UPDATE`,
      );
      if (!row) throw notFound("Organisation not found.");
      requireLiveRecord(row);
      const [self] = await query(
        tx,
        sql`SELECT 1 FROM organisation_members WHERE org_id=${row.id} AND user_id=${user.id}`,
      );
      if (!self) throw notFound("You are not on this team.");
      if (row.team_revision !== b.expectedRevision)
        throw conflict("The team changed. Reload it before continuing.");
      if (b.action !== "leave") await lockOrganisation(tx, slug, user.id, true);
      const [target] =
        b.action === "leave"
          ? [{ user_id: user.id }]
          : await query<{ user_id: string }>(
              tx,
              sql`SELECT p.user_id FROM profiles p JOIN organisation_members m ON m.user_id=p.user_id WHERE m.org_id=${row.id} AND p.public_id=${b.member ?? "00000000-0000-0000-0000-000000000000"}`,
            );
      if (!target) throw notFound("Choose a current team member.");
      if (target.user_id === row.owner_id)
        throw conflict("The owner must transfer ownership before leaving.");
      if (b.action === "transfer") {
        await tx.execute(
          sql`UPDATE organisation_members SET role=CASE WHEN user_id=${target.user_id} THEN 'owner' ELSE 'admin' END WHERE org_id=${row.id} AND user_id IN (${target.user_id},${user.id})`,
        );
        await tx.execute(
          sql`UPDATE organisations SET owner_id=${target.user_id},team_revision=team_revision+1 WHERE id=${row.id}`,
        );
      } else {
        const active = await query(
          tx,
          sql`SELECT 1 FROM authority_assignments WHERE org_id=${row.id} AND assignee_id=${target.user_id} AND status<>'closed' LIMIT 1`,
        );
        if (active.length)
          throw conflict("Reassign this person's open authority work before removing them.");
        await tx.execute(
          sql`DELETE FROM organisation_members WHERE org_id=${row.id} AND user_id=${target.user_id}`,
        );
        await tx.execute(
          sql`UPDATE organisations SET team_revision=team_revision+1 WHERE id=${row.id}`,
        );
      }
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},${`organisation.team.${b.action}`},${slug},'Team access updated by an authorised account.')`,
      );
      await tx.execute(
        sql`INSERT INTO notifications(user_id,title,href) VALUES(${target.user_id},${b.action === "transfer" ? "Organisation ownership transferred to you." : "Your organisation membership ended."},'/you')`,
      );
    });
    return reply.data({ saved: true });
  });
}
