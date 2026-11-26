"use client";
import type { Issue } from "@/lib/types";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
function Controls({
  lat,
  lng,
  onPick,
  issues,
}: {
  lat: number;
  lng: number;
  onPick?: (lat: number, lng: number) => void;
  issues: Issue[];
}) {
  const map = useMap();
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  useEffect(() => {
    map.setView([lat, lng], onPick ? 15 : 12);
    if (!onPick && issues.length > 1)
      map.fitBounds(
        issues.map((i) => [i.lat, i.lng] as [number, number]),
        { padding: [35, 35], maxZoom: 15 },
      );
  }, [map, lat, lng, onPick, issues]);
  return null;
}
const emptyIssues: Issue[] = [];
export default function LeafletMap({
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
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={onPick ? 15 : 12}
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Controls lat={lat} lng={lng} onPick={onPick} issues={issues} />
      {onPick ? (
        <CircleMarker
          center={[lat, lng]}
          radius={10}
          pathOptions={{ color: "#fff", weight: 3, fillColor: "#173e31", fillOpacity: 1 }}
        />
      ) : (
        issues.map((i) => (
          <CircleMarker
            key={i.slug}
            center={[i.lat, i.lng]}
            radius={9}
            pathOptions={{
              color: "white",
              weight: 2,
              fillColor:
                i.status === "verified_resolved"
                  ? "#6a9d53"
                  : i.severity === "high"
                    ? "#d67d53"
                    : "#275941",
              fillOpacity: 1,
            }}
          >
            <Popup>
              <Link href={`/issues/${i.slug}`}>{i.title}</Link>
              <small>
                {i.statusLabel} · {i.neighbourhood}
              </small>
            </Popup>
          </CircleMarker>
        ))
      )}
    </MapContainer>
  );
}
