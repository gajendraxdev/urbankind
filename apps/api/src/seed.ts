import {
  campaignItems,
  campaigns,
  contributions,
  createDb,
  databaseUrl,
  issueEvents,
  issues,
  missions,
  organisations,
} from "@urbankind/db";
import { eq } from "drizzle-orm";

const db = createDb(databaseUrl());

const existing = await db
  .select({ slug: organisations.slug })
  .from(organisations)
  .where(eq(organisations.slug, "greenpath-trust"))
  .limit(1);
if (existing.length) {
  console.log("Pilot data is already present.");
  process.exit(0);
}

const [greenpath, access, jal] = await db
  .insert(organisations)
  .values([
    {
      slug: "greenpath-trust",
      name: "GreenPath Trust",
      kind: "trust",
      summary: "Parks, waste piles, and small restoration a neighbourhood can do safely.",
      about:
        "GreenPath adopts community work in Saras Baug. Road and electrical repairs stay with the ward.",
      focus: "Parks and waste",
      neighbourhood: "Saras Baug",
      verified: false,
      verificationStatus: "demo",
      demo: true,
      coverUrl: "/media/park.jpg",
    },
    {
      slug: "access-pune",
      name: "Access Pune",
      kind: "collective",
      summary: "Records missing kerb ramps and blocked footpaths, then files the evidence.",
      about: "Access Pune maps barriers. Construction of a ramp belongs to the ward.",
      focus: "Footpaths and access",
      neighbourhood: "Shivajinagar",
      verified: false,
      verificationStatus: "demo",
      demo: true,
      coverUrl: "/media/footpath.jpg",
    },
    {
      slug: "jal-seva",
      name: "Jal Seva Collective",
      kind: "ngo",
      summary: "Logs where rainwater stands and where supply lines leak.",
      about: "Jal Seva records flooding and leaks. People should not wade or open a line.",
      focus: "Water and flooding",
      neighbourhood: "Hadapsar",
      verified: false,
      verificationStatus: "demo",
      demo: true,
      coverUrl: "/media/flood.jpg",
    },
  ])
  .returning();

if (!greenpath || !access || !jal) throw new Error("Organisations were not inserted.");

const issueRows = await db
  .insert(issues)
  .values([
    {
      slug: "saras-baug-litter",
      title: "Litter along the Saras Baug promenade",
      summary:
        "Bags and food waste collect on the west promenade every evening. The lawn further in is still in use. Collecting the pile is safe community work.",
      category: "parks",
      severity: "medium",
      status: "in_progress",
      neighbourhood: "Saras Baug",
      address: "West promenade, Saras Baug",
      lat: 18.5018,
      lng: 73.8534,
      photoUrl: "/media/park-litter.jpg",
      reporterName: "Meera Kulkarni",
      demo: true,
      publicationStatus: "published",
      baseConfirms: 48,
      orgId: greenpath.id,
      riskNote: null,
      createdAt: new Date("2026-11-02T08:00:00Z"),
    },
    {
      slug: "fc-road-pothole",
      title: "Pothole cluster on FC Road",
      summary:
        "A broken patch outside the Good Luck junction throws two-wheelers. Filling it is road-department work. The count here is so the ward can see how many people are hitting it.",
      category: "roads",
      severity: "high",
      status: "community_verified",
      neighbourhood: "FC Road",
      address: "Good Luck junction, FC Road",
      lat: 18.5289,
      lng: 73.8418,
      photoUrl: "/media/pothole.jpg",
      reporterName: "Aditya Joshi",
      demo: true,
      publicationStatus: "published",
      baseConfirms: 36,
      riskNote: "Do not fill a carriageway. This is a report for the municipal road crew.",
      createdAt: new Date("2026-10-28T09:00:00Z"),
    },
    {
      slug: "hadapsar-water",
      title: "Sheet flow on the Hadapsar service road",
      summary:
        "Rainwater stands across the service road after a short shower. Do not wade. This is a drainage report.",
      category: "flooding",
      severity: "high",
      status: "reported",
      neighbourhood: "Hadapsar",
      address: "Hadapsar service road",
      lat: 18.5089,
      lng: 73.9262,
      photoUrl: "/media/flood.jpg",
      reporterName: "Farzana Shaikh",
      demo: true,
      publicationStatus: "published",
      baseConfirms: 22,
      orgId: jal.id,
      riskNote: "Do not wade. This is a drainage report, not a volunteer job.",
      createdAt: new Date("2026-11-08T11:00:00Z"),
    },
    {
      slug: "paud-road-dark",
      title: "Dark stretch on Paud Road",
      summary:
        "A stretch of Paud Road in Kothrud is unlit after dusk. Do not attempt an electrical repair.",
      category: "lighting",
      severity: "medium",
      status: "under_review",
      neighbourhood: "Kothrud",
      address: "Paud Road, Kothrud",
      lat: 18.5074,
      lng: 73.8077,
      photoUrl: "/media/dark.jpg",
      reporterName: "Rohan Deshpande",
      demo: true,
      publicationStatus: "published",
      baseConfirms: 17,
      riskNote: "Do not attempt electrical repair. Stay on the lit side of the road.",
      createdAt: new Date("2026-11-04T18:30:00Z"),
    },
    {
      slug: "shivaji-ramp",
      title: "No kerb ramp at the clinic footpath",
      summary:
        "The clinic footpath in Shivajinagar ends in a kerb with no ramp. Record the barrier. Construction belongs to the ward.",
      category: "access",
      severity: "medium",
      status: "action_planned",
      neighbourhood: "Shivajinagar",
      address: "Clinic footpath, Shivajinagar",
      lat: 18.5306,
      lng: 73.8512,
      photoUrl: "/media/footpath.jpg",
      reporterName: "Anjali Pawar",
      demo: true,
      publicationStatus: "published",
      baseConfirms: 29,
      orgId: access.id,
      riskNote: "Record the barrier and request the change. Construction belongs to the ward.",
      createdAt: new Date("2026-10-22T10:00:00Z"),
    },
    {
      slug: "camp-market-waste",
      title: "Market lane waste, now cleared",
      summary:
        "Waste bags blocked the Camp market lane. The lane was cleared and the record was checked.",
      category: "waste",
      severity: "medium",
      status: "verified_resolved",
      neighbourhood: "Camp",
      address: "Camp market lane",
      lat: 18.5136,
      lng: 73.8784,
      photoUrl: "/media/bags.jpg",
      afterPhotoUrl: "/media/bins.jpg",
      reporterName: "Yusuf Khan",
      demo: true,
      publicationStatus: "published",
      baseConfirms: 41,
      orgId: greenpath.id,
      createdAt: new Date("2026-10-04T07:00:00Z"),
    },
  ])
  .returning();

