import type { ExternalLink, PersonalProfile } from "@urbankind/shared";

export type Issue = {
  city: string;
  demo: boolean;
  analysisStatus: string;
  publicationStatus: "pending" | "review" | "published" | "rejected";
  analysis: {
    provider?: string;
    model?: string;
    relevant: boolean;
    category: string;
    severity: string;
    title: string;
    description: string;
    safetyNote: string;
    containsPersonalData: boolean;
  } | null;
  completionNote: string | null;
  slug: string;
  title: string;
  summary: string;
  category: string;
  categoryLabel: string;
  severity: string;
  status: string;
  statusLabel: string;
  neighbourhood: string;
  address: string;
  lat: number;
  lng: number;
  photo: string | null;
  afterPhoto: string | null;
  reporter: string;
  riskNote: string | null;
  confirms: number;
  org: { slug: string; name: string } | null;
  createdAt: string | null;
  meters?: number;
};

export type IssuePage = {
  issues: Issue[];
  total: number;
  limit: number;
  nextCursor: string | null;
};

export type Mission = {
  revision?: number;
  outcomeNote?: string | null;
  completionPhoto?: string | null;
  city: string;
  status: string;
  demo: boolean;
  slug: string;
  title: string;
  summary: string;
  neighbourhood: string;
  address: string;
  lat: number;
  lng: number;
  startsAt: string | null;
  goal: number;
  volunteers: number;
  photo: string | null;
  safety: string;
  bring: string;
  org: { slug: string; name: string; kind: string; kindLabel: string };
  issue: { slug: string; title: string } | null;
  campaign: { slug: string; title: string; simulated: boolean } | null;
  campaigns: { slug: string; title: string; simulated: boolean }[];
};

export type Org = {
  logo: string | null;
  serviceAreas: string[];
  languages: string[];
  foundingYear: number | null;
  contactEmail: string | null;
  contactPhone: string | null;
  publicAddress: string | null;
  links: ExternalLink[];
  citySlug: string;
  demo: boolean;
  verificationStatus: string;
  slug: string;
  name: string;
  kind: string;
  kindLabel: string;
  summary: string;
  about: string;
  focus: string;
  neighbourhood: string;
  city: string;
  verified: boolean;
  cover: string | null;
  website: string | null;
};

export type HomePayload = {
  city: string;
  stats: { issues: number; resolved: number; volunteers: number; organisations: number };
  featured: Issue | null;
  issues: Issue[];
  missions: Mission[];
  organisations: Org[];
};

export type Me = {
  user: {
    id: string;
    email: string;
    name: string;
    neighbourhood: string | null;
    city: string;
    role: string;
    interests: string;
    profile: PersonalProfile;
    photoPending?: boolean;
    discussionNotifications?: boolean;
    notificationEmails?: boolean;
    onboarded: boolean;
    admin: boolean;
    organisations: { slug: string; name: string; role: string; kind?: string }[];
  } | null;
};
