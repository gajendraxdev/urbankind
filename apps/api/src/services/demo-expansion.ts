import {
  type Database,
  profiles,
  organisations,
  issues,
  issueEvents,
  missions,
  missionSignups,
  discussionThreads,
  discussionComments,
  platformSettings,
  auditLogs,
} from "@urbankind/db";
import { starterCities } from "@urbankind/shared";
import { eq, sql } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";
import { demoEmail } from "./demo-seed.ts";
import {
  demoNamespace,
  demoSettingKey,
  interactiveDemoNamespace,
  interactiveDemoSettingKey,
} from "./demo-data.ts";

export const expansionCounts = {
  organisations: 0,
  profiles: 0,
  reports: 24,
  missions: 6,
  comments: 18,
  signups: 6,
};
const places = [
  ["Baner", "Kothrud", "Aundh", "Shivajinagar"],
  ["Chembur", "Powai", "Andheri", "Dadar"],
  ["Indiranagar", "Jayanagar", "Whitefield", "Malleshwaram"],
  ["Lajpat Nagar", "Dwarka", "Rohini", "Saket"],
  ["Kondapur", "Begumpet", "Madhapur", "Tarnaka"],
  ["Adyar", "Velachery", "Anna Nagar", "Mylapore"],
];
const topics = [
  {
    category: "roads",
    photo: "roads",
    title: "Potholes along the neighbourhood road",
    description:
      "The uneven road surface makes this stretch difficult to use. Discuss the location and how a qualified road authority could assess repairs.",
  },
  {
    category: "waste",
    photo: "waste",
    title: "Waste collecting beside a shared walkway",
    description:
      "Litter has collected near the walking route. Neighbours can discuss keeping access clear and planning a supervised cleanup of ordinary litter.",
  },
  {
    category: "flooding",
    photo: "waterlogging",
    title: "Standing water after rain",
    description:
      "Water pooling on this route can affect access after rainfall. Discuss safe alternatives and assessment by the responsible drainage team; do not enter floodwater.",
  },
  {
    category: "access",
    photo: "accessibility",
    title: "Damaged pavement interrupts the walking route",
    description:
      "Broken paving creates an uneven walking surface. Discuss access needs and how the responsible authority could assess a safer route.",
  },
] as const;
const remarks = [
  "Could we note the safest walking route around this area before planning the next step? (Demo)",
  "I can help prepare a short checklist and explain the meeting point to first-time participants. (Demo)",
  "Keeping an accessible route clear should be part of the plan. (Demo)",
];

