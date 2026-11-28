import { issues, issueEvents, resolutionVerifications } from "@urbankind/db";
import type { Category } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import { query } from "../domain.ts";
import {
  showcaseIssueBlueprints,
  showcaseIssueCategoryCounts,
  type ShowcaseIssueBlueprint,
} from "./showcase-issue-blueprints.ts";
import type {
  ShowcaseContext,
  ShowcaseIssue,
  ShowcaseOrg,
  ShowcasePerson,
  ShowcaseTx,
} from "./showcase-types.ts";

const day = 86_400_000;
const cityDistribution = ["mumbai", "mumbai", "mumbai", "pune", "pune", "bengaluru"];
const remark = "(Demo)";
const outcomeDescription =
  "The after-state image is a separately sourced illustrative scene, not the same place photographed after a repair. No actual incident, completed work or real-world impact is claimed.";

function validateContext(context: ShowcaseContext) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*-$/.test(context.namespace))
    throw new Error("Use an explicit, slug-safe showcase namespace ending in a hyphen.");
  if (!Number.isFinite(context.now.getTime())) throw new Error("Invalid showcase date.");
  if (new Set(context.people.map((person) => person.userId)).size < 3)
    throw new Error("At least three distinct existing accounts are needed for issue histories.");
  for (const slug of new Set(cityDistribution)) {
    const city = context.cities.find((candidate) => candidate.slug === slug);
    if (!city || !city.areas.length || !Number.isFinite(city.lat) || !Number.isFinite(city.lng))
      throw new Error(`Missing showcase city or neighbourhoods: ${slug}.`);
  }
  const beforePhotos: string[] = [];
  for (const [category, count] of Object.entries(showcaseIssueCategoryCounts)) {
    const photos = context.assets.issues[category as Category] ?? [];
    if (photos.length < count)
      throw new Error(`Need ${count} distinct issue photographs for ${category}.`);
    beforePhotos.push(...photos.slice(0, count));
  }
  const afterPhotos = context.assets.outcomes.slice(0, 55);
  if (afterPhotos.length !== 55 || new Set(afterPhotos).size !== 55)
    throw new Error("Need 55 distinct, labelled illustrative outcome images.");
  if (new Set([...beforePhotos, ...afterPhotos]).size !== beforePhotos.length + afterPhotos.length)
    throw new Error("Issue and outcome image paths must not repeat within this batch.");
}

/** Dates model a completed example history and always precede the supplied seed time. */
function historyDates(now: Date, index: number, notBefore: Date[]) {
  const earliest = Math.max(...notBefore.map((date) => date.getTime()));
  if (!Number.isFinite(earliest) || earliest >= now.getTime() - 1000)
    throw new Error("Issue history actors must exist before the supplied showcase time.");
  const created = new Date(Math.max(now.getTime() - (12 + ((index * 7) % 55)) * day, earliest + 1));
  // Original sample accounts were created only days ago. Compress their illustrative
  // stages instead of inventing account, organisation or membership history before creation.
  const step = Math.min(day, (now.getTime() - created.getTime() - 1000) / 10);
  return {
    created,
    adopted: new Date(created.getTime() + step),
    started: new Date(created.getTime() + 3 * step),
    submitted: new Date(created.getTime() + 5 * step),
    verified: new Date(created.getTime() + 7 * step),
    reopened: new Date(created.getTime() + 9 * step),
  };
}

function timeline(blueprint: ShowcaseIssueBlueprint, organisationName: string | null) {
  const events = [
    {
      label: "Reported",
      detail: `Illustrative report shared with an example photo and approximate location. This is not an actual incident. ${remark}`,
      at: "created" as const,
    },
  ];
  if (blueprint.status === "reported") return events;
  const rows: Array<{ label: string; detail: string; at: keyof ReturnType<typeof historyDates> }> =
    [
      ...events,
      {
        label: "Action planned",
        detail: `Example adoption by ${organisationName}. ${blueprint.approach} This is an illustrative plan, not an arranged real-world activity. ${remark}`,
        at: "adopted",
      },
    ];
  if (blueprint.status === "action_planned") return rows;
  rows.push({
    label: "Work underway",
    detail: `Illustrative supervised community-action stage. ${blueprint.approach} No work is claimed to have taken place. ${remark}`,
    at: "started",
  });
  if (blueprint.status === "in_progress") return rows;
  rows.push({
    label: "Resolution submitted",
    detail: `Example completion submitted for independent review. ${outcomeDescription} ${remark}`,
    at: "submitted",
  });
  if (blueprint.status === "resolution_submitted") return rows;
  rows.push({
    label: "Community verified",
    detail: `An independent sample participant illustrates the resolution-review step. This records a fictional example review, not a real repair assessment. ${remark}`,
    at: "verified",
  });
  if (blueprint.status === "reopened")
    rows.push({
      label: "Reopened",
      detail: `This fictional report illustrates a later request for further attention. The previous example review remains in round 1; round 2 is open for normal follow-up. ${remark}`,
      at: "reopened",
    });
  return rows;
}

