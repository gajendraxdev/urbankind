"use client";
import type { ReportMapBounds, ReportMapPoint } from "@urbankind/shared";
import { MapSurface } from "./map-surface";
import { usePlatform } from "./provider";
export function CityMap({
  issues,
  emptyMessage,
  initialBounds,
  center,
  onViewportChange,
  hideCaption,
}: {
  issues: ReportMapPoint[];
  emptyMessage?: string;
  initialBounds?: ReportMapBounds | null;
  center?: { lat: number; lng: number };
  onViewportChange?: (bounds: ReportMapBounds) => void;
  hideCaption?: boolean;
}) {
  const { city, location, locationChosen } = usePlatform();
  const global = !center && !initialBounds && !issues.length && !locationChosen;
  return (
    <section className="discovery-map" aria-label="Community report map">
      <MapSurface
        lat={center?.lat ?? issues[0]?.lat ?? (global ? 20 : (location?.lat ?? city.lat))}
        lng={center?.lng ?? issues[0]?.lng ?? (global ? 0 : (location?.lng ?? city.lng))}
        zoom={global ? 2 : 12}
        issues={issues}
        initialBounds={initialBounds}
        onViewportChange={onViewportChange}
      />
      {!hideCaption ? (
        <p className="map-caption">
          {issues.length
            ? "Select a photo pin to view a report. Nearby reports are grouped as you zoom out."
            : emptyMessage
              ? emptyMessage
              : global
                ? "Choose a location to take a closer look. Published reports will appear here as photo pins."
                : "No published reports in this view yet. The map remains available to explore your area."}
        </p>
      ) : null}
    </section>
  );
}
