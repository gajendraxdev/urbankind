import type { FastifyInstance } from "fastify";
import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query, listIssues, listMissions, orgFromRow } from "../domain.ts";
import { requireViewer } from "./access.ts";
import { discoveryPage } from "../services/pagination.ts";
const sectionSchema = z.enum(["reports", "missions", "contributions", "organisations"]);
async function activityPage(
  db: Database,
  user: string,
  section: z.infer<typeof sectionSchema>,
  input: unknown,
) {
  const b = discoveryPage.parse(input);
  const source =
    section === "reports"
      ? sql`issues r`
      : section === "missions"
        ? sql`missions r`
        : section === "contributions"
          ? sql`contributions r`
          : sql`organisations r`;
  const where =
    section === "reports"
      ? sql`r.reporter_id=${user}`
      : section === "missions"
        ? sql`EXISTS(SELECT 1 FROM mission_signups s WHERE s.mission_id=r.id AND s.user_id=${user})`
        : section === "contributions"
          ? sql`r.user_id=${user}`
          : sql`EXISTS(SELECT 1 FROM organisation_members m WHERE m.org_id=r.id AND m.user_id=${user})`;
  const [n] = await query<{ n: number }>(
    db,
    sql`SELECT count(*)::int AS n FROM ${source} WHERE ${where}`,
  );
  const rows = await query<{ id: number }>(
    db,
    sql`SELECT r.id FROM ${source} WHERE ${where} ${b.before ? sql`AND r.id<${b.before}` : sql``} ORDER BY r.id DESC LIMIT ${b.limit + 1}`,
  );
  const ids = rows.slice(0, b.limit).map((r) => Number(r.id));
  const set = sql.join(
    ids.map((id) => sql`${id}`),
    sql`,`,
  );
  const items = !ids.length
    ? []
    : section === "reports"
      ? await listIssues(db, sql`WHERE i.id IN (${set}) ORDER BY i.id DESC`, true)
      : section === "missions"
        ? await listMissions(db, sql`WHERE m.id IN (${set}) ORDER BY m.id DESC`)
        : section === "contributions"
          ? await query(
              db,
              sql`SELECT c.id,c.amount_inr AS amount,c.created_at,c.simulated,p.slug,p.title FROM contributions c JOIN campaigns p ON p.id=c.campaign_id WHERE c.id IN (${set}) ORDER BY c.id DESC`,
            )
          : (
              await query(
                db,
                sql`SELECT * FROM organisations WHERE id IN (${set}) ORDER BY id DESC`,
              )
            ).map(orgFromRow);
  return {
    [section]: items,
    total: Number(n.n),
    nextCursor: rows.length > b.limit ? ids.at(-1)! : null,
  };
}
export async function activityRoutes(app: FastifyInstance) {
  app.get("/activity/:section", async (request, reply) => {
    const user = requireViewer(request),
      section = sectionSchema.parse((request.params as { section: string }).section);
    reply.header("Cache-Control", "private,no-store");
    return reply.data(await activityPage(app.db, user.id, section, request.query));
  });
  app.get("/activity", async (request, reply) => {
    const user = requireViewer(request),
      sections = sectionSchema.options;
    const pages = await Promise.all(sections.map((s) => activityPage(app.db, user.id, s, {})));
    const [resolved] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM issues WHERE reporter_id=${user.id} AND status='verified_resolved' AND publication_status='published'`,
    );
    const data = Object.assign({}, ...pages.map((p, i) => ({ [sections[i]]: p[sections[i]] })));
    const [donations] = await query<{ n: number }>(
      app.db,
      sql`SELECT count(*)::int AS n FROM donation_orders WHERE user_id=${user.id} AND status='succeeded' AND mode='mock'`,
    );
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      ...data,
      resolved: Number(resolved.n),
      totals: {
        ...Object.fromEntries(pages.map((p, i) => [sections[i], p.total])),
        donations: donations.n,
      },
      cursors: Object.fromEntries(pages.map((p, i) => [sections[i], p.nextCursor])),
    });
  });
}