function chooseReporter(
  context: ShowcaseContext,
  city: string,
  index: number,
  org: ShowcaseOrg | null,
) {
  const local = context.people.filter(
    (person) => person.citySlug === city && person.userId !== org?.ownerId,
  );
  const candidates = local.length
    ? local
    : context.people.filter((person) => person.userId !== org?.ownerId);
  if (!candidates.length) throw new Error("Missing a separate reporter account.");
  return candidates[Math.floor(index / cityDistribution.length) % candidates.length];
}

/** Insert-only. The orchestrator owns the version marker, transaction, assets and rollback. */
export async function seedShowcaseIssues(
  tx: ShowcaseTx,
  context: ShowcaseContext,
): Promise<ShowcaseIssue[]> {
  validateContext(context);
  const orgs = context.orgs.filter((org) => org.kind !== "government");
  if (!orgs.length) throw new Error("A community organisation is required for adopted examples.");
  const accountRows = await query<{ user_id: string; created_at: Date | string }>(
    tx,
    sql`SELECT user_id,created_at FROM profiles WHERE user_id IN (${sql.join(
      context.people.map((person) => sql`${person.userId}`),
      sql`,`,
    )})`,
  );
  const accounts = new Map(
    accountRows.map((person) => [person.user_id, new Date(person.created_at)]),
  );
  if (context.people.some((person) => !accounts.has(person.userId)))
    throw new Error("Every showcase actor must already have an account in this transaction.");
  const memberships = await query<{
    org_id: number;
    user_id: string;
    role: string;
    available_at: Date | string;
  }>(
    tx,
    sql`SELECT m.org_id,m.user_id,m.role,GREATEST(o.created_at,p.created_at,
      COALESCE((SELECT max(i.decided_at) FROM organisation_invitations i WHERE i.org_id=m.org_id AND i.email=m.user_id AND i.status='accepted'),'-infinity'::timestamptz),
      COALESCE((SELECT max(r.decided_at) FROM organisation_join_requests r WHERE r.org_id=m.org_id AND r.user_id=m.user_id AND r.status='approved'),'-infinity'::timestamptz)) AS available_at
      FROM organisation_members m JOIN organisations o ON o.id=m.org_id JOIN profiles p ON p.user_id=m.user_id WHERE m.org_id IN (${sql.join(
        orgs.map((org) => sql`${org.id}`),
        sql`,`,
      )})`,
  );
  const members = new Map<number, Set<string>>();
  const managersAvailable = new Map<number, Date>();
  for (const org of orgs) {
    const rows = memberships.filter((membership) => Number(membership.org_id) === org.id);
    if (
      !rows.some(
        (membership) =>
          membership.user_id === org.ownerId && ["owner", "admin"].includes(membership.role),
      )
    )
      throw new Error(`Missing current manager access for showcase organisation ${org.slug}.`);
    members.set(org.id, new Set(rows.map((membership) => membership.user_id)));
    managersAvailable.set(
      org.id,
      new Date(rows.find((membership) => membership.user_id === org.ownerId)!.available_at),
    );
  }
  const inserted: ShowcaseIssue[] = [];
  const used = new Map<Category, number>();
  let outcome = 0;
  for (const blueprint of showcaseIssueBlueprints()) {
    const index = blueprint.index;
    const citySlug = cityDistribution[index % cityDistribution.length];
    const city = context.cities.find((candidate) => candidate.slug === citySlug)!;
    const localOrgs = orgs.filter((org) => org.citySlug === citySlug);
    const candidates = localOrgs.length ? localOrgs : orgs;
    const org =
      blueprint.status === "reported"
        ? null
        : candidates[Math.floor(index / 6) % candidates.length];
    const reporter = chooseReporter(context, citySlug, index, org);
    const hasCompletion = ["resolution_submitted", "verified_resolved", "reopened"].includes(
      blueprint.status,
    );
    const completedBy = hasCompletion ? org!.ownerId : null;
    let verifier: ShowcasePerson | null = null;
    if (blueprint.status === "verified_resolved" || blueprint.status === "reopened") {
      const eligible = context.people.filter(
        (person) =>
          person.userId !== reporter.userId &&
          person.userId !== completedBy &&
          !members.get(org!.id)!.has(person.userId),
      );
      if (!eligible.length)
        throw new Error(`No independent account can review showcase issue ${index + 1}.`);
      verifier = eligible[index % eligible.length];
    }
    const dates = historyDates(context.now, index, [
      accounts.get(reporter.userId)!,
      ...(org ? [managersAvailable.get(org.id)!] : []),
      ...(verifier ? [accounts.get(verifier.userId)!] : []),
    ]);
    const neighbourhood = city.areas[Math.floor(index / 6) % city.areas.length];
    // Approximate example pins spread across neighbourhood-sized cells, never claimed exact incident locations.
    const lat = city.lat + ((Math.floor(index / 6) % 6) - 2.5) * 0.008 + (index % 3) * 0.0008;
    const lng = city.lng + ((Math.floor(index / 36) % 5) - 2) * 0.009 + (index % 6) * 0.0011;
    const photoIndex = used.get(blueprint.category) ?? 0;
    used.set(blueprint.category, photoIndex + 1);
    const afterPhoto = hasCompletion ? context.assets.outcomes[outcome++] : null;
    const [issue] = await tx
      .insert(issues)
      .values({
        slug: `${context.namespace}${citySlug}-${blueprint.key}-${String(index + 1).padStart(3, "0")}`,
        title: `${blueprint.title} in ${neighbourhood} ${remark}`,
        summary: `${blueprint.description} ${blueprint.approach} This is a fictional example with an illustrative photograph and approximate example pin, not an actual incident. ${remark}`,
        category: blueprint.category,
        severity: blueprint.severity ?? "low",
        status: blueprint.status,
        neighbourhood,
        address: `Approximate example area, ${neighbourhood}, ${city.name} ${remark}`,
        lat,
        lng,
        citySlug,
        photoUrl: context.assets.issues[blueprint.category]![photoIndex],
        afterPhotoUrl: afterPhoto,
        reporterId: reporter.userId,
        reporterName: reporter.displayName,
        orgId: org?.id ?? null,
        demo: true,
        baseConfirms: 0,
        publicationStatus: "published",
        analysisStatus: "not_requested",
        riskNote: `Illustrative scenario only. ${blueprint.approach} ${remark}`,
        completionNote: hasCompletion
          ? `Illustrative completion example. ${outcomeDescription} ${remark}`
          : null,
        completedBy,
        resolutionRound: blueprint.status === "reopened" ? 2 : 1,
        createdAt: dates.created,
      })
      .returning({ id: issues.id, slug: issues.slug });
    await tx.insert(issueEvents).values(
      timeline(blueprint, org?.name ?? null).map((event) => ({
        issueId: issue.id,
        label: event.label,
        detail: event.detail,
        happenedAt: dates[event.at],
      })),
    );
    if (verifier) {
      await tx.insert(resolutionVerifications).values({
        issueId: issue.id,
        userId: verifier.userId,
        round: 1,
        note: `This independent sample account illustrates reviewing a fictional completion. ${outcomeDescription} ${remark}`,
        createdAt: dates.verified,
      });
    }
    inserted.push({
      id: issue.id,
      slug: issue.slug,
      status: blueprint.status,
      category: blueprint.category,
      citySlug,
      orgId: org?.id ?? null,
      reporterId: reporter.userId,
      completedBy,
      createdAt: dates.created,
      lat,
      lng,
      neighbourhood,
    });
  }
  return inserted;
}
