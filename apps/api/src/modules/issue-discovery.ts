import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { clean, knownCategory, listIssueRows, issueFromRow, query } from "../domain.ts";
import { activeIssueOrder, issueCursor, issueCursorWhere } from "../services/issue-pagination.ts";
import { badRequest } from "../errors.ts";
import { everywhere, selectedCity } from "./access.ts";

const pageSize = 60;
export async function issueDiscoveryRoutes(app: FastifyInstance) {
  app.get("/issues", async (request, reply) => {
    const input = z
      .object({
        category: z.string().max(40).optional(),
        state: z.enum(["open", "resolved", "all"]).optional(),
        q: z.string().trim().max(200).optional(),
        before: z.string().max(350).optional(),
      })
      .parse(request.query);
    const city = everywhere(request) ? null : await selectedCity(app, request);
    const filters = [sql`i.publication_status='published'`];
    if (city) filters.push(sql`i.city_slug=${city.slug}`);
    const category = clean(input.category, 40);
    if (category && category !== "all") {
      if (!knownCategory(category)) throw badRequest("Unknown category.");
      filters.push(sql`i.category=${category}`);
    }
    if (input.state === "open")
      filters.push(sql`i.status NOT IN ('verified_resolved','duplicate','rejected')`);
    if (input.state === "resolved") filters.push(sql`i.status='verified_resolved'`);
    if (input.q) {
      // Treat the search as literal text, including SQL wildcard characters.
      const pattern = `%${input.q.replace(/[\\%_]/g, "\\$&")}%`;
      filters.push(
        sql`concat_ws(' ',i.title,i.summary,i.neighbourhood,i.address) ILIKE ${pattern}`,
      );
    }
    const where = sql.join(filters, sql` AND `);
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
}
