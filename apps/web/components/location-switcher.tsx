"use client";
import { LocationPicker } from "./location-picker";
import { usePlatform } from "./provider";

export function BrowsingLocation() {
  const { city, cities, location, selectLocation } = usePlatform();
  return (
    <LocationPicker city={city} cities={cities} selected={!!location} onSelect={selectLocation} />
  );
}
