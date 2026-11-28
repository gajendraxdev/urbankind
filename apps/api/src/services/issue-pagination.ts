import { z } from "zod";
import { sql } from "drizzle-orm";
import { badRequest } from "../errors.ts";

export const activeIssueOrder = sql`i.status NOT IN ('verified_resolved','duplicate','rejected')`;
const cursorSchema = z
  .object({
    active: z.boolean(),
    at: z
      .string()
      .datetime({ precision: 6 })
      .refine((value) => Number(value.slice(0, 4)) > 0),
    id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  })
  .strict();
const prefix = "issue1_";
export function issueCursor(row: Record<string, unknown>) {
  const cursor = cursorSchema.parse({
    active: !["verified_resolved", "duplicate", "rejected"].includes(String(row.status)),
    at: String(row.cursor_created_at),
    id: Number(row.id),
  });
  return prefix + Buffer.from(JSON.stringify(cursor)).toString("base64url");
}
export function issueCursorWhere(before?: string) {
  if (!before) return sql``;
  if (before.startsWith(prefix)) {
    let cursor: z.infer<typeof cursorSchema>;
    try {
      cursor = cursorSchema.parse(
        JSON.parse(Buffer.from(before.slice(prefix.length), "base64url").toString("utf8")),
      );
    } catch {
      throw badRequest("Invalid issue cursor. Reload the list before loading more.");
    }
    return sql`AND (${activeIssueOrder},i.created_at,i.id)<(${cursor.active},${cursor.at}::timestamptz,${cursor.id}::bigint)`;
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(before) || before.length > 100)
    throw badRequest("Invalid issue cursor.");
  // Existing bookmarked slug cursors remain usable; new pages snapshot their sort position.
  return sql`AND (${activeIssueOrder},i.created_at,i.id)<(SELECT status NOT IN ('verified_resolved','duplicate','rejected'),created_at,id FROM issues WHERE slug=${before} AND publication_status='published')`;
}