/** Insert-only second batch. Existing people, organisations and v1 content are never updated. */
export async function seedDemoExpansion(db: Database, email: string, now = new Date()) {
  demoEmail(email, "user", 1);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('urbankind-demo-v1'))`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('urbankind-demo-v2'))`);
    const [existing] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, interactiveDemoSettingKey));
    if (existing) {
      const value = existing.value as { version?: number; counts?: unknown };
      if (value.version !== 2 || !isDeepStrictEqual(value.counts, expansionCounts))
        throw new Error("Unknown expansion marker.");
      return { inserted: false, counts: expansionCounts };
    }
    const [base] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, demoSettingKey));
    if (!base || (base.value as { version?: number }).version !== 1)
      throw new Error("Seed the original demo batch first.");
    for (const [i, city] of starterCities.slice(0, 6).entries()) {
      const [org] = await tx
        .select()
        .from(organisations)
        .where(eq(organisations.slug, `${demoNamespace}${city.slug}-organisation`));
      const identities = [
        demoEmail(email, "org", i + 1),
        demoEmail(email, "user", i * 2 + 1),
        demoEmail(email, "user", i * 2 + 2),
      ];
      if (!org?.demo || org.ownerId !== identities[0] || org.citySlug !== city.slug)
        throw new Error("Original demo organisation does not match.");
      const people = [];
      for (const userId of identities) {
        const [person] = await tx.select().from(profiles).where(eq(profiles.userId, userId));
        if (!person || !person.displayName.endsWith("(Demo)"))
          throw new Error("Original demo profile does not match.");
        people.push(person);
      }
      let cleanupIssue: typeof issues.$inferSelect | undefined;
      for (const [j, topic] of topics.entries()) {
        const author = people[(i + j) % people.length];
        const createdAt = new Date(now.getTime() - (i * 4 + j + 1) * 3600000);
        const [issue] = await tx
          .insert(issues)
          .values({
            slug: `${interactiveDemoNamespace}${city.slug}-${topic.photo}`,
            title: `${topic.title} in ${places[i][j]}`,
            summary: `${topic.description} This is a fictional practice report with an illustrative photo and approximate example location, not an actual incident. (Demo)`,
            category: topic.category,
            severity: j === 2 ? "medium" : "low",
            status: j === 1 ? "action_planned" : "reported",
            neighbourhood: places[i][j],
            address: `Example community location, ${places[i][j]}, ${city.name}`,
            lat: city.lat + (j % 2 ? -1 : 1) * (0.006 + i * 0.001),
            lng: city.lng + (j < 2 ? -1 : 1) * (0.008 + j * 0.002),
            citySlug: city.slug,
            photoUrl: `/media/demo-v2/${topic.photo}-${String(i + 1).padStart(2, "0")}.jpg`,
            reporterId: author.userId,
            reporterName: author.displayName,
            orgId: j === 1 ? org.id : null,
            demo: true,
            publicationStatus: "published",
            createdAt,
          })
          .returning();
        await tx.insert(issueEvents).values({
          issueId: issue.id,
          label: "Demo report shared",
          detail:
            "Practice discussion is open. No real incident, repair or impact is claimed. (Demo)",
          happenedAt: createdAt,
        });
        if (j === 1) cleanupIssue = issue;
        if (j < 2) {
          const [thread] = await tx
            .insert(discussionThreads)
            .values({ kind: "issue", ref: issue.slug, issueId: issue.id, locked: false })
            .returning();
          await tx.insert(discussionComments).values({
            threadId: thread.id,
            authorId: people[(i + j + 1) % 3].userId,
            body: remarks[(i + j) % remarks.length],
            createdAt,
          });
        }
      }
      if (!cleanupIssue) throw new Error("Missing linked cleanup issue.");
      const [mission] = await tx
        .insert(missions)
        .values({
          slug: `${interactiveDemoNamespace}${city.slug}-cleanup-practice`,
          issueId: cleanupIssue.id,
          orgId: org.id,
          title: `${places[i][1]} cleanup planning session (Demo)`,
          summary:
            "Try joining and discussing this fictional community activity. Registration is practice only; there is no real meeting or obligation to attend. (Demo)",
          neighbourhood: places[i][1],
          address: `Example meeting point, ${city.name}`,
          lat: cleanupIssue.lat,
          lng: cleanupIssue.lng,
          citySlug: city.slug,
          startsAt: new Date(now.getTime() + (14 + i) * 86400000),
          volunteerGoal: 10,
          photoUrl: `/media/demo-v2/activity-${String(i + 1).padStart(2, "0")}.jpg`,
          demo: true,
          safety:
            "Practice only. Do not travel to this example location. Real cleanups require organiser supervision and a safety assessment.",
          bring: "No equipment needed for this online demonstration.",
          createdAt: now,
        })
        .returning();
      await tx.insert(missionSignups).values({
        missionId: mission.id,
        userId: people[1].userId,
        displayName: people[1].displayName,
      });
      const [thread] = await tx
        .insert(discussionThreads)
        .values({ kind: "mission", ref: mission.slug, missionId: mission.id, locked: false })
        .returning();
      await tx.insert(discussionComments).values({
        threadId: thread.id,
        authorId: people[2].userId,
        body: "Trying the volunteer signup and discussion flow here. This is an online practice activity, not a real event. (Demo)",
      });
    }
    await tx.insert(platformSettings).values({
      key: interactiveDemoSettingKey,
      value: { enabled: true, interactive: true, version: 2, counts: expansionCounts },
      updatedBy: "demo-seed",
    });
    await tx.insert(auditLogs).values({
      actorId: "demo-seed",
      action: "demo.expand",
      target: "demo-v2",
      detail: JSON.stringify(expansionCounts),
    });
    return { inserted: true, counts: expansionCounts };
  });
}
