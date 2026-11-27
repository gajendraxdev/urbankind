"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
import { Icon } from "./icons";
import { deviceLocation, resolveLocation } from "@/lib/location";

export function DiscoveryWelcome() {
  const { locationChosen, selectLocation } = usePlatform();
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
  if (locationChosen || skipped) return null;
  return (
    <section className="discovery-welcome" aria-labelledby="discovery-welcome-title">
      <div className="discovery-welcome-art" aria-hidden="true">
        <span className="welcome-pin">
          <Icon name="pin" />
        </span>
        <span>Good things start nearby.</span>
      </div>
      <div>
        <p className="kicker">YOUR NEIGHBOURHOOD. YOUR STARTING POINT.</p>
        <h2 id="discovery-welcome-title">Find the good around you.</h2>
        <p>
          Choose a place to discover local reports, volunteer missions and organisations. You can
          explore without an account and contribute anywhere.
        </p>
        <div className="actions">
          <button
            className="btn"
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
        </div>
        {error ? (
          <p className="banner bad" role="alert">
            {error}
          </p>
        ) : null}
        <p className="fine">
          Location is optional. Your browser asks permission only when you choose detection.
        </p>
        <Link
          href="/explore?scope=everywhere"
          className="text-link"
          onClick={() => {
            request.current++;
            setSkipped(true);
            try {
              sessionStorage.setItem("uk-location-skipped", "1");
            } catch {}
          }}
        >
          Explore without location <Icon name="arrow-up-right" className="inline-arrow" />
        </Link>
      </div>
    </section>
  );
}
