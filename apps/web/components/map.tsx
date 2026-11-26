"use client";
import type { Issue } from "@/lib/types";
import { MapSurface } from "./map-surface";
import { usePlatform } from "./provider";
export function CityMap({ issues }: { issues: Issue[] }) {
  const { city, location } = usePlatform();
  return (
    <MapSurface
      lat={issues[0]?.lat ?? location?.lat ?? city.lat}
      lng={issues[0]?.lng ?? location?.lng ?? city.lng}
      issues={issues}
    />
  );
}
