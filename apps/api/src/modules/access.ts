import type { City } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { config } from "../config.ts";
import { query } from "../domain.ts";
import { AppError, badRequest, unauthorized } from "../errors.ts";
import { requireLiveRecord } from "../services/civic-eligibility.ts";

export function requireViewer(request: FastifyRequest) {
  if (!request.viewer) throw unauthorized();
  return request.viewer;
}
export function requireAdmin(request: FastifyRequest) {
  const user = requireViewer(request);
  if (!config.admins.includes(user.email))
    throw new AppError(403, "forbidden", "Administrator access is required.");
  return user;
}
export async function requireOrg(app: FastifyInstance, request: FastifyRequest, slug: string) {
  const user = requireViewer(request);
  const [org] = await query<{
    id: number;
    slug: string;
    city_slug: string;
    owner_id: string;
    verified: boolean;
    kind: string;
    demo: boolean;
  }>(
    app.db,
    sql`
    SELECT o.* FROM organisations o JOIN organisation_members m ON m.org_id=o.id
    WHERE o.slug=${slug} AND m.user_id=${user.id} AND m.role IN ('owner','admin') LIMIT 1`,
  );
  if (!org) throw new AppError(403, "forbidden", "You do not manage this organisation.");
  requireLiveRecord(org);
  return org;
}
export async function selectedCity(app: FastifyInstance, request: FastifyRequest) {
  const params = request.query as { city?: string };
  const slug = params?.city ?? request.headers["x-city"] ?? request.cookies.uk_city ?? "pune";
  const [city] = await query<City & Record<string, unknown>>(
    app.db,
    sql`SELECT * FROM cities WHERE slug=${String(slug)}`,
  );
  if (!city) throw badRequest("Choose a location to explore.");
  return city;
}

export function everywhere(request: FastifyRequest) {
  return (request.query as { scope?: string })?.scope === "everywhere";
}
