/** Shared presentation policy; mutations independently enforce these rules. */
export const authorityOnlyCategories = [
  "roads",
  "lighting",
  "water",
  "flooding",
  "safety",
] as const;
export function needsQualifiedAuthority(category: string) {
  return (authorityOnlyCategories as readonly string[]).includes(category);
}
export const adoptableStatuses = ["reported", "community_verified", "under_review", "reopened"];
