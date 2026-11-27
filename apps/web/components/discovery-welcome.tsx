"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
import { Icon } from "./icons";
import { deviceLocation, resolveLocation } from "@/lib/location";
import { usePathname, useSearchParams } from "next/navigation";

export function DiscoveryWelcome() {
  const { locationChosen, selectLocation } = usePlatform();
  const path = usePathname(),
    params = useSearchParams();
  const all = new URLSearchParams(params);
  all.set("scope", "everywhere");
  const [skipped, setSkipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true);
  const request = useRef(0);
  useEffect(() => {
    if (locationChosen) request.current++;
  }, [locationChosen]);
  useEffect(() => {
    alive.current = true;
    try {
      setSkipped(sessionStorage.getItem("uk-location-skipped") === "1");
    } catch {}
    return () => {
      alive.current = false;
    };
  }, []);
  if (locationChosen || skipped || params.get("scope") === "everywhere") return null;
  return (
    <section className="discovery-welcome" aria-labelledby="discovery-welcome-title">
      <span className="discovery-empty-icon">
        <Icon name="pin" />
      </span>
      <div className="discovery-welcome-copy">
        <h2 id="discovery-welcome-title">Find activity near you.</h2>
        <p>Choose a place or explore everywhere. Location is optional.</p>
      </div>
      <div className="actions">
        <button
          className="btn-quiet btn-small"
          type="button"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError("");
            const version = ++request.current;
            try {
              const point = await deviceLocation();
              if (!alive.current || version !== request.current) return;
              const choice = await resolveLocation(point.coords.latitude, point.coords.longitude);
              if (alive.current && version === request.current) selectLocation(choice);
            } catch (e) {
              if (alive.current && version === request.current)
                setError(e instanceof Error ? e.message : "Search for a place instead.");
            } finally {
              if (alive.current && version === request.current) setBusy(false);
            }
          }}
        >
          <Icon name="pin" />
          {busy ? "Finding your place…" : "Use my location"}
        </button>
        <BrowsingLocation label="Search a place" />
        <Link
          href={`${path}?${all}`}
          className="text-link"
          onClick={() => {
            request.current++;
            setSkipped(true);
            try {
              sessionStorage.setItem("uk-location-skipped", "1");
            } catch {}
          }}
        >
          Explore everywhere <Icon name="arrow-up-right" className="inline-arrow" />
        </Link>
      </div>
      {error ? (
        <p className="banner bad" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
