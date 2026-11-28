import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { listIssueRows, issueFromRow, query } from "../domain.ts";
import { activeIssueOrder, issueCursor, issueCursorWhere } from "../services/issue-pagination.ts";
import { everywhere, selectedCity } from "./access.ts";
import { issueDiscoveryInput, issueDiscoveryWhere } from "../services/issue-discovery-filter.ts";

const pageSize = 60;
export async function issueDiscoveryRoutes(app: FastifyInstance) {
  app.get("/issues", async (request, reply) => {
    const input = issueDiscoveryInput
      .extend({ before: z.string().max(350).optional() })
      .parse(request.query);
    const city = everywhere(request) ? null : await selectedCity(app, request);
    const where = issueDiscoveryWhere(input, city?.slug ?? null);
    const [count] = await query<{ total: number }>(
      app.db,
      sql`SELECT count(*)::int AS total FROM issues i WHERE ${where}`,
    );
    const cursor = issueCursorWhere(input.before);
    const rows = await listIssueRows(
      app.db,
      sql`WHERE ${where} ${cursor} ORDER BY (${activeIssueOrder}) DESC,i.created_at DESC,i.id DESC LIMIT ${pageSize + 1}`,
    );
    const issues = rows.slice(0, pageSize);
    return reply.data({
      issues: issues.map(issueFromRow),
      total: Number(count.total),
      nextCursor: rows.length > pageSize ? issueCursor(issues.at(-1)!) : null,
    });
  });
  app.get("/issues/map", async (request, reply) => {
    const input = issueDiscoveryInput.parse(request.query);
    const city = everywhere(request) ? null : await selectedCity(app, request);
    const where = sql`${issueDiscoveryWhere(input, city?.slug ?? null)} AND i.lat BETWEEN -90 AND 90 AND i.lng BETWEEN -180 AND 180`;
    const [count] = await query<{ total: number }>(
      app.db,
      sql`SELECT count(*)::int AS total FROM issues i WHERE ${where}`,
    );
    const limit = 1000;
    // Round-robin statuses at the cap, so active-first list ordering cannot hide resolutions.
    // The response explicitly reports partial coverage instead of implying a complete map.
    const rows = await listIssueRows(
      app.db,
      sql`WHERE i.id IN (
        SELECT id FROM (
          SELECT i.id,row_number() OVER(PARTITION BY i.status ORDER BY i.created_at DESC,i.id DESC) AS status_rank
          FROM issues i WHERE ${where}
        ) candidates ORDER BY status_rank,id DESC LIMIT ${limit}
      ) ORDER BY (${activeIssueOrder}) DESC,i.created_at DESC,i.id DESC`,
    );
    return reply.data({
      issues: rows.map(issueFromRow),
      total: Number(count.total),
      limit,
      truncated: Number(count.total) > rows.length,
    });
  });
}
