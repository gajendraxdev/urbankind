import { sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { conflict } from "../errors.ts";
import type { Database } from "@urbankind/db";

export const demoNamespace = "uk-demo-v1-";
export const demoSettingKey = "demo_data";
export const interactiveDemoNamespace = "uk-demo-v2-";
export const interactiveDemoSettingKey = "demo_data_v2";

/** A separate, explicitly enabled batch. Existing demo records remain immutable. */
export function interactiveDemo(alias?: string) {
  const column = (name: string) =>
    alias ? sql`${sql.identifier(alias)}.${sql.identifier(name)}` : sql`${sql.identifier(name)}`;
  return sql`(${column("demo")} AND ${column("slug")} LIKE ${interactiveDemoNamespace + "%"} AND EXISTS(SELECT 1 FROM platform_settings WHERE key=${interactiveDemoSettingKey} AND value->'enabled'='true'::jsonb AND value->'interactive'='true'::jsonb AND value->'version'='2'::jsonb))`;
}

export async function requireDemoParticipation(
  db: Pick<Database, "execute">,
  record: { demo: boolean; slug: string },
) {
  if (!record.demo) return;
  const rows = await db.execute(
    sql`SELECT 1 FROM platform_settings WHERE key=${interactiveDemoSettingKey} AND value->'enabled'='true'::jsonb AND value->'interactive'='true'::jsonb AND value->'version'='2'::jsonb`,
  );
  if (!record.slug.startsWith(interactiveDemoNamespace) || !rows.length)
    throw conflict("This demo is read-only or unavailable.");
}

/** Visibility is opt-in; statistics and civic intelligence never use this predicate. */
export function demoVisible(alias?: "i" | "m" | "o") {
  const column = alias ? sql`${sql.identifier(alias)}.demo` : sql`demo`;
  const slug = alias ? sql`${sql.identifier(alias)}.slug` : sql`slug`;
  return sql`(NOT ${column} OR (${slug} LIKE ${demoNamespace + "%"} AND EXISTS(SELECT 1 FROM platform_settings WHERE key=${demoSettingKey} AND value->'enabled'='true'::jsonb)) OR ${interactiveDemo(alias)})`;
}

/** Reserve generated fixture slugs, including references supplied to real workflows. */
export function preventDemoMutation(request: FastifyRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const params = request.params as Record<string, unknown> | undefined;
  const body = request.body as Record<string, unknown> | undefined;
  const refs = [params?.slug, params?.ref, body?.slug, body?.organisation, body?.issue];
  if (refs.some((ref) => typeof ref === "string" && ref.startsWith(demoNamespace)))
    throw conflict("Demo examples are read-only. Create real activity from your own account.");
  if (refs.some((ref) => typeof ref === "string" && ref.startsWith(interactiveDemoNamespace))) {
    const route = request.routeOptions.url ?? "";
    const discussion = route.startsWith("/discussions/");
    const signup =
      request.method === "POST" && ["/missions/join", "/missions/:slug/withdraw"].includes(route);
    if (!discussion && !signup)
      throw conflict("Demo practice supports comments and activity signups only.");
  }
}
