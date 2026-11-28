import { sql } from "drizzle-orm";
import { z } from "zod";
import { clean, knownCategory } from "../domain.ts";
import { badRequest } from "../errors.ts";

export const issueDiscoveryInput = z.object({
  category: z.string().max(40).optional(),
  state: z.enum(["open", "resolved", "all"]).optional(),
  q: z.string().trim().max(200).optional(),
});

/** List and map share publication, city and literal-search boundaries. */
export function issueDiscoveryWhere(
  input: z.infer<typeof issueDiscoveryInput>,
  citySlug: string | null,
) {
  const filters = [sql`i.publication_status='published'`];
  if (citySlug) filters.push(sql`i.city_slug=${citySlug}`);
  const category = clean(input.category, 40);
  if (category && category !== "all") {
    if (!knownCategory(category)) throw badRequest("Unknown category.");
    filters.push(sql`i.category=${category}`);
  }
  if (input.state === "open")
    filters.push(sql`i.status NOT IN ('verified_resolved','duplicate','rejected')`);
  if (input.state === "resolved") filters.push(sql`i.status='verified_resolved'`);
  if (input.q) {
    const pattern = `%${input.q.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push(sql`concat_ws(' ',i.title,i.summary,i.neighbourhood,i.address) ILIKE ${pattern}`);
  }
  return sql.join(filters, sql` AND `);
}
