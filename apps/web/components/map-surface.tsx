"use client";
import { api } from "@/lib/api";
import { loadGoogleMaps } from "@/lib/google-maps";
import type { Issue } from "@/lib/types";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { clusterLabel, clusterReports, createPhotoPin } from "@/lib/map-markers";
import { MapReportPreview } from "./map-report-preview";
const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <div className="skeleton" />,
});
const emptyIssues: Issue[] = [];
export function MapSurface({
  lat,
  lng,
  issues = emptyIssues,
  onPick,
}: {
  lat: number;
  lng: number;
  issues?: Issue[];
  onPick?: (lat: number, lng: number) => void;
}) {
  const [key, setKey] = useState(""),
    [failed, setFailed] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Issue[] | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  function selectReports(reports: Issue[], marker: HTMLElement | null) {
    returnFocus.current = marker;
    setSelected(reports);
  }
  function closePreview() {
    setSelected(null);
    returnFocus.current?.focus();
  }
  useEffect(() => {
    setSelected(null);
  }, [issues, lat, lng]);
  useEffect(() => {
    const fail = () => setFailed(true);
    window.addEventListener("uk-google-maps-auth-failed", fail);
    return () => window.removeEventListener("uk-google-maps-auth-failed", fail);
  }, []);
  useEffect(() => {
    api<{ mapsKey: string }>("/integrations")
      .then((c) => setKey(c.mapsKey))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!key || failed || !ref.current) return;
    let alive = true;
    const markers: { setMap: (map: null) => void }[] = [];
    let cleanup = () => {};
    loadGoogleMaps(key)
      .then((g) => {
        if (!alive || !ref.current) return;
        const map = new g.Map(ref.current, {
          center: { lat, lng },
          zoom: onPick ? 15 : 12,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: "cooperative",
          clickableIcons: false,
          renderingType: "RASTER",
          styles: [
            { featureType: "poi", stylers: [{ visibility: "off" }] },
            {
              featureType: "transit",
              elementType: "labels.icon",
              stylers: [{ visibility: "off" }],
            },
          ],
        });
        if (!onPick && issues.length > 1) {
          const fitted = map.addListener("idle", () => {
            fitted.remove();
            if ((map.getZoom() ?? 12) > 15) map.setZoom(15);
          });
          map.fitBounds(
            {
              north: Math.max(...issues.map((i) => i.lat)),
              south: Math.min(...issues.map((i) => i.lat)),
              east: Math.max(...issues.map((i) => i.lng)),
              west: Math.min(...issues.map((i) => i.lng)),
            },
            40,
          );
        }
        if (onPick) {
          const marker = new g.Marker({ map, position: { lat, lng } });
          markers.push(marker);
          const listener = map.addListener("click", (e) => onPick(e.latLng.lat(), e.latLng.lng()));
          cleanup = () => listener.remove();
        } else {
          const drawPins = () => {
            markers.splice(0).forEach((marker) => marker.setMap(null));
            for (const group of clusterReports(issues, map.getZoom() ?? 12)) {
              const button = document.createElement("button");
              button.type = "button";
              button.className = "google-photo-marker";
              button.setAttribute("aria-label", clusterLabel(group));
              button.append(createPhotoPin(group));
              button.addEventListener("click", () => selectReports(group.issues, button));
              const overlay = new g.OverlayView();
              overlay.onAdd = () => {
                overlay.getPanes()?.overlayMouseTarget.append(button);
                g.OverlayView.preventMapHitsAndGesturesFrom(button);
              };
              overlay.draw = () => {
                const point = overlay
                  .getProjection()
                  .fromLatLngToDivPixel(new g.LatLng(group.lat, group.lng));
                if (point) {
                  button.style.left = `${point.x}px`;
                  button.style.top = `${point.y}px`;
                }
              };
              overlay.onRemove = () => button.remove();
              overlay.setMap(map);
              markers.push(overlay);
            }
          };
          drawPins();
          const listener = map.addListener("zoom_changed", drawPins);
          cleanup = () => {
            listener.remove();
            g.event.clearInstanceListeners(map);
          };
        }
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      cleanup();
      markers.forEach((m) => m.setMap(null));
    };
  }, [key, failed, lat, lng, issues, onPick]);
  return (
    <div className="map-frame">
      {key && !failed ? (
        <div ref={ref} style={{ height: "100%" }} />
      ) : (
        <LeafletMap lat={lat} lng={lng} issues={issues} onPick={onPick} onSelect={selectReports} />
      )}
      {!onPick && issues.length ? (
        <div className="map-legend">
          <span data-tone="open">Open</span>
          <span data-tone="urgent">High priority</span>
          <span data-tone="resolved">Resolved</span>
        </div>
      ) : null}
      {selected ? <MapReportPreview issues={selected} onClose={closePreview} /> : null}
    </div>
  );
}
