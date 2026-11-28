import {
  campaigns,
  campaignItems,
  confirmations,
  discussionComments,
  discussionThreads,
  issues as issueTable,
  missions,
  missionSignups,
  organisationMembers,
  organisations,
  posts,
  profiles,
  resourcePledges,
  resourceRequests,
} from "@urbankind/db";
import { and, eq, inArray } from "drizzle-orm";
import type {
  ShowcaseContext,
  ShowcaseIssue,
  ShowcasePerson,
  ShowcaseTx,
} from "./showcase-types.ts";
import {
  activityPlans,
  budgetItems,
  commentMessages,
  replyMessages,
  updateMessages,
} from "./showcase-activity-blueprints.ts";

export const showcaseActivityCounts = {
  missions: 48,
  posts: 100,
  comments: 300,
  replies: 150,
  signups: 180,
  confirmations: 400,
  resourceRequests: 30,
  pledges: 75,
  campaigns: 20,
  campaignItems: 60,
} as const;
const day = 86_400_000;
type Target = {
  kind: "issue" | "mission" | "post";
  ref: string;
  id: number;
  citySlug: string;
  label: string;
  createdAt: Date;
};

function peopleFor(context: ShowcaseContext, citySlug: string, excluding?: string) {
  return context.people
    .filter((person) => person.userId !== excluding)
    .sort((a, b) => Number(b.citySlug === citySlug) - Number(a.citySlug === citySlug));
}

