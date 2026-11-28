import { sql } from "drizzle-orm";
import { z } from "zod";
import type {
  MembershipInbox,
  MembershipInvitation,
  MembershipRequest,
  MembershipPage,
} from "@urbankind/shared";
import { query } from "../domain.ts";
import { badRequest } from "../errors.ts";
import type { Executor } from "./discussions.ts";

export const membershipKind = z.enum(["invitations", "requests"]);
type Kind = z.infer<typeof membershipKind>;
const cursorSchema = z
  .object({
    kind: membershipKind,
    pending: z.boolean(),
    at: z
      .string()
      .datetime({ precision: 6 })
      .refine((value) => {
        const date = new Date(value);
        return (
          !Number.isNaN(date.getTime()) &&
          date.getUTCFullYear() > 0 &&
          date.toISOString() === value.replace(/(\.\d{3})\d{3}Z$/, "$1Z")
        );
      }),
    id: z.string().uuid(),
  })
  .strict();
const cursorPrefix = "membership1_";
const invitationColumns = sql`i.id,i.email,i.role,CASE WHEN i.status='pending' AND i.expires_at<=now() THEN 'expired' ELSE i.status END AS status,i.created_at AS "createdAt",i.expires_at AS "expiresAt",o.slug,o.name AS organisation`;
const requestColumns = sql`r.id,r.message,r.status,r.created_at AS "createdAt",o.slug,o.name AS organisation`;

export async function pendingMembership(db: Executor, orgId: number): Promise<MembershipInbox> {
  return {
    invitations: await query<MembershipInvitation>(
      db,
      sql`SELECT ${invitationColumns} FROM organisation_invitations i JOIN organisations o ON o.id=i.org_id WHERE i.org_id=${orgId} AND i.status='pending' AND i.expires_at>now() ORDER BY i.created_at,i.id LIMIT 100`,
    ),
    requests: await query<MembershipRequest>(
      db,
      sql`SELECT ${requestColumns},p.display_name AS name FROM organisation_join_requests r JOIN organisations o ON o.id=r.org_id JOIN profiles p ON p.user_id=r.user_id WHERE r.org_id=${orgId} AND r.status='pending' ORDER BY r.created_at,r.id LIMIT 100`,
    ),
  };
}

/** Snapshot the sort tuple, not a mutable status lookup or a lossy JS Date. */
export async function ownMembershipPage(
  db: Executor,
  userId: string,
  kind: Kind,
  limit: number,
  before?: string,
): Promise<MembershipPage<MembershipInvitation | MembershipRequest>> {
  let cursor: z.infer<typeof cursorSchema> | undefined;
  if (before) {
    try {
      if (before.length > 600 || !before.startsWith(cursorPrefix)) throw new Error();
      cursor = cursorSchema.parse(
        JSON.parse(Buffer.from(before.slice(cursorPrefix.length), "base64url").toString("utf8")),
      );
      if (cursor.kind !== kind) throw new Error();
    } catch {
      throw badRequest("Invalid membership cursor. Reload the list before continuing.");
    }
  }
  const invitation = kind === "invitations";
  const source = invitation ? sql`organisation_invitations i` : sql`organisation_join_requests r`;
  const id = invitation ? sql`i.id` : sql`r.id`;
  const created = invitation ? sql`i.created_at` : sql`r.created_at`;
  const pending = invitation
    ? sql`i.status='pending' AND i.expires_at>now()`
    : sql`r.status='pending'`;
  const owner = invitation ? sql`i.email=${userId}` : sql`r.user_id=${userId}`;
  const join = invitation ? sql`o.id=i.org_id` : sql`o.id=r.org_id`;
  const position = cursor
    ? sql`AND ((${pending}),${created},${id})<(${cursor.pending},${cursor.at}::timestamptz,${cursor.id}::uuid)`
    : sql``;
  type Row = (MembershipInvitation | MembershipRequest) & {
    cursorPending: boolean;
    cursorAt: string;
  };
  const rows = await query<Row>(
    db,
    sql`SELECT ${invitation ? invitationColumns : requestColumns},(${pending}) AS "cursorPending",to_char(${created} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt" FROM ${source} JOIN organisations o ON ${join} WHERE ${owner} ${position} ORDER BY (${pending}) DESC,${created} DESC,${id} DESC LIMIT ${limit + 1}`,
  );
  const [count] = await query<{ total: number }>(
    db,
    sql`SELECT count(*)::int AS total FROM ${source} WHERE ${owner}`,
  );
  const page = rows.slice(0, limit),
    last = page.at(-1);
  return {
    items: page.map(({ cursorPending: _pending, cursorAt: _at, ...item }) => item),
    total: count.total,
    nextCursor:
      rows.length > limit && last
        ? cursorPrefix +
          Buffer.from(
            JSON.stringify({ kind, pending: last.cursorPending, at: last.cursorAt, id: last.id }),
          ).toString("base64url")
        : null,
  };
}
