"use client";
import { api } from "@/lib/api";
import { loadGoogleMaps, type PlaceChoice } from "@/lib/google-maps";
import { useEffect, useRef, useState } from "react";
export function PlaceSearch({
  onPick,
}: {
  onPick: (lat: number, lng: number, address: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [available, setAvailable] = useState(false);
  useEffect(() => {
    let alive = true,
      element: HTMLElement | undefined;
    api<{ mapsKey: string }>("/integrations")
      .then(async (c) => {
        if (!c.mapsKey) return;
        const g = await loadGoogleMaps(c.mapsKey);
        const places = await g.importLibrary("places");
        if (!alive || !ref.current) return;
        element = new places.PlaceAutocompleteElement({});
        element.setAttribute("aria-label", "Search for a street or landmark");
        element.addEventListener("gmp-select", async (event) => {
          const place = (event as unknown as PlaceChoice).placePrediction.toPlace();
          await place.fetchFields({ fields: ["location", "formattedAddress", "displayName"] });
          if (alive && place.location)
            onPick(
              place.location.lat(),
              place.location.lng(),
              place.formattedAddress ?? place.displayName,
            );
        });
        ref.current.append(element);
        setAvailable(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
      element?.remove();
    };
  }, [onPick]);
  return (
    <div hidden={!available}>
      <label className="field">
        Search for a place
        <div ref={ref} />
      </label>
    </div>
  );
}
