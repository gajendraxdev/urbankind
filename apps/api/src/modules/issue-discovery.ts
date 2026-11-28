import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { listIssueRows, issueFromRow, query } from "../domain.ts";
import { activeIssueOrder, issueCursor, issueCursorWhere } from "../services/issue-pagination.ts";
import { everywhere, selectedCity } from "./access.ts";
import { issueDiscoveryInput, issueDiscoveryWhere } from "../services/issue-discovery-filter.ts";
import { issueMapInput, issueMapPage } from "../services/issue-map.ts";
import { discoveryLimit } from "../services/pagination.ts";

export async function issueDiscoveryRoutes(app: FastifyInstance) {
  app.get("/issues", async (request, reply) => {
    const input = issueDiscoveryInput
      .extend({ before: z.string().max(350).optional(), limit: discoveryLimit })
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
      sql`WHERE ${where} ${cursor} ORDER BY (${activeIssueOrder}) DESC,i.created_at DESC,i.id DESC LIMIT ${input.limit + 1}`,
    );
    const issues = rows.slice(0, input.limit);
    return reply.data({
      issues: issues.map(issueFromRow),
      total: Number(count.total),
      limit: input.limit,
      nextCursor: rows.length > input.limit ? issueCursor(issues.at(-1)!) : null,
    });
  });
  app.get("/issues/map", async (request, reply) => {
    const input = issueMapInput.parse(request.query);
    const city = everywhere(request) ? null : await selectedCity(app, request);
    return reply.data(await issueMapPage(app.db, input, city?.slug ?? null));
  });
}
