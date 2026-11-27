import "server-only";
import { cookies } from "next/headers";

/** An unchosen location must never silently scope public discovery to Pune. */
export async function discoveryQuery(scope?: string) {
  return scope === "everywhere" || !(await cookies()).get("uk_city")?.value
    ? "?scope=everywhere"
    : "";
}
