import type { Issue } from "@/lib/types";

export type Count = { label: string; count: number };

export function openCount(issues: Issue[]) {
  return issues.filter(
    (issue) => !["verified_resolved", "rejected", "duplicate"].includes(issue.status),
  ).length;
}

export function tally(issues: Issue[], key: (issue: Issue) => string): Count[] {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    const label = key(issue) || "Unknown";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function months(issues: Issue[]): Count[] {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    if (!issue.createdAt) continue;
    const date = new Date(issue.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, count]) => {
      const [year, month] = key.split("-");
      const label = new Intl.DateTimeFormat("en-GB", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)));
      return { label, count };
    });
}
