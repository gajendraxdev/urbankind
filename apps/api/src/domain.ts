import type { Database } from "@urbankind/db";
import {
  categories,
  categoryLabels,
  kindLabels,
  severities,
  statusLabels,
  statuses,
  visibleLinks,
  type Category,
  type Severity,
  type Status,
} from "@urbankind/shared";
import { sql, type SQL } from "drizzle-orm";
import { badRequest } from "./errors.ts";
import { interactiveDemo } from "./services/demo-data.ts";

const categorySet = new Set<string>(categories);
const statusSet = new Set<string>(statuses);
const severitySet = new Set<string>(severities);

export function clean(value: unknown, max = 240) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function slugify(value: string) {
  const base = clean(value, 80)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return base || "report";
}

export function slugOk(value: unknown): value is string {
  return (
    typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80
  );
}

export function coord(value: unknown) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function wholeRupees(value: unknown) {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^[0-9]+$/.test(value)) return Number(value);
  return null;
}

export function toIso(value: unknown) {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function knownCategory(value: string): value is Category {
  return categorySet.has(value);
}

export function knownSeverity(value: string): value is Severity {
  return severitySet.has(value);
}

const RISK: Partial<Record<Category, string>> = {
  roads: "Do not fill a carriageway. This is a report for the municipal road crew.",
  flooding: "Do not wade. This is a drainage report, not a volunteer job.",
  lighting: "Do not attempt electrical repair. Stay on the lit side of the road.",
  water: "Do not open a line or a drain. The record is for the ward office.",
  access: "Record the barrier and request the change. Construction belongs to the ward.",
  safety: "Do not intervene in person. The point of the report is the location.",
};

const TITLES: Record<Category, string> = {
  roads: "Damaged road surface",
  flooding: "Water standing on the road",
  lighting: "Streetlights out",
  access: "A barrier on the footpath",
  waste: "Waste collecting in public",
  parks: "A park that needs care",
  water: "A water or sewage problem",
  pollution: "Pollution at this spot",
  noise: "Disruptive noise in the neighbourhood",
  sanitation: "A sanitation problem",
  traffic: "A junction that is hard to cross",
  safety: "A place that feels unsafe",
  other: "Something the ward should see",
};

const RULES: { category: Category; severity: Severity; words: string[] }[] = [
  {
    category: "roads",
    severity: "high",
    words: ["pothole", "carriageway", "asphalt", "crater", "road surface", "speed breaker"],
  },
  {
    category: "flooding",
    severity: "high",
    words: ["waterlog", "flood", "standing water", "inundat", "sheet flow", "submerged"],
  },
  {
    category: "lighting",
    severity: "medium",
    words: [
      "streetlight",
      "street light",
      "lamp post",
      "dark stretch",
      "no light",
      "outage",
      "unlit",
    ],
  },
  {
    category: "access",
    severity: "medium",
    words: ["wheelchair", "kerb", "curb", "ramp", "footpath", "sidewalk", "barrier", "steps"],
  },
  {
    category: "waste",
    severity: "medium",
    words: ["garbage", "rubbish", "dump", "trash", "litter", "waste", "bags of"],
  },
  {
    category: "parks",
    severity: "medium",
    words: ["park", "garden", "promenade", "lawn", "lake edge", "playground"],
  },
  {
    category: "water",
    severity: "medium",
    words: ["leak", "pipeline", "tap ", "sewage", "overflow", "supply line"],
  },
  {
    category: "pollution",
    severity: "medium",
    words: ["smoke", "burning", "smell", "air quality", "dust cloud"],
  },
  {
    category: "sanitation",
    severity: "medium",
    words: ["toilet", "open drain", "stagnant", "public toilet"],
  },
  {
    category: "noise",
    severity: "medium",
    words: ["noise", "loud music", "loudspeaker", "honking"],
  },
  {
    category: "traffic",
    severity: "low",
    words: ["signal", "junction", "parking", "jam", "crossing"],
  },
  {
    category: "safety",
    severity: "high",
    words: ["unsafe", "assault", "harassment", "theft", "dark corner"],
  },
];

export function riskFor(category: string) {
  return RISK[category as Category] ?? null;
}

export function classify(text: string) {
  const raw = clean(text, 600);
  const lower = raw.toLowerCase();
  const hits = RULES.filter((rule) => rule.words.some((word) => lower.includes(word)));
  let category: Category = "other";
  let severity: Severity = "medium";
  if (hits.length) {
    const park = hits.find((rule) => rule.category === "parks");
    const waste = hits.find((rule) => rule.category === "waste");
    const chosen = park && waste ? park : hits[0];
    category = chosen?.category ?? "other";
    severity = chosen?.severity ?? "medium";
    if (park && waste) category = "parks";
  }
  const sentence = (raw.split(/[.!?]\s/)[0] || raw).replace(/[.!?]+$/, "");
  const clipped = sentence.length <= 64 ? sentence : sentence.slice(0, 64).replace(/\s+\S*$/, "");
  return {
    source: "description" as const,
    category,
    severity,
    title: clipped.length >= 8 ? clipped : TITLES[category],
    riskNote: riskFor(category),
    note: "Read from the description. This is not a photo model.",
  };
}

export function photoPath(value: unknown) {
  if (!value || typeof value !== "string") return null;
  if (value.startsWith("/")) return value;
  return "/media/" + value;
}

const EARTH_M = 6371000;
export const NEAR_M = 450;

export function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r1 = (lat1 * Math.PI) / 180;
  const r2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r1) * Math.cos(r2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function box(lat: number, lng: number, meters = NEAR_M + 80) {
  const dLat = meters / 111320;
  const dLng = meters / (111320 * Math.cos((lat * Math.PI) / 180));
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}

export async function query<T extends Record<string, unknown>>(
  db: Pick<Database, "execute">,
  statement: SQL,
) {
  const result = await db.execute(statement);
  return [...result] as T[];
}

const issueFrom = sql`
SELECT i.slug, i.title, i.summary, i.category, i.severity, i.status,
       i.neighbourhood, i.address, i.lat, i.lng,
       i.photo_url, i.after_photo_url, i.reporter_name, i.risk_note, i.created_at, i.city_slug, i.demo, i.analysis_status, i.analysis, i.completion_note,
       i.publication_status, ${interactiveDemo("i")} AS demo_interactive, i.base_confirms + COALESCE(c.confirms, 0) AS confirms,
       o.slug AS org_slug, o.name AS org_name
FROM issues i
LEFT JOIN organisations o ON o.id = i.org_id
LEFT JOIN (
  SELECT issue_id, COUNT(*)::int AS confirms
  FROM confirmations
  GROUP BY issue_id
) c ON c.issue_id = i.id
`;

const missionFrom = sql`
SELECT m.slug, m.title, m.summary, m.neighbourhood, m.address, m.revision,m.outcome_note,m.completion_photo,
       m.lat, m.lng, m.starts_at, m.volunteer_goal,
       m.base_volunteers + COALESCE(s.signups, 0) AS volunteers,
       m.photo_url, m.safety, m.bring, m.city_slug, m.status, m.demo, ${interactiveDemo("m")} AS demo_interactive,
       o.slug AS org_slug, o.name AS org_name, o.kind AS org_kind,
       i.slug AS issue_slug, i.title AS issue_title,
       c.campaigns
FROM missions m
JOIN organisations o ON o.id = m.org_id
LEFT JOIN issues i ON i.id = m.issue_id AND i.publication_status='published'
LEFT JOIN LATERAL (
  SELECT COALESCE(jsonb_agg(jsonb_build_object('slug',slug,'title',title,'simulated',simulated)
    ORDER BY created_at DESC,id DESC),'[]'::jsonb) AS campaigns
  FROM campaigns WHERE mission_id=m.id
) c ON true
LEFT JOIN (
  SELECT mission_id, COUNT(*)::int AS signups
  FROM mission_signups
  GROUP BY mission_id
) s ON s.mission_id = m.id
`;

type IssueRow = Record<string, unknown>;

export function issueFromRow(row: IssueRow) {
  const category = String(row.category);
  const status = String(row.status);
  return {
    slug: String(row.slug),
    title: String(row.title),
    summary: String(row.summary),
    category,
    categoryLabel: categoryLabels[category as Category] ?? category,
    severity: String(row.severity),
    status,
    statusLabel: statusLabels[status as Status] ?? status,
    neighbourhood: String(row.neighbourhood),
    address: String(row.address),
    lat: Number(row.lat),
    lng: Number(row.lng),
    photo: photoPath(row.photo_url),
    afterPhoto: photoPath(row.after_photo_url),
    reporter: String(row.reporter_name),
    riskNote: row.risk_note ? String(row.risk_note) : null,
    confirms: Number(row.confirms) || 0,
    org: row.org_slug ? { slug: String(row.org_slug), name: String(row.org_name) } : null,
    createdAt: toIso(row.created_at),
    meters: row.meters == null ? undefined : Number(row.meters),
    city: String(row.city_slug),
    demo: row.demo === true,
    analysisStatus: String(row.analysis_status),
    demoInteractive: row.demo_interactive === true,
    publicationStatus: String(row.publication_status),
    analysis: row.analysis ?? null,
    completionNote: row.completion_note ?? null,
  };
}

export function missionFromRow(row: IssueRow) {
  const kind = String(row.org_kind);
  const campaigns = (Array.isArray(row.campaigns) ? row.campaigns : []).map((campaign) => ({
    slug: String(campaign.slug),
    title: String(campaign.title),
    simulated: campaign.simulated !== false,
  }));
  return {
    revision: Number(row.revision),
    outcomeNote: row.outcome_note ?? null,
    completionPhoto: photoPath(row.completion_photo),
    slug: String(row.slug),
    title: String(row.title),
    summary: String(row.summary),
    neighbourhood: String(row.neighbourhood),
    address: String(row.address),
    lat: Number(row.lat),
    lng: Number(row.lng),
    startsAt: toIso(row.starts_at),
    goal: Number(row.volunteer_goal) || 0,
    volunteers: Number(row.volunteers) || 0,
    photo: photoPath(row.photo_url),
    safety: String(row.safety),
    bring: String(row.bring),
    org: {
      slug: String(row.org_slug),
      name: String(row.org_name),
      kind,
      kindLabel: kindLabels[kind as keyof typeof kindLabels] ?? kind,
    },
    issue: row.issue_slug ? { slug: String(row.issue_slug), title: String(row.issue_title) } : null,
    campaigns,
    campaign: campaigns[0] ?? null,
    city: String(row.city_slug),
    status: String(row.status),
    demo: row.demo === true,
    demoInteractive: row.demo_interactive === true,
  };
}

export function orgFromRow(row: IssueRow) {
  return organisationRecord(row, false);
}
export function orgWithMemberLinks(row: IssueRow) {
  return organisationRecord(row, true);
}
function organisationRecord(row: IssueRow, includeMemberLinks: boolean) {
  const kind = String(row.kind);
  return {
    slug: String(row.slug),
    name: String(row.name),
    kind,
    kindLabel: kindLabels[kind as keyof typeof kindLabels] ?? kind,
    summary: String(row.summary),
    about: String(row.about),
    focus: String(row.focus),
    neighbourhood: String(row.neighbourhood),
    city: String(row.city),
    verified: row.verified === true,
    cover: photoPath(row.cover_url),
    website: row.website ? String(row.website) : null,
    logo: row.logo_url ? `/media/${String(row.logo_url)}` : null,
    serviceAreas: Array.isArray(row.service_areas) ? row.service_areas : [],
    languages: Array.isArray(row.languages) ? row.languages : [],
    foundingYear: row.founding_year ? Number(row.founding_year) : null,
    contactEmail: row.contact_email ? String(row.contact_email) : null,
    contactPhone: row.contact_phone ? String(row.contact_phone) : null,
    publicAddress: row.public_address ? String(row.public_address) : null,
    links: visibleLinks(row.links, includeMemberLinks),
    citySlug: String(row.city_slug ?? "pune"),
    demo: row.demo === true,
    verificationStatus: String(row.verification_status ?? "unverified"),
  };
}

export async function listIssues(db: Database, where: SQL = sql``, includePrivate = false) {
  // Filter before ordering/limits; private callers must enforce ownership/admin access.
  const source = includePrivate
    ? issueFrom
    : sql`${issueFrom} INNER JOIN issues publication ON publication.id=i.id AND publication.publication_status='published'`;
  const found = await query<IssueRow>(db, sql`${source} ${where}`);
  return found.map(issueFromRow);
}

export async function listMissions(db: Database, where: SQL = sql``) {
  const found = await query<IssueRow>(db, sql`${missionFrom} ${where}`);
  return found.map(missionFromRow);
}

export async function nearbyIssues(
  db: Database,
  input: { lat: number; lng: number; category?: string; exceptSlug?: string },
) {
  const bounds = box(input.lat, input.lng);
  const filters = [
    sql`NOT i.demo`,
    sql`i.lat BETWEEN ${bounds.minLat} AND ${bounds.maxLat}`,
    sql`i.lng BETWEEN ${bounds.minLng} AND ${bounds.maxLng}`,
    sql`i.status NOT IN ('duplicate', 'rejected')`,
  ];
  if (input.category) filters.push(sql`i.category = ${input.category}`);
  if (input.exceptSlug) filters.push(sql`i.slug <> ${input.exceptSlug}`);
  const where = sql`WHERE ${sql.join(filters, sql` AND `)}`;
  const issues = await listIssues(db, where);
  return issues
    .map((issue) => ({
      ...issue,
      meters: Math.round(metersBetween(input.lat, input.lng, issue.lat, issue.lng)),
    }))
    .filter((issue) => (issue.meters ?? 9999) <= NEAR_M)
    .sort((a, b) => (a.meters ?? 0) - (b.meters ?? 0))
    .slice(0, 5);
}

export function requireSlug(value: unknown, message: string) {
  if (!slugOk(value)) throw badRequest(message);
  return value;
}

export { issueFrom, statusSet };
