import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { issueFromRow, listIssueRows, listMissions, query } from "../domain.ts";
import { activeIssueOrder, issueCursor, issueCursorWhere } from "./issue-pagination.ts";
import { discoveryLimit } from "./pagination.ts";
import { badRequest } from "../errors.ts";

export const organisationIssuePage = z.object({
  limit: discoveryLimit,
  before: z.string().max(350).optional(),
});
export const organisationMissionPage = organisationIssuePage;
const missionBoundary = z
  .object({
    at: z
      .string()
      .datetime({ precision: 6 })
      .refine((value) => Number(value.slice(0, 4)) > 0),
    id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  })
  .strict();
function missionAfter(before?: string) {
  if (!before) return sql``;
  try {
    if (!before.startsWith("orgmission1_")) throw new Error("Unknown cursor");
    const cursor = missionBoundary.parse(
      JSON.parse(Buffer.from(before.slice(12), "base64url").toString("utf8")),
    );
    return sql`AND (starts_at,id)>(${cursor.at}::timestamptz,${cursor.id}::bigint)`;
  } catch {
    throw badRequest("Invalid mission cursor. Reload the list before loading more.");
  }
}

export async function organisationIssues(
  db: Database,
  orgId: number,
  input: z.infer<typeof organisationIssuePage>,
) {
  const where = sql`i.org_id=${orgId} AND i.publication_status='published'`;
  const [count] = await query<{ n: number }>(
    db,
    sql`SELECT count(*)::int AS n FROM issues i WHERE ${where}`,
  );
  const rows = await listIssueRows(
    db,
    sql`WHERE ${where} ${issueCursorWhere(input.before)} ORDER BY (${activeIssueOrder}) DESC,i.created_at DESC,i.id DESC LIMIT ${input.limit + 1}`,
  );
  const items = rows.slice(0, input.limit);
  return {
    issues: items.map(issueFromRow),
    total: Number(count.n),
    limit: input.limit,
    nextCursor: rows.length > input.limit ? issueCursor(items.at(-1)!) : null,
  };
}

export async function organisationMissions(
  db: Database,
  orgId: number,
  input: z.infer<typeof organisationMissionPage>,
) {
  const [count] = await query<{ n: number }>(
    db,
    sql`SELECT count(*)::int AS n FROM missions WHERE org_id=${orgId}`,
  );
  const rows = await query<{ id: number; cursor_at: string }>(
    db,
    sql`SELECT id,to_char(starts_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at FROM missions WHERE org_id=${orgId} ${missionAfter(input.before)} ORDER BY starts_at ASC,id ASC LIMIT ${input.limit + 1}`,
  );
  const ids = rows.slice(0, input.limit).map((r) => Number(r.id));
  const missions = ids.length
    ? await listMissions(
        db,
        sql`WHERE m.id IN (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`,`,
        )}) ORDER BY m.starts_at ASC,m.id ASC`,
      )
    : [];
  return {
    missions,
    total: Number(count.n),
    limit: input.limit,
    nextCursor:
      rows.length > input.limit
        ? "orgmission1_" +
          Buffer.from(
            JSON.stringify(
              missionBoundary.parse({
                at: rows[input.limit - 1].cursor_at,
                id: Number(rows[input.limit - 1].id),
              }),
            ),
          ).toString("base64url")
        : null,
  };
}
