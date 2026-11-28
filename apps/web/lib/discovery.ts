import "server-only";
import { cookies } from "next/headers";
import { issueMapQuery } from "./issue-query";

export async function discoveryMapQuery(query: string) {
  return issueMapQuery(query, (await cookies()).get("uk_city")?.value);
}

/** An unchosen location must never silently scope public discovery to Pune. */
export async function discoveryQuery(scope?: string) {
  return scope === "everywhere" || !(await cookies()).get("uk_city")?.value
    ? "?scope=everywhere"
    : "";
}
