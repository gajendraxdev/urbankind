import { sql } from "drizzle-orm";
import type { Viewer } from "../app.ts";
import { query } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import type { Executor } from "./discussions.ts";
export type Authority = {
  id: number;
  slug: string;
  name: string;
  owner_id: string;
  kind: string;
  verified: boolean;
  review_revision: number;
  role: string | null;
  status: string | null;
  revision: number | null;
  identity_revision: number | null;
  communities: string[] | null;
  categories: string[] | null;
};
// Mutations lock the organisation first; identity edits/reviews use the same order.
export async function authorityContext(
  db: Executor,
  slug: string,
  user: Viewer | null,
  lock = false,
) {
  const [o] = await query<Authority>(
    db,
    sql`SELECT o.id,o.slug,o.name,o.owner_id,o.kind,o.verified,o.review_revision,(SELECT role FROM organisation_members WHERE org_id=o.id AND user_id=${user?.id ?? ""}) AS role FROM organisations o WHERE o.slug=${slug} AND NOT o.demo ${lock ? sql`FOR UPDATE OF o` : sql``}`,
  );
  if (!o || o.kind !== "government") throw notFound("Public authority not found.");
  const [a] = await query<{
    status: string;
    revision: number;
    identity_revision: number;
    communities: string[];
    categories: string[];
  }>(
    db,
    sql`SELECT status,revision,identity_revision,communities,categories FROM authority_profiles WHERE org_id=${o.id} ${lock ? sql`FOR UPDATE` : sql``}`,
  );
  return {
    ...o,
    status: a?.status ?? null,
    revision: a?.revision ?? null,
    identity_revision: a?.identity_revision ?? null,
    communities: a?.communities ?? [],
    categories: a?.categories ?? [],
  };
}
export function authorityManager(a: Authority) {
  return a.role === "owner" || a.role === "admin";
}
export function requireAuthorityStaff(a: Authority, manager = false) {
  if (!a.role || (manager && !authorityManager(a)))
    throw new AppError(
      403,
      "authority_access",
      manager ? "An authority manager is required." : "Authority staff membership is required.",
    );
}
export function authorityApproved(a: Authority) {
  return (
    a.verified &&
    a.status === "approved" &&
    Number(a.identity_revision) === Number(a.review_revision)
  );
}
export function requireAuthorityApproval(a: Authority) {
  if (!authorityApproved(a))
    throw conflict(
      "Authority handling requires approval of the current identity and service scope.",
    );
}
export function authorityScope(a: Authority, issue: { city_slug: string; category: string }) {
  if (!a.communities?.includes(issue.city_slug) || !a.categories?.includes(issue.category))
    throw new AppError(
      403,
      "authority_scope",
      "This report is outside the approved service community or category.",
    );
}
export async function authorityAudit(
  db: Executor,
  user: Viewer,
  target: string,
  action: string,
  note: string,
) {
  await db.execute(
    sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},${`authority.${action}`},${target},${note})`,
  );
}
