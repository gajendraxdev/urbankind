"use client";
import { validCoordinates } from "@urbankind/shared";
import { MapSurface } from "./map-surface";
import { Icon } from "./icons";

export function PlaceMap({
  lat,
  lng,
  address,
  title = "Location",
  illustrative = false,
}: {
  lat: number;
  lng: number;
  address: string;
  title?: string;
  illustrative?: boolean;
}) {
  if (!validCoordinates(lat, lng)) return null;
  return (
    <section className="panel place-map" aria-label={title}>
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          <p className="muted">{address}</p>
        </div>
        {!illustrative ? (
          <a
            className="text-link"
            href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get directions <Icon name="arrow-up-right" className="inline-arrow" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : null}
      </div>
      <MapSurface lat={lat} lng={lng} zoom={15} pointLabel={address || title} />
      <p className="fine">
        {illustrative
          ? "Illustrative map point only. This is not a real incident or event meeting point."
          : "Location provided by the contributor. Check the address before travelling."}
      </p>
    </section>
  );
}
