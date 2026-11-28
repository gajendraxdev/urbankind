import { sql } from "drizzle-orm";
import type { SupportKind, SupportTarget } from "@urbankind/shared";
import type { Executor } from "./discussions.ts";
import { query } from "../domain.ts";
import { notFound } from "../errors.ts";

export type ResolvedSupport = SupportTarget & {
  orgId: number;
  missionId: number | null;
  campaignId: number | null;
};
/** Resolve all recipient/purpose relations on the server. Callers cannot supply recipient IDs. */
export async function resolveSupport(
  db: Executor,
  kind: SupportKind,
  slug: string,
  lock = false,
): Promise<ResolvedSupport> {
  let missionId: number | null = null,
    campaignId: number | null = null,
    orgId: number | undefined;
  if (kind === "organisation") {
    const [org] = await query<{ id: number }>(
      db,
      sql`SELECT id FROM organisations WHERE slug=${slug}`,
    );
    orgId = org?.id;
  } else if (kind === "mission") {
    const [mission] = await query<{ id: number; org_id: number }>(
      db,
      sql`SELECT id,org_id FROM missions WHERE slug=${slug}`,
    );
    missionId = mission?.id ?? null;
    orgId = mission?.org_id;
  } else {
    const [campaign] = await query<{ id: number; org_id: number; mission_id: number }>(
      db,
      sql`SELECT c.id,c.org_id,c.mission_id FROM campaigns c JOIN missions m ON m.id=c.mission_id AND m.org_id=c.org_id WHERE c.slug=${slug}`,
    );
    orgId = campaign?.org_id;
    missionId = campaign?.mission_id ?? null;
    campaignId = campaign?.id ?? null;
  }
  if (!orgId) throw notFound("This support opportunity could not be found.");
  const [org] = await query<{
    id: number;
    slug: string;
    name: string;
    summary: string;
    verified: boolean;
  }>(
    db,
    sql`SELECT id,slug,name,summary,verified FROM organisations WHERE id=${orgId} ${lock ? sql`FOR SHARE` : sql``}`,
  );
  if (!org) throw notFound("Organisation not found.");
  const [settings] = await query<{ enabled: boolean; message: string }>(
    db,
    sql`SELECT enabled,message FROM organisation_support_settings WHERE org_id=${orgId}`,
  );
  let title = org.name,
    summary = settings?.message || org.summary,
    reason = !org.verified ? "This organisation has not completed identity verification." : null;
  if (!reason && kind !== "campaign" && !settings?.enabled)
    reason = "This organisation has not enabled direct support.";
  if (missionId) {
    const [mission] = await query<{ title: string; summary: string; status: string }>(
      db,
      sql`SELECT title,summary,status FROM missions WHERE id=${missionId} AND org_id=${orgId} ${lock ? sql`FOR SHARE` : sql``}`,
    );
    if (!mission) throw notFound("Event not found.");
    title = mission.title;
    summary = mission.summary;
    if (["cancelled", "closed", "completed"].includes(mission.status))
      reason = "This event is no longer accepting support. You can visit its organiser's profile.";
  }
  let target: number | null = null,
    budget: SupportTarget["budget"] = [];
  if (campaignId) {
    const [campaign] = await query<{ title: string; summary: string; target_inr: number }>(
      db,
      sql`SELECT title,summary,target_inr FROM campaigns WHERE id=${campaignId} AND org_id=${orgId}`,
    );
    if (!campaign) throw notFound("Campaign not found.");
    title = campaign.title;
    summary = campaign.summary;
    target = Number(campaign.target_inr);
    budget = await query(
      db,
      sql`SELECT label,estimate_inr AS estimate FROM campaign_items WHERE campaign_id=${campaignId} ORDER BY sort_order,id`,
    );
  }
  const filter = campaignId
    ? sql`campaign_id=${campaignId}`
    : missionId
      ? sql`mission_id=${missionId}`
      : sql`org_id=${orgId}`;
  const [amount] = await query<{ total: number }>(
    db,
    sql`SELECT COALESCE(sum(amount_inr),0)::float8 AS total FROM donation_orders WHERE ${filter} AND status='succeeded' AND mode='mock'`,
  );
  let legacy = 0;
  if (campaignId) {
    const [sum] = await query<{ total: number }>(
      db,
      sql`SELECT COALESCE(sum(amount_inr),0)::float8 AS total FROM contributions WHERE campaign_id=${campaignId} AND kind='money'`,
    );
    legacy = Number(sum.total);
  }
  return {
    kind,
    slug,
    title,
    summary,
    organisation: { slug: org.slug, name: org.name, verified: org.verified },
    available: reason === null,
    reason,
    mode: "mock",
    budget,
    target,
    mockTotal: Number(amount.total) + legacy,
    realTotal: 0,
    orgId: Number(orgId),
    missionId: missionId === null ? null : Number(missionId),
    campaignId: campaignId === null ? null : Number(campaignId),
  };
}
export function publicSupport({
  orgId: _orgId,
  missionId: _missionId,
  campaignId: _campaignId,
  ...target
}: ResolvedSupport): SupportTarget {
  return target;
}
