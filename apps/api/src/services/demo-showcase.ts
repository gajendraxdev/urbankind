import {
  type Database,
  cities,
  profiles,
  organisations,
  organisationMembers,
  media,
  platformSettings,
  auditLogs,
} from "@urbankind/db";
import { starterCities } from "@urbankind/shared";
import { eq, inArray, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { demoEmail } from "./demo-seed.ts";
import { demoNamespace, demoSettingKey } from "./demo-data.ts";
import {
  showcaseNamespace,
  showcaseSettingKey,
  showcaseCounts,
  showcaseNames,
  showcaseGroups,
} from "./showcase-plan.ts";
import { showcaseAssets } from "./showcase-assets.ts";
import { showcasePortraits } from "./showcase-media.ts";
import { seedShowcaseIssues } from "./showcase-issues.ts";
import { seedShowcaseActivity } from "./showcase-activity.ts";
import type { ShowcaseCity, ShowcaseOrg, ShowcasePerson } from "./showcase-types.ts";

const day = 86400000;
function publicId(key: string) {
  const h = createHash("sha256")
    .update(showcaseNamespace + key)
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
const cityWeights = ["mumbai", "pune", "mumbai", "bengaluru", "pune", "mumbai"];
const areas: Record<string, string[]> = {
  mumbai: ["Chembur", "Powai", "Andheri", "Dadar", "Mulund", "Ghatkopar", "Borivali", "Bandra"],
  pune: ["Baner", "Kothrud", "Aundh", "Shivajinagar", "Wakad", "Hadapsar", "Kondhwa", "Warje"],
  bengaluru: [
    "Indiranagar",
    "Jayanagar",
    "Whitefield",
    "Malleshwaram",
    "HSR Layout",
    "JP Nagar",
    "Yelahanka",
    "Basavanagudi",
  ],
  delhi: ["Lajpat Nagar", "Dwarka", "Rohini", "Saket"],
  hyderabad: ["Kondapur", "Begumpet", "Madhapur", "Tarnaka"],
  chennai: ["Adyar", "Velachery", "Anna Nagar", "Mylapore"],
};

/** An explicit, atomic third batch. Existing issues, people and real organisations are never rewritten. */
export async function seedDemoShowcase(
  db: Database,
  email: string,
  options: { uploadRoot: string; assetRoot?: string; now?: Date },
) {
  demoEmail(email, "user", 1);
  const now = options.now ?? new Date();
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid showcase time.");
  let cleanup: (() => Promise<unknown>) | undefined;
  try {
    return await db.transaction(async (tx) => {
      for (const version of [1, 2, 3])
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${`urbankind-demo-v${version}`}))`,
        );
      const [existing] = await tx
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, showcaseSettingKey));
      if (existing) {
        const value = existing.value as {
          version?: number;
          counts?: unknown;
          enrichedOrganisations?: number;
        };
        if (value.version !== 3 || !isDeepStrictEqual(value.counts, showcaseCounts))
          throw new Error("Unknown showcase marker.");
        return {
          inserted: false,
          counts: showcaseCounts,
          enrichedOrganisations: value.enrichedOrganisations ?? 0,
        };
      }
      const [base] = await tx
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, demoSettingKey));
      if (!base || (base.value as { version?: number }).version !== 1)
        throw new Error("The original sample batch is required.");
      const newIds = showcaseNames.map((_, i) => demoEmail(email, "user", 1001 + i));
      const newSlugs = showcaseGroups.map(
        (_, i) => `${showcaseNamespace}organisation-${String(i + 1).padStart(2, "0")}`,
      );
      const collisions = await tx
        .select({ id: profiles.userId })
        .from(profiles)
        .where(inArray(profiles.userId, newIds));
      const orgCollisions = await tx
        .select({ slug: organisations.slug })
        .from(organisations)
        .where(inArray(organisations.slug, newSlugs));
      const [unmarked] = await tx.execute(
        sql`SELECT EXISTS(SELECT 1 FROM issues WHERE slug LIKE ${showcaseNamespace + "%"}) OR EXISTS(SELECT 1 FROM missions WHERE slug LIKE ${showcaseNamespace + "%"}) OR EXISTS(SELECT 1 FROM campaigns WHERE slug LIKE ${showcaseNamespace + "%"}) AS found`,
      );
      if (collisions.length || orgCollisions.length || unmarked.found)
        throw new Error("Showcase identities or content already exist without a valid marker.");
      const oldIds = Array.from({ length: 6 }, (_, i) => demoEmail(email, "org", i + 1)).concat(
        Array.from({ length: 12 }, (_, i) => demoEmail(email, "user", i + 1)),
      );
      const oldPeople = await tx.select().from(profiles).where(inArray(profiles.userId, oldIds));
      if (oldPeople.length !== 18)
        throw new Error("Original sample account identities do not match this base email.");
      const cityData: ShowcaseCity[] = starterCities
        .filter((c) => areas[c.slug])
        .map((c) => ({ ...c, areas: areas[c.slug] }));
      for (const city of starterCities.filter((c) => areas[c.slug]))
        await tx.insert(cities).values(city).onConflictDoNothing();
      const prepared = await showcasePortraits(showcaseAssets.avatars, newIds, options);
      cleanup = prepared.cleanup;
      const newPeople = await tx
        .insert(profiles)
        .values(
          showcaseNames.map((name, i) => {
            const citySlug = cityWeights[i % 6];
            return {
              userId: newIds[i],
              publicId: publicId(newIds[i]),
              displayName: `${name} (Demo)`,
              citySlug,
              neighbourhood: areas[citySlug][i % areas[citySlug].length],
              role: i % 3 === 0 ? "volunteer" : "citizen",
              interests: [
                "Community gardens, environment",
                "Accessibility, public spaces",
                "Waste reduction, volunteering",
                "Resource sharing, neighbourhood care",
              ][i % 4],
              bio: `A fictional neighbour interested in ${["community gardens", "clear walking routes", "waste reduction", "local volunteering", "shared public spaces"][i % 5]}. This illustrated profile is sample content, not a real person or a claim of participation. (Demo)`,
              skills: [
                ["Community outreach", "Photography"],
                ["Gardening", "Volunteer orientation"],
                ["Accessibility awareness", "Documentation"],
                ["Event coordination", "Resource planning"],
              ][i % 4],
              languages:
                citySlug === "bengaluru" ? ["English", "Kannada"] : ["English", "Hindi", "Marathi"],
              availability: (["weekends", "evenings", "flexible"] as const)[i % 3],
              visibility: "public",
              showCommunity: true,
              onboarded: true,
              discussionNotifications: false,
              notificationEmails: false,
              avatarKey: prepared.portraits[i].key,
              avatarSource: "manual",
              createdAt: new Date(now.getTime() - 140 * day + i * 6 * 3600000),
            };
          }),
        )
        .returning();
      await tx.insert(media).values(prepared.portraits.map((p) => ({ ...p, retained: true })));
      const newOrgs = await tx
        .insert(organisations)
        .values(
          showcaseGroups.map((group, i) => {
            const city = cityData.find((c) => c.slug === group[2])!;
            return {
              slug: newSlugs[i],
              name: `${group[0]} (Demo)`,
              kind: group[1],
              summary: `A fictional ${city.name} organisation bringing neighbours together around ${group[3].toLowerCase()}. (Demo)`,
              about: `Our story begins with neighbours imagining more welcoming shared spaces. This fictional showcase explores practical ways a community group could organise around ${group[3].toLowerCase()}.\n\nOur mission is to connect skills, time and resources through clear plans, accessible participation and visible progress. Example activities include garden stewardship, volunteer orientation and neighbourhood planning.\n\nThis is an illustrative organisation, not a registered or verified real-world entity. Its activities, people and photos are examples, not claims of actual services or impact. (Demo)`,
              focus: group[3],
              neighbourhood: group[4],
              city: city.name,
              citySlug: city.slug,
              ownerId: newIds[i],
              demo: true,
              verified: false,
              verificationStatus: "unverified",
              coverUrl: showcaseAssets.covers[i],
              logoUrl: showcaseAssets.logos[i],
              serviceAreas: [city.slug],
              languages:
                city.slug === "bengaluru"
                  ? ["English", "Kannada"]
                  : ["English", "Hindi", "Marathi"],
              foundingYear: 2015 + (i % 9),
              createdAt: new Date(now.getTime() - 100 * day + i * 12 * 3600000),
            };
          }),
        )
        .returning();
      for (const [i, org] of newOrgs.entries())
        await tx.insert(organisationMembers).values([
          { orgId: org.id, userId: newIds[i], role: "owner" },
          { orgId: org.id, userId: newIds[10 + 2 * i], role: "admin" },
          { orgId: org.id, userId: newIds[11 + 2 * i], role: "member" },
        ]);
      const oldOrgs = await tx
        .select()
        .from(organisations)
        .where(
          inArray(
            organisations.slug,
            starterCities.slice(0, 6).map((c) => `${demoNamespace}${c.slug}-organisation`),
          ),
        )
        .for("update");
      const eligibleOld = oldOrgs.filter(
        (o) =>
          o.demo &&
          o.kind !== "government" &&
          cityData.some((city) => city.slug === o.citySlug) &&
          oldIds.slice(0, 6).includes(o.ownerId ?? ""),
      );
      let enrichedOrganisations = 0;
      for (const [i, org] of eligibleOld.entries()) {
        if (
          ["/media/park.jpg", "/media/cleanup.jpg", "/media/footpath.jpg"].includes(org.coverUrl)
        ) {
          await tx
            .update(organisations)
            .set({
              coverUrl: showcaseAssets.covers[10 + i],
              profileRevision: org.profileRevision + 1,
            })
            .where(eq(organisations.id, org.id));
          enrichedOrganisations++;
        }
        const members = await tx
          .insert(organisationMembers)
          .values(
            Array.from({ length: 3 }, (_, j) => ({
              orgId: org.id,
              userId: newIds[30 + 3 * i + j],
              role: j === 0 ? "admin" : "member",
            })),
          )
          .onConflictDoNothing()
          .returning({ userId: organisationMembers.userId });
        if (members.length)
          await tx
            .update(organisations)
            .set({ teamRevision: sql`${organisations.teamRevision}+1` })
            .where(eq(organisations.id, org.id));
      }
      const people: ShowcasePerson[] = [...newPeople, ...oldPeople].map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        citySlug: p.citySlug,
        createdAt: p.createdAt,
      }));
      const orgs: ShowcaseOrg[] = [...newOrgs, ...eligibleOld].map((o) => {
        const city = starterCities.find((c) => c.slug === o.citySlug)!;
        return {
          id: o.id,
          slug: o.slug,
          name: o.name,
          ownerId: o.ownerId!,
          kind: o.kind,
          citySlug: o.citySlug,
          cityName: city.name,
          lat: city.lat,
          lng: city.lng,
          createdAt: o.createdAt,
        };
      });
      const context = {
        namespace: showcaseNamespace,
        now,
        people,
        orgs,
        cities: cityData,
        assets: showcaseAssets,
      };
      const reports = await seedShowcaseIssues(tx, context);
      const activity = await seedShowcaseActivity(tx, context, reports);
      for (const key of Object.keys(activity) as (keyof typeof activity)[])
        if (activity[key] !== showcaseCounts[key])
          throw new Error(`Showcase count mismatch: ${key}`);
      if (reports.length !== showcaseCounts.reports)
        throw new Error("Showcase report count mismatch.");
      await tx.insert(platformSettings).values({
        key: showcaseSettingKey,
        value: { version: 3, counts: showcaseCounts, enrichedOrganisations },
        updatedBy: "demo-seed",
      });
      await tx.insert(auditLogs).values({
        actorId: "demo-seed",
        action: "demo.showcase",
        target: "demo-v3",
        detail: JSON.stringify({ counts: showcaseCounts, enrichedOrganisations }),
      });
      return { inserted: true, counts: showcaseCounts, enrichedOrganisations };
    });
  } catch (error) {
    if (cleanup) await cleanup();
    throw error;
  }
}
