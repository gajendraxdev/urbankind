"use client";
import { LocationPicker } from "./location-picker";
import { usePlatform } from "./provider";

export function BrowsingLocation({ label }: { label?: string }) {
  const { city, cities, locationChosen, selectLocation } = usePlatform();
  return (
    <LocationPicker
      city={city}
      cities={cities}
      selected={locationChosen}
      onSelect={selectLocation}
      triggerLabel={label}
    />
  );
}
