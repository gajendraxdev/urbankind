import {
  type Database,
  cities,
  profiles,
  organisations,
  organisationMembers,
  issues,
  issueEvents,
  confirmations,
  missions,
  missionSignups,
  campaigns,
  campaignItems,
  contributions,
  resourceRequests,
  posts,
  discussionThreads,
  discussionComments,
  platformSettings,
  auditLogs,
} from "@urbankind/db";
import { starterCities } from "@urbankind/shared";
import { eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { z } from "zod";
import { demoNamespace, demoSettingKey } from "./demo-data.ts";

const names = [
  "Aditi Rao",
  "Kabir Mehta",
  "Sana Kapoor",
  "Arjun Nair",
  "Meera Shah",
  "Rohan Iyer",
  "Tara Kulkarni",
  "Ishaan Sen",
  "Zoya Ahmed",
  "Dev Malhotra",
  "Nisha Menon",
  "Vihaan Das",
  "Ananya Joshi",
  "Rehan Khan",
  "Kavya Reddy",
  "Neil Desai",
  "Pooja Sethi",
  "Aarav Bose",
];
const groups = [
  ["Canopy Neighbourhood Collective", "collective", "Community gardens", "park.jpg"],
  ["Shoreline Care Foundation", "ngo", "Clean public spaces", "cleanup.jpg"],
  ["OpenPath Community Trust", "trust", "Inclusive neighbourhoods", "footpath.jpg"],
  ["Little Earth Circle", "collective", "Neighbourhood environment", "park.jpg"],
  ["Common Ground Initiative", "ngo", "Community volunteering", "cleanup.jpg"],
  ["Everyday Kindness Trust", "trust", "Shared public spaces", "park.jpg"],
] as const;
const areas = [
  "Neighbourhood garden",
  "Community park",
  "Market lane",
  "Garden entrance",
  "Local square",
  "Community garden",
];
const commentTexts = [
  "Thanks for explaining the meeting point. I would bring reusable gloves for a cleanup like this.",
  "The before-and-after examples make the process easier to understand. This is a useful community workflow.",
  "It would help to separate reusable materials and keep the walking route clear during the activity.",
  "A short orientation for first-time volunteers would be useful before starting the morning session.",
  "Sharing the equipment list in advance helps neighbours decide how they could contribute.",
  "Please keep an accessible route open around the activity area so everyone can take part.",
];
const counts = {
  cities: 6,
  organisations: 6,
  profiles: 18,
  reports: 12,
  missions: 6,
  campaigns: 3,
  contributions: 6,
  resourceRequests: 6,
  updates: 6,
  comments: 18,
  signups: 6,
};
function publicId(key: string) {
  const hex = createHash("sha256").update(key).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
export function demoEmail(base: string, role: "org" | "user", index: number) {
  const checked = z.email().parse(base);
  const [local, domain] = checked.toLowerCase().split("@");
  if (local.includes("+")) throw new Error("Use the base email without a plus tag.");
  return `${local}+${role}-demo-${String(index).padStart(2, "0")}@${domain}`;
}

/** One small, atomic, versioned dataset. Never creates sessions or login codes. */
export async function seedDemoData(db: Database, email: string, now = new Date()) {
  demoEmail(email, "user", 1);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('urbankind-demo-v1'))`);
    const [existing] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, demoSettingKey));
    if (existing) {
      const value = existing.value as { version?: number; counts?: typeof counts };
      if (value.version !== 1 || !value.counts) throw new Error("Unknown demo dataset marker.");
      return { inserted: false, counts: value.counts };
    }
    const createdAt = new Date(now.getTime() - 3 * 86400000);
    for (const [i, group] of groups.entries()) {
      const city = starterCities[i];
      await tx.insert(cities).values(city).onConflictDoNothing();
      const owner = demoEmail(email, "org", i + 1);
      const neighbours = [demoEmail(email, "user", i * 2 + 1), demoEmail(email, "user", i * 2 + 2)];
      const people = [owner, ...neighbours];
      await tx.insert(profiles).values(
        people.map((userId, j) => ({
          userId,
          publicId: publicId(userId),
          displayName: `${names[i * 3 + j]} (Demo)`,
          citySlug: city.slug,
          neighbourhood: areas[i],
          role: j === 1 ? "volunteer" : "citizen",
          interests: "Environment, public spaces, community volunteering",
          onboarded: true,
          visibility: "public",
          showCommunity: true,
          discussionNotifications: false,
          bio: `Fictional ${j === 0 ? "organisation coordinator" : j === 1 ? "volunteer" : "community supporter"} used to demonstrate UrbanKind. No real-world participation is claimed. (Demo)`,
          skills: j === 1 ? ["Gardening", "Event coordination"] : ["Community outreach"],
          languages: ["English", "Hindi"],
          availability: "weekends",
          createdAt,
        })),
      );
      const [org] = await tx
        .insert(organisations)
        .values({
          slug: `${demoNamespace}${city.slug}-organisation`,
          name: `${group[0]} (Demo)`,
          kind: group[1],
          summary: `A fictional ${city.name} group illustrating ${group[2].toLowerCase()}. (Demo)`,
          about:
            "This is a fictional organisation, not a registered or verified real-world entity. Its people, activities and photographs are illustrative demo content.",
          focus: group[2],
          neighbourhood: areas[i],
          city: city.name,
          citySlug: city.slug,
          ownerId: owner,
          demo: true,
          verified: false,
          verificationStatus: "demo",
          coverUrl: `/media/${group[3]}`,
          serviceAreas: [city.slug],
          languages: ["English", "Hindi"],
          createdAt,
        })
        .returning();
      await tx.insert(organisationMembers).values({ orgId: org.id, userId: owner, role: "owner" });
      const reports = await tx
        .insert(issues)
        .values(
          [0, 1].map((j) => ({
            slug: `${demoNamespace}${city.slug}-report-${j + 1}`,
            title:
              j === 0
                ? `Care for the neighbourhood garden in ${city.name}`
                : `Litter near a shared walkway in ${city.name}`,
            summary:
              "An illustrative community report showing how neighbours can describe a place that needs care. The location and photo are examples, not evidence of an actual incident. (Demo)",
            category: j === 0 ? "parks" : "waste",
            severity: "low",
            status: j === 0 ? "action_planned" : "reported",
            neighbourhood: areas[i],
            address: `Illustrative meeting area, ${city.name}`,
            lat: city.lat + (j + 1) * 0.002,
            lng: city.lng + (j + 1) * 0.002,
            citySlug: city.slug,
            photoUrl: `/media/${j === 0 ? "park-litter.jpg" : "bags.jpg"}`,
            reporterName: `${names[i * 3 + 1]} (Demo)`,
            reporterId: neighbours[0],
            orgId: j === 0 ? org.id : null,
            demo: true,
            publicationStatus: "published",
            createdAt,
          })),
        )
        .returning();
      await tx
        .insert(confirmations)
        .values(reports.map((issue) => ({ issueId: issue.id, userId: neighbours[1], createdAt })));
      await tx.insert(issueEvents).values(
        reports.map((issue) => ({
          issueId: issue.id,
          label: "Demo report",
          detail: "Illustrative history only; no real incident was submitted. (Demo)",
          happenedAt: createdAt,
        })),
      );
      const [mission] = await tx
        .insert(missions)
        .values({
          slug: `${demoNamespace}${city.slug}-morning`,
          issueId: reports[0].id,
          orgId: org.id,
          title: `Neighbourhood garden morning in ${city.name} (Demo)`,
          summary:
            "An example volunteer event showing the meeting point, materials and participation process. This event is fictional and does not accept registrations. (Demo)",
          neighbourhood: areas[i],
          address: `Illustrative garden meeting point, ${city.name}`,
          lat: reports[0].lat,
          lng: reports[0].lng,
          startsAt: new Date(now.getTime() + (i + 7) * 86400000),
          volunteerGoal: 8,
          photoUrl: "/media/cleanup.jpg",
          demo: true,
          safety:
            "Illustrative event only. Real events should have organiser supervision, accessible routes and suitable protective equipment.",
          bring: "Example kit: reusable gloves, drinking water and a hat.",
          citySlug: city.slug,
          createdAt,
        })
        .returning();
      await tx.insert(missionSignups).values({
        missionId: mission.id,
        userId: neighbours[0],
        displayName: `${names[i * 3 + 1]} (Demo)`,
        createdAt,
      });
      await tx.insert(resourceRequests).values({
        orgId: org.id,
        missionId: mission.id,
        citySlug: city.slug,
        kind: i % 2 ? "skills" : "resources",
        title: `${i % 2 ? "Volunteer orientation support" : "Reusable cleanup gloves"} (Demo)`,
        description:
          "A fictional request demonstrating how organisations can ask for materials or skills. No real resources are being requested. (Demo)",
        quantity: i % 2 ? 2 : 8,
        unit: i % 2 ? "hours" : "pairs",
        createdAt,
      });
      const [post] = await tx
        .insert(posts)
        .values({
          orgId: org.id,
          authorId: owner,
          citySlug: city.slug,
          photoUrl: "cleanup.jpg",
          createdAt,
          body: "Here is an example of a community update: the organiser shares the plan, preparation checklist and ways neighbours could help. This is fictional activity with illustrative photography. (Demo)",
        })
        .returning();
      const targets = [
        ...reports.map((issue) => ({ kind: "issue", ref: issue.slug, issueId: issue.id })),
        { kind: "post", ref: String(post.id), postId: post.id },
      ];
      for (const [j, target] of targets.entries()) {
        const [thread] = await tx
          .insert(discussionThreads)
          .values({ ...target, locked: true })
          .returning();
        await tx.insert(discussionComments).values({
          threadId: thread.id,
          authorId: neighbours[j % 2],
          body: `${commentTexts[(i + j) % commentTexts.length]} (Demo)`,
          createdAt,
        });
      }
      if (i < 3) {
        const [campaign] = await tx
          .insert(campaigns)
          .values({
            slug: `${demoNamespace}${city.slug}-kit`,
            missionId: mission.id,
            orgId: org.id,
            title: `Community activity kit in ${city.name} (Demo)`,
            summary:
              "A fictional budget and contribution ledger. No money is collected or transferred. (Demo)",
            targetInr: 4000,
            simulated: true,
            createdAt,
          })
          .returning();
        await tx.insert(campaignItems).values([
          {
            campaignId: campaign.id,
            label: "Reusable gloves (Demo)",
            estimateInr: 1500,
            sortOrder: 0,
          },
          {
            campaignId: campaign.id,
            label: "Bags and garden supplies (Demo)",
            estimateInr: 2500,
            sortOrder: 1,
          },
        ]);
        await tx.insert(contributions).values(
          neighbours.map((userId, j) => ({
            campaignId: campaign.id,
            userId,
            displayName: `${names[i * 3 + j + 1]} (Demo)`,
            amountInr: j === 0 ? 500 : 750,
            kind: "money",
            simulated: true,
            createdAt,
          })),
        );
      }
    }
    await tx.insert(platformSettings).values({
      key: demoSettingKey,
      value: { enabled: true, version: 1, counts },
      updatedBy: "demo-seed",
    });
    await tx.insert(auditLogs).values({
      actorId: "demo-seed",
      action: "demo.seed",
      target: "demo-v1",
      detail: JSON.stringify(counts),
    });
    return { inserted: true, counts };
  });
}
