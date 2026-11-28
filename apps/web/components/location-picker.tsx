"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { City } from "@urbankind/shared";
import { deviceLocation, resolveLocation, type LocationChoice } from "@/lib/location";
import { Icon } from "./icons";
import { PinPicker } from "./picker";
import { PlaceSearch } from "./place-search";
import { ValidatedForm, InputControl } from "./form-validation";

export function LocationPicker({
  city,
  cities,
  onSelect,
  selected = true,
  field = false,
  triggerLabel,
}: {
  city: City;
  cities: City[];
  onSelect: (choice: LocationChoice) => void;
  selected?: boolean;
  field?: boolean;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [candidate, setCandidate] = useState<LocationChoice | null>(null),
    [pin, setPin] = useState({ lat: city.lat, lng: city.lng }),
    [map, setMap] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    searchInput = useRef<HTMLInputElement>(null),
    heading = useId(),
    request = useRef(0);
  useEffect(() => {
    if (!open || !dialog.current) return;
    dialog.current.showModal();
    searchInput.current?.focus();
    return () => {
      request.current++;
    };
  }, [open]);
  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus();
  }
  const pick = useCallback(async (lat: number, lng: number, address = "") => {
    const version = ++request.current;
    setPin({ lat, lng });
    setBusy(true);
    setError("");
    setCandidate(null);
    try {
      const choice = await resolveLocation(lat, lng);
      if (version === request.current)
        setCandidate({ ...choice, address: address || choice.address });
    } catch (e) {
      if (version === request.current)
        setError(e instanceof Error ? e.message : "Could not find that place. Please try again.");
    } finally {
      if (version === request.current) setBusy(false);
    }
  }, []);
  async function locate() {
    const version = ++request.current;
    setBusy(true);
    setError("");
    try {
      const p = await deviceLocation();
      if (version !== request.current) return;
      await pick(p.coords.latitude, p.coords.longitude);
      if (dialog.current?.open) setMap(true);
    } catch (e) {
      if (version !== request.current) return;
      setError(e instanceof Error ? e.message : "Try a place search instead.");
      setBusy(false);
    }
  }
  function accept(choice: LocationChoice) {
    onSelect(choice);
    close();
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`location-trigger ${field ? "location-field" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen(true);
          setError("");
          setCandidate(null);
          setBusy(false);
          setSearch("");
          setMap(false);
          setPin({ lat: city.lat, lng: city.lng });
        }}
      >
        <span className="location-symbol">
          <Icon name="pin" />
        </span>
        <span>
          <small>{field ? "Your starting point" : "Exploring"}</small>
          <strong>{triggerLabel ?? (selected ? city.name : "Choose location")}</strong>
        </span>
        <Icon name="chevron-down" className="location-chevron" />
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="location-dialog"
            aria-labelledby={heading}
            onCancel={(e) => {
              e.preventDefault();
              close();
            }}
            onClick={(e) => {
              if (e.target === dialog.current) {
                const r = dialog.current.getBoundingClientRect();
                if (
                  e.clientX < r.left ||
                  e.clientX > r.right ||
                  e.clientY < r.top ||
                  e.clientY > r.bottom
                )
                  close();
              }
            }}
          >
            <div className="location-dialog-head">
              <span className="feature-icon">
                <Icon name="pin" />
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label="Close location picker"
                onClick={close}
              >
                <Icon name="close" />
              </button>
            </div>
            <p className="kicker">GOOD THINGS START SOMEWHERE</p>
            <h2 id={heading}>Find your corner of the world.</h2>
            <p className="section-subtitle">
              Discover nearby. Contribute anywhere. You can change this whenever you like.
            </p>
            <button type="button" className="locate-button" disabled={busy} onClick={locate}>
              <Icon name="pin" />
              <span>
                <strong>{busy ? "Finding your place…" : "Use my current location"}</strong>
                <small>Your browser will ask for permission.</small>
              </span>
              <Icon name="arrow-up-right" className="location-action-arrow" />
            </button>
            <PlaceSearch onPick={pick} />
            <label className="field location-search">
              Find a community
              <input
                ref={searchInput}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search a town or community"
              />
            </label>
            <div className="location-results" aria-label="Communities">
              {cities
                .filter((c) => `${c.name} ${c.region}`.toLowerCase().includes(search.toLowerCase()))
                .slice(0, search ? 12 : 4)
                .map((c) => (
                  <button
                    type="button"
                    key={c.slug}
                    onClick={() =>
                      accept({
                        city: c,
                        lat: c.lat,
                        lng: c.lng,
                        neighbourhood: "",
                        address: "",
                        source: "search",
                      })
                    }
                  >
                    <Icon name="pin" />
                    <span>
                      <strong>{c.name}</strong>
                      <small>
                        {[c.region, c.country === "ZZ" ? "Map area" : c.country]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    <Icon name="arrow-up-right" className="location-action-arrow" />
                  </button>
                ))}
            </div>
            {search &&
            !cities.some((c) =>
              `${c.name} ${c.region}`.toLowerCase().includes(search.toLowerCase()),
            ) ? (
              <p className="fine">
                No community with that name yet. Search with Google above when available, or choose
                any point on the map.
              </p>
            ) : null}
            <button className="text-link" type="button" onClick={() => setMap(!map)}>
              {map ? "Hide map" : "Choose a point on the map"}
            </button>
            {map ? (
              <div className="location-map">
                <PinPicker lat={pin.lat} lng={pin.lng} onPick={pick} />
                <details>
                  <summary className="fine">Enter coordinates</summary>
                  <ValidatedForm onSubmit={() => pick(pin.lat, pin.lng)}>
                    <div className="form-row">
                      <label className="field">
                        Latitude
                        <InputControl
                          name="lat"
                          required
                          type="number"
                          step="any"
                          min={-90}
                          max={90}
                          value={pin.lat}
                          onChange={(e) => {
                            setPin((p) => ({ ...p, lat: Number(e.target.value) }));
                            setCandidate(null);
                          }}
                        />
                      </label>
                      <label className="field">
                        Longitude
                        <InputControl
                          name="lng"
                          required
                          type="number"
                          step="any"
                          min={-180}
                          max={180}
                          value={pin.lng}
                          onChange={(e) => {
                            setPin((p) => ({ ...p, lng: Number(e.target.value) }));
                            setCandidate(null);
                          }}
                        />
                      </label>
                    </div>
                    <button type="submit" className="btn-quiet btn-small" disabled={busy}>
                      Find this point
                    </button>
                  </ValidatedForm>
                </details>
              </div>
            ) : null}
            {error ? (
              <p className="banner bad" role="alert">
                {error}
              </p>
            ) : null}
            <div aria-live="polite">
              {candidate ? (
                <div className="location-confirm">
                  <div>
                    <strong>{candidate.city.name}</strong>
                    <p className="fine">
                      {candidate.address ||
                        `${candidate.lat.toFixed(4)}, ${candidate.lng.toFixed(4)}`}
                    </p>
                    {candidate.source !== "google" ? (
                      <p className="fine">
                        Approximate area. Your map pin keeps the exact location.
                      </p>
                    ) : null}
                  </div>
                  <button type="button" className="btn" onClick={() => accept(candidate)}>
                    Explore here
                  </button>
                </div>
              ) : null}
            </div>
            <p className="location-privacy">
              We remember your choice on this device. When available, Google looks up the address.
              Reports use the location you choose for that report.
            </p>
          </dialog>,
          document.body,
        )}
    </>
  );
}
