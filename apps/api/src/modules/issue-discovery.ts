import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { clean, knownCategory, listIssues, query } from "../domain.ts";
import { badRequest } from "../errors.ts";
import { demoVisible } from "../services/demo-data.ts";
import { everywhere, selectedCity } from "./access.ts";

const pageSize = 60;
export async function issueDiscoveryRoutes(app: FastifyInstance) {
  app.get("/issues", async (request, reply) => {
    const input = z
      .object({
        category: z.string().max(40).optional(),
        state: z.enum(["open", "resolved", "all"]).optional(),
        q: z.string().trim().max(200).optional(),
        before: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .max(100)
          .optional(),
      })
      .parse(request.query);
    const city = everywhere(request) ? null : await selectedCity(app, request);
    const filters = [sql`i.publication_status='published'`, demoVisible("i")];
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
    const cursor = input.before
      ? sql`AND (i.created_at,i.id)<(SELECT created_at,id FROM issues WHERE slug=${input.before} AND publication_status='published')`
      : sql``;
    const rows = await listIssues(
      app.db,
      sql`WHERE ${where} ${cursor} ORDER BY i.created_at DESC,i.id DESC LIMIT ${pageSize + 1}`,
    );
    const issues = rows.slice(0, pageSize);
    return reply.data({
      issues,
      total: Number(count.total),
      nextCursor: rows.length > pageSize ? issues.at(-1)!.slug : null,
    });
  });
}
