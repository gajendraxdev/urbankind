"use client";
import { validCoordinates } from "@urbankind/shared";
import { MapSurface } from "./map-surface";
import { Icon } from "./icons";

export function PlaceMap({
  lat,
  lng,
  address,
  title = "Location",
}: {
  lat: number;
  lng: number;
  address: string;
  title?: string;
}) {
  if (!validCoordinates(lat, lng)) return null;
  return (
    <section className="panel place-map" aria-label={title}>
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          <p className="muted">{address}</p>
        </div>
        <a
          className="text-link"
          href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Get directions <Icon name="arrow-up-right" className="inline-arrow" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      <MapSurface lat={lat} lng={lng} zoom={15} pointLabel={address || title} />
      <p className="fine">
        Location provided by the contributor. Check the address before travelling.
      </p>
    </section>
  );
}