/** Only inserts inside the caller's versioned transaction. No existing content or permissions change. */
export async function seedShowcaseActivity(
  tx: ShowcaseTx,
  context: ShowcaseContext,
  issues: ShowcaseIssue[],
) {
  const { now, namespace, orgs, assets } = context;
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs) || !/^[a-z0-9-]{1,40}-$/.test(namespace))
    throw new Error("Invalid showcase activity context.");
  if (!orgs.length || context.people.length < 6 || !issues.length)
    throw new Error("Showcase activities need organisations, people and published reports.");
  if (assets.missions.length < 48 || !assets.posts.length)
    throw new Error("Prepare all mission images and a varied post image pool before seeding.");
  if (new Set(context.people.map((p) => p.userId)).size !== context.people.length)
    throw new Error("Showcase people must have distinct identities.");
  const people = await tx
    .select({ userId: profiles.userId, createdAt: profiles.createdAt })
    .from(profiles)
    .where(
      inArray(
        profiles.userId,
        context.people.map((p) => p.userId),
      ),
    );
  if (people.length !== context.people.length)
    throw new Error("A showcase participant is missing.");
  const persistedOrgs = await tx
    .select({
      id: organisations.id,
      ownerId: organisations.ownerId,
      citySlug: organisations.citySlug,
      createdAt: organisations.createdAt,
    })
    .from(organisations)
    .where(
      inArray(
        organisations.id,
        orgs.map((o) => o.id),
      ),
    );
  const memberships = await tx
    .select()
    .from(organisationMembers)
    .where(
      inArray(
        organisationMembers.orgId,
        orgs.map((o) => o.id),
      ),
    );
  for (const org of orgs) {
    const persisted = persistedOrgs.find((o) => o.id === org.id);
    if (
      !persisted ||
      persisted.ownerId !== org.ownerId ||
      persisted.citySlug !== org.citySlug ||
      !context.people.some((person) => person.userId === org.ownerId) ||
      !memberships.some(
        (member) =>
          member.orgId === org.id && member.userId === org.ownerId && member.role === "owner",
      )
    )
      throw new Error("Showcase organisation ownership or owner membership is inconsistent.");
    const city = context.cities.find((c) => c.slug === org.citySlug);
    if (!city?.areas.length)
      throw new Error("A showcase organisation needs a configured community.");
  }
  const published = await tx
    .select({ id: issueTable.id, reporterId: issueTable.reporterId, status: issueTable.status })
    .from(issueTable)
    .where(
      and(
        inArray(
          issueTable.id,
          issues.map((issue) => issue.id),
        ),
        eq(issueTable.publicationStatus, "published"),
      ),
    );
  if (
    published.length !== issues.length ||
    issues.some(
      (issue) =>
        !published.some((row) => row.id === issue.id && row.reporterId === issue.reporterId),
    )
  )
    throw new Error("Showcase activity reports must be published and retain their reporter.");

  const created = (index: number) => new Date(nowMs - (2 + (index % 20)) * day);
  const personCreated = new Map(
    people.map((person) => [person.userId, person.createdAt.getTime()]),
  );
  const orgCreated = new Map(persistedOrgs.map((org) => [org.id, org.createdAt.getTime()]));
  if (
    [
      ...personCreated.values(),
      ...orgCreated.values(),
      ...issues.map((issue) => issue.createdAt.getTime()),
    ].some((time) => !Number.isFinite(time) || time > nowMs)
  )
    throw new Error("Showcase history cannot precede a participant or organisation's creation.");
  const after = (parent: Date, index: number, actor?: string) =>
    new Date(
      Math.min(
        nowMs,
        Math.max(
          parent.getTime(),
          actor ? (personCreated.get(actor) ?? nowMs) : 0,
          nowMs - 2 * day + (index % 300) * 180_000,
        ),
      ),
    );
  const added = {
    missions: 0,
    posts: 0,
    comments: 0,
    replies: 0,
    signups: 0,
    confirmations: 0,
    resourceRequests: 0,
    pledges: 0,
    campaigns: 0,
    campaignItems: 0,
  };
  const newMissions: (typeof missions.$inferSelect)[] = [];
  for (let i = 0; i < showcaseActivityCounts.missions; i++) {
    const org = orgs[i % orgs.length],
      city = context.cities.find((c) => c.slug === org.citySlug)!;
    const plan = activityPlans[i % activityPlans.length];
    const fallbackArea = city.areas[Math.floor(i / orgs.length) % city.areas.length];
    // Only link work already assigned to this organisation and underway. Other events stand alone.
    const linkable = issues.filter(
      (issue) =>
        issue.orgId === org.id && issue.citySlug === org.citySlug && issue.status === "in_progress",
    );
    const linked = linkable[Math.floor(i / orgs.length) % Math.max(1, linkable.length)];
    const area = linked?.neighbourhood ?? fallbackArea;
    const createdAt = new Date(
      Math.max(
        created(i).getTime(),
        orgCreated.get(org.id)!,
        personCreated.get(org.ownerId)!,
        linked?.createdAt.getTime() ?? 0,
      ),
    );
    const [mission] = await tx
      .insert(missions)
      .values({
        slug: `${namespace}event-${String(i + 1).padStart(3, "0")}`,
        orgId: org.id,
        issueId: linked?.id ?? null,
        title: `${plan.title} in ${area} (Demo)`,
        summary: `${plan.detail} This is a fictional activity for the example community; there is no real meeting or travel obligation. (Demo)`,
        neighbourhood: area,
        address: `Illustrative location in ${area}, ${org.cityName}; no real meeting (Demo)`,
        lat: linked?.lat ?? org.lat + ((i % 7) - 3) * 0.003,
        lng: linked?.lng ?? org.lng + ((i % 5) - 2) * 0.003,
        startsAt: new Date(nowMs + (7 + (i % 35)) * day),
        volunteerGoal: 16 + (i % 5),
        baseVolunteers: 0,
        photoUrl: assets.missions[i],
        safety:
          "Fictional planning activity. Do not travel to the map point. Any real event needs permission, organiser supervision, accessible routes and a safety assessment; specialist repairs belong to qualified teams. (Demo)",
        bring:
          "No equipment or travel is required for this fictional activity. Discuss possible materials with the organiser before any real event. (Demo)",
        citySlug: org.citySlug,
        status: "open",
        demo: true,
        createdAt,
      })
      .returning();
    newMissions.push(mission);
    added.missions++;
    const participants = peopleFor(context, org.citySlug, org.ownerId);
    const slots = i < 36 ? 4 : 3;
    const offset = Math.floor(i / orgs.length);
    for (let j = 0; j < slots; j++) {
      const person = participants[(offset + j) % participants.length];
      await tx.insert(missionSignups).values({
        missionId: mission.id,
        userId: person.userId,
        displayName: person.displayName,
        createdAt: after(mission.createdAt, i * 4 + j, person.userId),
      });
      added.signups++;
    }
  }

  const newPosts: (typeof posts.$inferSelect)[] = [];
  for (let i = 0; i < showcaseActivityCounts.posts; i++) {
    const org = orgs[i % orgs.length];
    const [post] = await tx
      .insert(posts)
      .values({
        orgId: org.id,
        authorId: org.ownerId,
        citySlug: org.citySlug,
        body: `${org.name} · ${org.cityName}. ${updateMessages[i % updateMessages.length]} This update describes fictional activity and illustrative photography, not completed real-world work. (Demo)`,
        photoUrl: assets.posts[i % assets.posts.length],
        createdAt: new Date(
          Math.max(
            created(i + 3).getTime(),
            orgCreated.get(org.id)!,
            personCreated.get(org.ownerId)!,
          ),
        ),
      })
      .returning();
    newPosts.push(post);
    added.posts++;
  }

  for (let i = 0; i < showcaseActivityCounts.resourceRequests; i++) {
    const mission = newMissions[i],
      org = orgs.find((o) => o.id === mission.orgId)!;
    const plan = activityPlans[i % activityPlans.length];
    const [request] = await tx
      .insert(resourceRequests)
      .values({
        orgId: org.id,
        missionId: mission.id,
        citySlug: org.citySlug,
        kind: plan.unit === "hours" ? "skills" : "resources",
        title: `${plan.supply} for ${mission.neighbourhood} (Demo)`,
        description: `A fictional request supporting the ${plan.title.toLowerCase()} plan. The quantities illustrate materials or skills an organiser could coordinate; no actual goods, services or travel are being requested. (Demo)`,
        quantity: 12,
        unit: plan.unit,
        status: "open",
        createdAt: after(mission.createdAt, i),
      })
      .returning();
    added.resourceRequests++;
    const participants = peopleFor(context, org.citySlug, org.ownerId);
    for (let j = 0; j < (i < 15 ? 3 : 2); j++) {
      const person = participants[(i + j) % participants.length];
      await tx.insert(resourcePledges).values({
        requestId: request.id,
        userId: person.userId,
        quantity: 1 + j,
        note: `I can discuss how ${j + 1} ${plan.unit} could fit this fictional plan. This is an example pledge, not a commitment to deliver real materials or services. (Demo)`,
        status: "pledged",
        createdAt: after(request.createdAt, i * 3 + j, person.userId),
      });
      added.pledges++;
    }
  }

  // Estimated budget examples only. No verification, checkout eligibility, payment or receipt is fabricated.
  for (let i = 0; i < showcaseActivityCounts.campaigns; i++) {
    const mission = newMissions[i],
      items = budgetItems[i % budgetItems.length];
    const [campaign] = await tx
      .insert(campaigns)
      .values({
        slug: `${namespace}budget-${String(i + 1).padStart(3, "0")}`,
        missionId: mission.id,
        orgId: mission.orgId,
        title: `Community activity budget in ${mission.neighbourhood} (Demo)`,
        summary:
          "An illustrative estimated budget for a fictional community activity. No money has been raised, collected or transferred. Normal organisation verification is required before support becomes available. (Demo)",
        targetInr: items.reduce((sum, item) => sum + item.estimate, 0),
        simulated: true,
        createdAt: after(mission.createdAt, i),
      })
      .returning();
    await tx.insert(campaignItems).values(
      items.map((item, sortOrder) => ({
        campaignId: campaign.id,
        label: `${item.label} (Demo)`,
        estimateInr: item.estimate,
        sortOrder,
      })),
    );
    added.campaigns++;
    added.campaignItems += items.length;
  }

  const groups: Record<Target["kind"], Target[]> = {
    issue: issues.map((issue) => ({
      kind: "issue",
      ref: issue.slug,
      id: issue.id,
      citySlug: issue.citySlug,
      label: issue.neighbourhood,
      createdAt: issue.createdAt,
    })),
    mission: newMissions.map((mission) => ({
      kind: "mission",
      ref: mission.slug,
      id: mission.id,
      citySlug: mission.citySlug,
      label: mission.neighbourhood,
      createdAt: mission.createdAt,
    })),
    post: newPosts.map((post) => ({
      kind: "post",
      ref: String(post.id),
      id: post.id,
      citySlug: post.citySlug,
      label: orgs.find((org) => org.id === post.orgId)!.cityName,
      createdAt: post.createdAt,
    })),
  };
  const threadCache = new Map<string, { id: number; locked: boolean }>();
  async function threadFor(target: Target) {
    const key = `${target.kind}:${target.ref}`;
    if (threadCache.has(key)) return threadCache.get(key)!;
    const [inserted] = await tx
      .insert(discussionThreads)
      .values({
        kind: target.kind,
        ref: target.ref,
        locked: false,
        issueId: target.kind === "issue" ? target.id : null,
        missionId: target.kind === "mission" ? target.id : null,
        postId: target.kind === "post" ? target.id : null,
      })
      .onConflictDoNothing()
      .returning();
    const thread =
      inserted ??
      (
        await tx
          .select()
          .from(discussionThreads)
          .where(
            and(eq(discussionThreads.kind, target.kind), eq(discussionThreads.ref, target.ref)),
          )
      )[0];
    if (!thread) throw new Error("A showcase discussion target could not be prepared.");
    threadCache.set(key, thread);
    return thread;
  }
  const topComments: {
    comment: typeof discussionComments.$inferSelect;
    target: Target;
    person: ShowcasePerson;
  }[] = [];
  const kinds = ["issue", "mission", "post"] as const;
  for (let i = 0; i < showcaseActivityCounts.comments; i++) {
    const kind = kinds[i % kinds.length],
      targets = groups[kind];
    let selected: { target: Target; threadId: number } | null = null;
    for (let j = 0; j < targets.length; j++) {
      const target = targets[(Math.floor(i / 3) + j) % targets.length],
        thread = await threadFor(target);
      if (!thread.locked) {
        selected = { target, threadId: thread.id };
        break;
      }
    }
    if (!selected)
      throw new Error(
        "No unlocked showcase discussion is available; existing locks are preserved.",
      );
    const { target, threadId } = selected,
      participants = peopleFor(context, target.citySlug);
    const person = participants[Math.floor(i / 3) % participants.length];
    const [comment] = await tx
      .insert(discussionComments)
      .values({
        threadId,
        authorId: person.userId,
        body: `${target.label}: ${commentMessages[kind][Math.floor(i / 3) % commentMessages[kind].length]} (Demo)`,
        state: "visible",
        pinned: false,
        createdAt: after(target.createdAt, i, person.userId),
      })
      .returning();
    topComments.push({ comment, target, person });
    added.comments++;
  }
  for (let i = 0; i < showcaseActivityCounts.replies; i++) {
    const { comment, target, person: parentAuthor } = topComments[i * 2],
      participants = peopleFor(context, target.citySlug, parentAuthor.userId);
    await tx.insert(discussionComments).values({
      threadId: comment.threadId,
      parentId: comment.id,
      authorId: participants[i % participants.length].userId,
      body: `${replyMessages[i % replyMessages.length]} (Demo)`,
      state: "visible",
      pinned: false,
      createdAt: after(comment.createdAt, i + 150, participants[i % participants.length].userId),
    });
    added.replies++;
  }

  const confirmable = issues.filter((issue) => !["rejected", "duplicate"].includes(issue.status));
  const confirmers = confirmable.map((issue) =>
    peopleFor(context, issue.citySlug, issue.reporterId),
  );
  for (
    let round = 0;
    added.confirmations < showcaseActivityCounts.confirmations && round < context.people.length;
    round++
  ) {
    for (
      let i = 0;
      i < confirmable.length && added.confirmations < showcaseActivityCounts.confirmations;
      i++
    ) {
      const issue = confirmable[i],
        participants = confirmers[i],
        person = participants[(i + round) % participants.length];
      // Normal confirmation handling promotes a reported issue at two confirmations.
      // Keep the agreed 55 newly reported examples below that threshold.
      if (issue.status === "reported" && round > 0) continue;
      if (!person) continue;
      const inserted = await tx
        .insert(confirmations)
        .values({
          issueId: issue.id,
          userId: person.userId,
          createdAt: after(issue.createdAt, i + round, person.userId),
        })
        .onConflictDoNothing()
        .returning({ issueId: confirmations.issueId });
      added.confirmations += inserted.length;
    }
  }
  for (const key of Object.keys(
    showcaseActivityCounts,
  ) as (keyof typeof showcaseActivityCounts)[]) {
    if (added[key] !== showcaseActivityCounts[key])
      throw new Error(`Showcase activity count mismatch: ${key}.`);
  }
  return added;
}
