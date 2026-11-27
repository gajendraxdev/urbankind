"use client";
import type { Issue } from "@/lib/types";
import { MapSurface } from "./map-surface";
import { usePlatform } from "./provider";
export function CityMap({ issues, emptyMessage }: { issues: Issue[]; emptyMessage?: string }) {
  const { city, location, locationChosen } = usePlatform();
  const global = !issues.length && !locationChosen;
  return (
    <section className="discovery-map" aria-label="Community report map">
      <MapSurface
        lat={issues[0]?.lat ?? (global ? 20 : (location?.lat ?? city.lat))}
        lng={issues[0]?.lng ?? (global ? 0 : (location?.lng ?? city.lng))}
        zoom={global ? 2 : 12}
        issues={issues}
      />
      <p className="map-caption">
        {issues.length
          ? "Select a photo pin to view a report. Nearby reports are grouped as you zoom out."
          : emptyMessage
            ? emptyMessage
            : global
              ? "Choose a location to take a closer look. Published reports will appear here as photo pins."
              : "No published reports in this view yet. The map remains available to explore your area."}
      </p>
    </section>
  );
}
