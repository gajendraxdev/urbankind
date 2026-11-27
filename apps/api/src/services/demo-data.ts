import { sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { conflict } from "../errors.ts";

export const demoNamespace = "uk-demo-v1-";
export const demoSettingKey = "demo_data";

/** Visibility is opt-in; statistics and civic intelligence never use this predicate. */
export function demoVisible(alias?: "i" | "m" | "o") {
  const column = alias ? sql`${sql.identifier(alias)}.demo` : sql`demo`;
  const slug = alias ? sql`${sql.identifier(alias)}.slug` : sql`slug`;
  return sql`(NOT ${column} OR (${slug} LIKE ${demoNamespace + "%"} AND EXISTS(SELECT 1 FROM platform_settings WHERE key=${demoSettingKey} AND value->'enabled'='true'::jsonb)))`;
}

/** Reserve generated fixture slugs, including references supplied to real workflows. */
export function preventDemoMutation(request: FastifyRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const params = request.params as Record<string, unknown> | undefined;
  const body = request.body as Record<string, unknown> | undefined;
  const refs = [params?.slug, params?.ref, body?.slug, body?.organisation, body?.issue];
  if (refs.some((ref) => typeof ref === "string" && ref.startsWith(demoNamespace)))
    throw conflict("Demo examples are read-only. Create real activity from your own account.");
}
