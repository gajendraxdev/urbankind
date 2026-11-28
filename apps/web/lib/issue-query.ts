import { categories, discoveryPageSize } from "@urbankind/shared";

export type IssueFilters = { category: string; state: string; q: string; limit: number };

/** Use the selected server city; display metadata may still be loading or unavailable. */
export function issueMapQuery(query: string, selectedCity?: string) {
  const params = new URLSearchParams(query);
  params.delete("before");
  params.delete("limit");
  if (params.get("scope") !== "everywhere" && !params.has("city") && selectedCity)
    params.set("city", selectedCity);
  return params.toString();
}
export function issueFilters(input: {
  category?: string | string[];
  state?: string | string[];
  q?: string | string[];
  limit?: string | string[];
}): IssueFilters {
  const limit =
    typeof input.limit === "string" && /^\d+$/.test(input.limit) ? Number(input.limit) : NaN;
  return {
    limit:
      Number.isInteger(limit) && limit >= 1 && limit <= discoveryPageSize.max
        ? limit
        : discoveryPageSize.default,
    category:
      typeof input.category === "string" &&
      categories.includes(input.category as (typeof categories)[number])
        ? input.category
        : "all",
    state: input.state === "open" || input.state === "resolved" ? input.state : "all",
    q: typeof input.q === "string" ? input.q.trim().slice(0, 200) : "",
  };
}
export function setIssueFilters(params: URLSearchParams, filters: IssueFilters) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(filters)) {
    if (
      !value ||
      (key !== "q" && value === "all") ||
      (key === "limit" && value === discoveryPageSize.default)
    )
      next.delete(key);
    else next.set(key, String(value));
  }
  next.delete("before");
  return next;
}
