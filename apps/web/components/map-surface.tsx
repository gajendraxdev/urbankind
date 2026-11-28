"use client";
import { api } from "@/lib/api";
import { loadGoogleMaps } from "@/lib/google-maps";
import type { ReportMapBounds, ReportMapPoint } from "@urbankind/shared";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { clusterLabel, clusterReports, createPhotoPin } from "@/lib/map-markers";
import { MapReportPreview } from "./map-report-preview";
const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="map-loading" role="status">
      Loading map…
    </div>
  ),
});
const emptyIssues: ReportMapPoint[] = [];
export function MapSurface({
  lat,
  lng,
  issues = emptyIssues,
  onPick,
  zoom,
  pointLabel,
  initialBounds,
  onViewportChange,
}: {
  lat: number;
  lng: number;
  issues?: ReportMapPoint[];
  onPick?: (lat: number, lng: number) => void;
  zoom?: number;
  pointLabel?: string;
  initialBounds?: ReportMapBounds | null;
  onViewportChange?: (bounds: ReportMapBounds) => void;
}) {
  const [key, setKey] = useState(""),
    [failed, setFailed] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<ReportMapPoint[] | null>(null);
  const liveIssues = useRef(issues);
  liveIssues.current = issues;
  const viewportListener = useRef(onViewportChange);
  viewportListener.current = onViewportChange;
  const drawCurrentPins = useRef<(() => void) | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const selectReports = useCallback((reports: ReportMapPoint[], marker: HTMLElement | null) => {
    returnFocus.current = marker;
    setSelected(reports);
  }, []);
  function closePreview() {
    setSelected(null);
    returnFocus.current?.focus();
  }
  useEffect(() => {
    setSelected(null);
    drawCurrentPins.current?.();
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
    let resize: ResizeObserver | undefined;
    let cleanup = () => {};
    loadGoogleMaps(key)
      .then((g) => {
        if (!alive || !ref.current) return;
        const map = new g.Map(ref.current, {
          center: { lat, lng },
          zoom: zoom ?? (onPick ? 15 : 12),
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
        if (onPick) {
          resize = new ResizeObserver(([entry]) => {
            if (entry.contentRect.width && entry.contentRect.height) map.setCenter({ lat, lng });
          });
          resize.observe(ref.current);
        }
        if (!onPick && (initialBounds || liveIssues.current.length > 1)) {
          const fitted = map.addListener("idle", () => {
            fitted.remove();
            if ((map.getZoom() ?? 12) > 15) map.setZoom(15);
          });
          map.fitBounds(
            initialBounds ?? {
              north: Math.max(...liveIssues.current.map((i) => i.lat)),
              south: Math.min(...liveIssues.current.map((i) => i.lat)),
              east: Math.max(...liveIssues.current.map((i) => i.lng)),
              west: Math.min(...liveIssues.current.map((i) => i.lng)),
            },
            40,
          );
        }
        if (onPick || pointLabel) {
          const marker = new g.Marker({
            map,
            position: { lat, lng },
            title: pointLabel ?? "Selected location",
          });
          markers.push(marker);
          const listener = onPick
            ? map.addListener("click", (e) => onPick(e.latLng.lat(), e.latLng.lng()))
            : null;
          cleanup = () => {
            listener?.remove();
            g.event.clearInstanceListeners(map);
          };
        } else {
          const drawPins = () => {
            markers.splice(0).forEach((marker) => marker.setMap(null));
            for (const group of clusterReports(liveIssues.current, map.getZoom() ?? 12)) {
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
          drawCurrentPins.current = drawPins;
          drawPins();
          const listener = map.addListener("zoom_changed", drawPins);
          const moved = map.addListener("idle", () => {
            const bounds = map.getBounds();
            if (!bounds) return;
            const sw = bounds.getSouthWest(),
              ne = bounds.getNorthEast();
            viewportListener.current?.({
              south: sw.lat(),
              west: sw.lng(),
              north: ne.lat(),
              east: ne.lng(),
            });
          });
          cleanup = () => {
            listener.remove();
            moved.remove();
            g.event.clearInstanceListeners(map);
          };
        }
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      resize?.disconnect();
      cleanup();
      drawCurrentPins.current = null;
      markers.forEach((m) => m.setMap(null));
    };
  }, [key, failed, lat, lng, onPick, zoom, pointLabel, initialBounds, selectReports]);
  return (
    <div className="map-frame">
      {key && !failed ? (
        <div ref={ref} style={{ height: "100%" }} />
      ) : (
        <LeafletMap
          lat={lat}
          lng={lng}
          issues={issues}
          onPick={onPick}
          zoom={zoom}
          pointLabel={pointLabel}
          onSelect={selectReports}
          initialBounds={initialBounds}
          onViewportChange={onViewportChange}
        />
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
