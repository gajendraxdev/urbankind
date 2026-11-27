import { sql } from "drizzle-orm";
import type { Executor } from "./discussions.ts";
import { query } from "../domain.ts";
import { AppError } from "../errors.ts";
import { requireLiveRecord } from "./civic-eligibility.ts";

/** Lock before reading permissions. Ownership changes and team writes share this lock. */
export async function lockOrganisation(
  db: Executor,
  slug: string,
  userId: string,
  ownerOnly = false,
) {
  const [org] = await query<{
    id: number;
    owner_id: string;
    demo: boolean;
    profile_revision: number;
    kind: string;
    city_slug: string;
    verified: boolean;
  }>(
    db,
    sql`SELECT id,owner_id,demo,profile_revision,kind,city_slug,verified FROM organisations WHERE slug=${slug} FOR UPDATE`,
  );
  if (!org) throw new AppError(403, "forbidden", "You do not manage this organisation.");
  requireLiveRecord(org);
  const [member] = await query<{ role: string }>(
    db,
    sql`SELECT role FROM organisation_members WHERE org_id=${org.id} AND user_id=${userId}`,
  );
  if (!member || (ownerOnly ? org.owner_id !== userId : !["owner", "admin"].includes(member.role)))
    throw new AppError(
      403,
      "forbidden",
      ownerOnly ? "Only the owner can manage the team." : "You do not manage this organisation.",
    );
  return org;
}
