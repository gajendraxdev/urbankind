import { api } from "./api";
import type { City } from "@urbankind/shared";

export type LocationChoice = {
  city: City;
  lat: number;
  lng: number;
  address: string;
  neighbourhood: string;
  source: "google" | "nearby" | "coordinates" | "search";
};
export const resolveLocation = (lat: number, lng: number, signal?: AbortSignal) =>
  api<LocationChoice>("/locations/resolve", {
    method: "POST",
    body: JSON.stringify({ lat, lng }),
    signal,
  });
export function deviceLocation() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(
        new Error("Location is unavailable in this browser. Search for a place or use the map."),
      );
    navigator.geolocation.getCurrentPosition(
      resolve,
      () =>
        reject(
          new Error(
            "We couldn’t access your location. You can search or choose a point on the map instead.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}
