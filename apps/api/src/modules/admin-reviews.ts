import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  positiveId,
  type OrganisationReview,
  type OrganisationReviewPage,
} from "@urbankind/shared";
import { listIssues, query } from "../domain.ts";
import { requireAdmin } from "./access.ts";

export async function adminReviewRoutes(app: FastifyInstance) {
  app.get("/admin/report-reviews", async (request, reply) => {
    requireAdmin(request);
    const input = z
      .object({
        after: positiveId.optional(),
        state: z.enum(["pending", "all"]).default("pending"),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      })
      .parse(request.query);
    const filter = sql`NOT demo AND ${input.state === "pending" ? sql`publication_status IN ('pending','review')` : sql`true`}`;
    const [count] = await query<{ total: number }>(
      app.db,
      sql`SELECT count(*)::int AS total FROM issues WHERE ${filter}`,
    );
    const rows = await query<{ id: number }>(
      app.db,
      sql`SELECT id FROM issues WHERE ${filter} ${input.after ? sql`AND id>${input.after}` : sql``} ORDER BY id ASC LIMIT ${input.limit + 1}`,
    );
    const ids = rows.slice(0, input.limit).map((row) => Number(row.id));
    const issues = ids.length
      ? await listIssues(
          app.db,
          sql`WHERE i.id IN (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`,`,
          )}) ORDER BY i.id ASC`,
          true,
        )
      : [];
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      issues,
      total: Number(count.total),
      nextCursor: rows.length > input.limit ? ids.at(-1) : null,
    });
  });
  app.get("/admin/organisation-reviews", async (request, reply) => {
    requireAdmin(request);
    const input = z
      .object({
        after: positiveId.optional(),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      })
      .parse(request.query);
    const pending = sql`NOT demo AND kind<>'government' AND verification_status='pending'`;
    const [count] = await query<{ total: number }>(
      app.db,
      sql`SELECT count(*)::int AS total FROM organisations WHERE ${pending}`,
    );
    const rows = await query<OrganisationReview>(
      app.db,
      sql`
      SELECT id,slug,name,city,verification_status,registration_number,website,verification_note,review_revision
      FROM organisations WHERE ${pending} ${input.after ? sql`AND id>${input.after}` : sql``}
      ORDER BY id ASC LIMIT ${input.limit + 1}
    `,
    );
    const organisations = rows.slice(0, input.limit).map((row) => ({ ...row, id: Number(row.id) }));
    const page: OrganisationReviewPage = {
      organisations,
      total: Number(count.total),
      nextCursor: rows.length > input.limit ? organisations.at(-1)!.id : null,
    };
    reply.header("Cache-Control", "private,no-store");
    return reply.data(page);
  });
}
