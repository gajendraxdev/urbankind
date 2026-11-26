import type { Database } from "@urbankind/db";
import type { City } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { config } from "../config.ts";
import { metersBetween, query, slugify } from "../domain.ts";

type Component = { long_name: string; short_name: string; types: string[] };
export function addressParts(components: Component[]) {
  const part = (...types: string[]) => {
    for (const type of types) {
      const match = components.find((c) => c.types.includes(type));
      if (match) return match.long_name;
    }
    return "";
  };
  return {
    name: part(
      "locality",
      "postal_town",
      "administrative_area_level_3",
      "administrative_area_level_2",
    ),
    region: part("administrative_area_level_1"),
    country: components.find((c) => c.types.includes("country"))?.short_name ?? "",
    neighbourhood: part("neighborhood", "sublocality_level_1", "sublocality"),
  };
}
export type ResolvedLocation = {
  city: City;
  lat: number;
  lng: number;
  address: string;
  neighbourhood: string;
  source: "google" | "nearby" | "coordinates";
};
// Coarse, deterministic fallback areas keep reporting available without claiming
// that the nearest supported city is an authoritative administrative boundary.
export async function resolveLocation(
  db: Database,
  lat: number,
  lng: number,
): Promise<ResolvedLocation> {
  let parts = addressParts([]);
  let address = "";
  if (config.geocodingKey) {
    try {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("latlng", `${lat},${lng}`);
      url.searchParams.set("key", config.geocodingKey);
      url.searchParams.set("language", "en");
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (response.ok) {
        const data = (await response.json()) as {
          status: string;
          results: { formatted_address: string; address_components: Component[] }[];
        };
        if (data.status === "OK" && data.results[0]) {
          parts = addressParts(data.results[0].address_components);
          address = data.results[0].formatted_address.slice(0, 200);
        }
      }
    } catch {
      /* A provider outage must not prevent a civic report. */
    }
  }
  const cities = await query<City & Record<string, unknown>>(db, sql`SELECT * FROM cities`);
  const nearest = cities
    .filter((city) => city.country !== "ZZ")
    .map((city) => ({ city, distance: metersBetween(lat, lng, city.lat, city.lng) }))
    .sort((a, b) => a.distance - b.distance)[0];
  const named = !!parts.name && parts.country.length === 2;
  let city = named
    ? cities.find(
        (c) =>
          c.name.toLowerCase() === parts.name.toLowerCase() &&
          c.country === parts.country &&
          metersBetween(lat, lng, c.lat, c.lng) < 100000,
      )
    : nearest && nearest.distance < 35000
      ? nearest.city
      : undefined;
  if (!city) {
    const latitudeCell = Math.min(179, Math.floor(lat * 2));
    const longitudeCell = Math.floor((lng === 180 ? -180 : lng) * 2);
    const cellLat = latitudeCell / 2 + 0.25;
    const cellLng = longitudeCell / 2 + 0.25;
    const identity = named
      ? `${parts.country}:${parts.region}:${parts.name}`
      : `${latitudeCell}:${longitudeCell}`;
    const suffix = createHash("sha256").update(identity.toLowerCase()).digest("hex").slice(0, 12);
    const name = named
      ? parts.name.slice(0, 100)
      : `Area ${cellLat.toFixed(2)}, ${cellLng.toFixed(2)}`;
    const slug = `${named ? slugify(name).slice(0, 45) || "place" : "area"}-${suffix}`;
    [city] = await query<City & Record<string, unknown>>(
      db,
      sql`
      INSERT INTO cities(slug,name,region,country,lat,lng,timezone)
      VALUES(${slug},${name},${named ? parts.region.slice(0, 100) : ""},${named ? parts.country : "ZZ"},${Math.min(90, cellLat)},${Math.min(180, cellLng)},${named && parts.country === "IN" ? "Asia/Kolkata" : "UTC"})
      ON CONFLICT(slug) DO UPDATE SET slug=EXCLUDED.slug RETURNING *`,
    );
  }
  return {
    city,
    lat,
    lng,
    address,
    neighbourhood: parts?.neighbourhood ?? "",
    source: named ? "google" : city.country === "ZZ" ? "coordinates" : "nearby",
  };
}
