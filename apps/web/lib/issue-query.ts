import { categories } from "@urbankind/shared";

export type IssueFilters = { category: string; state: string; q: string };

/** Use the selected server city; display metadata may still be loading or unavailable. */
export function issueMapQuery(query: string, selectedCity?: string) {
  const params = new URLSearchParams(query);
  params.delete("before");
  if (params.get("scope") !== "everywhere" && !params.has("city") && selectedCity)
    params.set("city", selectedCity);
  return params.toString();
}
export function issueFilters(input: {
  category?: string | string[];
  state?: string | string[];
  q?: string | string[];
}): IssueFilters {
  return {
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
    if (!value || (key !== "q" && value === "all")) next.delete(key);
    else next.set(key, value);
  }
  next.delete("before");
  return next;
}