const bySlug = Object.fromEntries(issueRows.map((row) => [row.slug, row]));
const litter = bySlug["saras-baug-litter"];
const ramp = bySlug["shivaji-ramp"];
const camp = bySlug["camp-market-waste"];
if (!litter || !ramp || !camp) throw new Error("Issues were not inserted.");

await db.insert(issueEvents).values([
  {
    issueId: litter.id,
    label: "Reported",
    detail: "Filed on the Pune pilot desk.",
    happenedAt: new Date("2026-11-02T08:00:00Z"),
  },
  {
    issueId: litter.id,
    label: "Adopted",
    detail: "GreenPath Trust adopted the community work.",
    happenedAt: new Date("2026-11-06T09:00:00Z"),
  },
  {
    issueId: camp.id,
    label: "Reported",
    detail: "Filed on the Pune pilot desk.",
    happenedAt: new Date("2026-10-04T07:00:00Z"),
  },
  {
    issueId: camp.id,
    label: "Resolved",
    detail: "The lane was cleared and the record was checked.",
    happenedAt: new Date("2026-10-19T12:00:00Z"),
  },
]);

const [restoration, walk] = await db
  .insert(missions)
  .values([
    {
      slug: "saras-baug-restoration",
      issueId: litter.id,
      orgId: greenpath.id,
      title: "Sunday restoration at Saras Baug",
      summary: "A morning to bag the promenade litter and plant the bare edge. No road work.",
      neighbourhood: "Saras Baug",
      address: "West promenade, Saras Baug",
      lat: 18.5018,
      lng: 73.8534,
      startsAt: new Date("2026-12-06T07:30:00Z"),
      volunteerGoal: 40,
      demo: true,
      baseVolunteers: 27,
      photoUrl: "/media/cleanup.jpg",
      safety: "Stay on the promenade. Do not enter the water.",
      bring: "Gloves and a bottle of water.",
    },
    {
      slug: "shivaji-access-walk",
      issueId: ramp.id,
      orgId: access.id,
      title: "Footpath mapping walk",
      summary: "Walk the clinic footpath and record barriers. Do not build a ramp.",
      neighbourhood: "Shivajinagar",
      address: "Clinic footpath, Shivajinagar",
      lat: 18.5306,
      lng: 73.8512,
      startsAt: new Date("2026-12-12T08:00:00Z"),
      volunteerGoal: 16,
      demo: true,
      baseVolunteers: 9,
      photoUrl: "/media/footpath.jpg",
      safety: "Stay on the footpath. Construction belongs to the ward.",
      bring: "A notebook or a phone.",
    },
  ])
  .returning();

if (!restoration || !walk) throw new Error("Missions were not inserted.");

const [campaign] = await db
  .insert(campaigns)
  .values({
    slug: "saras-baug-kit",
    missionId: restoration.id,
    orgId: greenpath.id,
    title: "Tools for the Saras Baug morning",
    summary:
      "Gloves, a short haul to the transfer point, and plants for the bare edge. The figures below are a demonstration ledger. No money moves.",
    targetInr: 12000,
    simulated: true,
  })
  .returning();

if (!campaign) throw new Error("Campaign was not inserted.");

await db.insert(campaignItems).values([
  { campaignId: campaign.id, label: "Cleaning equipment", estimateInr: 4000, sortOrder: 1 },
  {
    campaignId: campaign.id,
    label: "Waste collection and transport",
    estimateInr: 3500,
    sortOrder: 2,
  },
  { campaignId: campaign.id, label: "Protective equipment", estimateInr: 2500, sortOrder: 3 },
  { campaignId: campaign.id, label: "Plants and restoration", estimateInr: 2000, sortOrder: 4 },
]);

await db.insert(contributions).values([
  {
    campaignId: campaign.id,
    displayName: "Meera K.",
    amountInr: 1400,
    kind: "money",
    simulated: true,
    createdAt: new Date("2026-11-18T10:00:00Z"),
  },
  {
    campaignId: campaign.id,
    displayName: "Deccan Provisions",
    amountInr: 2500,
    kind: "money",
    simulated: true,
    createdAt: new Date("2026-11-16T10:00:00Z"),
  },
  {
    campaignId: campaign.id,
    displayName: "Kabir S.",
    amountInr: 2000,
    kind: "money",
    simulated: true,
    createdAt: new Date("2026-11-14T10:00:00Z"),
  },
  {
    campaignId: campaign.id,
    displayName: "Priya N.",
    amountInr: 1500,
    kind: "money",
    simulated: true,
    createdAt: new Date("2026-11-13T10:00:00Z"),
  },
]);

console.log("Pune pilot data inserted.");
process.exit(0);
