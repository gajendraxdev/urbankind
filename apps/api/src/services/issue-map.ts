import { sql } from "drizzle-orm";
import { z } from "zod";
import { issueDiscoveryInput, issueDiscoveryWhere } from "./issue-discovery-filter.ts";
import { photoPath, query } from "../domain.ts";
import type { Executor } from "./discussions.ts";
import {
  categoryLabels,
  statusLabels,
  type Category,
  type Status,
  type ReportMapPage,
} from "@urbankind/shared";

const nonEmptyNumber = (value: unknown) =>
  typeof value === "string" && !value.trim() ? NaN : value;
const latitude = z
  .preprocess(nonEmptyNumber, z.coerce.number().finite().min(-90).max(90))
  .optional();
const longitude = z
  .preprocess(nonEmptyNumber, z.coerce.number().finite().min(-180).max(180))
  .optional();
export const issueMapInput = issueDiscoveryInput
  .extend({ south: latitude, west: longitude, north: latitude, east: longitude })
  .superRefine((input, context) => {
    const edges = [input.south, input.west, input.north, input.east];
    if (edges.some((edge) => edge !== undefined) && edges.some((edge) => edge === undefined))
      context.addIssue({ code: "custom", message: "Supply all four map bounds.", path: ["south"] });
    if (input.south !== undefined && input.north !== undefined && input.south > input.north)
      context.addIssue({
        code: "custom",
        message: "South must not exceed north.",
        path: ["south"],
      });
  });

/** Bounded pin reads avoid full report joins and aggregate evidence unrelated to the map. */
export async function issueMapPage(
  db: Executor,
  input: z.infer<typeof issueMapInput>,
  citySlug: string | null,
): Promise<ReportMapPage> {
  const filters = [
    issueDiscoveryWhere(input, citySlug),
    sql`i.lat BETWEEN -90 AND 90 AND i.lng BETWEEN -180 AND 180`,
  ];
  if (input.south !== undefined) {
    filters.push(sql`i.lat BETWEEN ${input.south} AND ${input.north!}`);
    filters.push(
      input.west! <= input.east!
        ? sql`i.lng BETWEEN ${input.west!} AND ${input.east!}`
        : sql`(i.lng>=${input.west!} OR i.lng<=${input.east!})`,
    );
  }
  const where = sql.join(filters, sql` AND `);
  const [extent] = await query<{
    total: number;
    south: number | null;
    west: number | null;
    north: number | null;
    east: number | null;
  }>(
    db,
    sql`SELECT count(*)::int AS total,min(i.lat) AS south,min(i.lng) AS west,max(i.lat) AS north,max(i.lng) AS east FROM issues i WHERE ${where}`,
  );
  const limit = 200;
  const rows = await query<{
    slug: string;
    title: string;
    category: string;
    severity: string;
    status: string;
    neighbourhood: string;
    lat: number;
    lng: number;
    photo_url: string | null;
    city_slug: string;
  }>(
    db,
    sql`SELECT i.slug,i.title,i.category,i.severity,i.status,i.neighbourhood,i.lat,i.lng,i.photo_url,i.city_slug
    FROM issues i WHERE i.id IN (
      SELECT id FROM (
        SELECT i.id,row_number() OVER(PARTITION BY i.status ORDER BY i.created_at DESC,i.id DESC) AS status_rank
        FROM issues i WHERE ${where}
      ) candidates ORDER BY status_rank,id DESC LIMIT ${limit}
    ) ORDER BY i.created_at DESC,i.id DESC`,
  );
  return {
    issues: rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      category: row.category,
      categoryLabel: categoryLabels[row.category as Category] ?? row.category,
      severity: row.severity,
      status: row.status,
      statusLabel: statusLabels[row.status as Status] ?? row.status,
      neighbourhood: row.neighbourhood,
      lat: Number(row.lat),
      lng: Number(row.lng),
      photo: photoPath(row.photo_url),
      city: row.city_slug,
      publicationStatus: "published",
    })),
    total: Number(extent.total),
    limit,
    truncated: Number(extent.total) > rows.length,
    bounds:
      extent.total &&
      extent.south !== null &&
      extent.west !== null &&
      extent.north !== null &&
      extent.east !== null
        ? {
            south: Number(extent.south),
            west: Number(extent.west),
            north: Number(extent.north),
            east: Number(extent.east),
          }
        : null,
  };
}
