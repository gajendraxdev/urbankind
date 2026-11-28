import { z } from "zod";
export { starterCities, validCoordinates, type City } from "./cities.ts";
export { integrationSettingsSchema, type IntegrationSettings } from "./integrations.ts";
export {
  safeReturnPath,
  postSignInDestination,
  authPageHref,
  postOnboardingDestination,
} from "./auth.ts";
export * from "./profiles.ts";
export * from "./community.ts";
export * from "./admin-reviews.ts";

export const categories = [
  "roads",
  "waste",
  "water",
  "flooding",
  "lighting",
  "access",
  "pollution",
  "parks",
  "traffic",
  "sanitation",
  "safety",
  "noise",
  "other",
] as const;

export const statuses = [
  "reported",
  "community_verified",
  "under_review",
  "action_planned",
  "in_progress",
  "resolution_submitted",
  "verified_resolved",
  "duplicate",
  "rejected",
  "reopened",
] as const;

export const severities = ["low", "medium", "high"] as const;

export const categorySchema = z.enum(categories);
export const statusSchema = z.enum(statuses);
export const severitySchema = z.enum(severities);

export type Category = z.infer<typeof categorySchema>;
export type Status = z.infer<typeof statusSchema>;
export type Severity = z.infer<typeof severitySchema>;

export const statusLabels: Record<Status, string> = {
  reported: "Reported",
  community_verified: "Confirmed by neighbours",
  under_review: "Under review",
  action_planned: "Action planned",
  in_progress: "Work underway",
  resolution_submitted: "Resolution submitted",
  verified_resolved: "Resolved",
  duplicate: "Duplicate",
  rejected: "Not accepted",
  reopened: "Reopened",
};

export const kindLabels = {
  trust: "Trust",
  ngo: "NGO",
  collective: "Collective",
  government: "Public authority",
} as const;

export const categoryLabels: Record<Category, string> = {
  roads: "Road damage",
  waste: "Waste",
  water: "Water leakage",
  flooding: "Waterlogging",
  lighting: "Streetlights",
  access: "Accessibility",
  pollution: "Air pollution",
  parks: "Public spaces",
  traffic: "Traffic",
  sanitation: "Sanitation",
  safety: "Public safety",
  noise: "Noise",
  other: "Other",
};

export const homeStatsSchema = z.object({
  issues: z.number().int().nonnegative(),
  resolved: z.number().int().nonnegative(),
  volunteers: z.number().int().nonnegative(),
  organisations: z.number().int().nonnegative(),
});

export type HomeStats = z.infer<typeof homeStatsSchema>;

export * from "./authority.ts";
export * from "./issue-actions.ts";
export * from "./profile-settings.ts";
export * from "./membership.ts";
export * from "./support.ts";
export * from "./report-map.ts";
export * from "./media-variants.ts";
export * from "./pagination.ts";
