"use client";
import { api } from "@/lib/api";
import { loadGoogleMaps } from "@/lib/google-maps";
import type { Issue } from "@/lib/types";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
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
  useEffect(() => {
    api<{ mapsKey: string }>("/integrations")
      .then((c) => setKey(c.mapsKey))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!key || !ref.current) return;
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
        });
        if (!onPick && issues.length > 1)
          map.fitBounds(
            {
              north: Math.max(...issues.map((i) => i.lat)),
              south: Math.min(...issues.map((i) => i.lat)),
              east: Math.max(...issues.map((i) => i.lng)),
              west: Math.min(...issues.map((i) => i.lng)),
            },
            40,
          );
        if (onPick) {
          const marker = new g.Marker({ map, position: { lat, lng } });
          markers.push(marker);
          const listener = map.addListener("click", (e) => onPick(e.latLng.lat(), e.latLng.lng()));
          cleanup = () => listener.remove();
        } else
          for (const i of issues) {
            const marker = new g.Marker({
              map,
              position: { lat: i.lat, lng: i.lng },
              title: i.title,
            });
            markers.push(marker);
            marker.addListener("click", () => {
              window.location.href = `/issues/${i.slug}`;
            });
          }
      })
      .catch(() => setFailed(true));
    return () => {
      alive = false;
      cleanup();
      markers.forEach((m) => m.setMap(null));
    };
  }, [key, lat, lng, issues, onPick]);
  return (
    <div className="map-frame">
      {key && !failed ? (
        <div ref={ref} style={{ height: "100%" }} />
      ) : (
        <LeafletMap lat={lat} lng={lng} issues={issues} onPick={onPick} />
      )}
    </div>
  );
}
