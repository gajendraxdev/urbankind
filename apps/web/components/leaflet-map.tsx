"use client";
import type { ReportMapBounds, ReportMapPoint } from "@urbankind/shared";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { divIcon, type Marker as LeafletMarker } from "leaflet";
import {
  clusterLabel,
  clusterReports,
  createPhotoPin,
  type ReportCluster,
} from "@/lib/map-markers";
import { CircleMarker, Marker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
function Controls({
  lat,
  lng,
  onPick,
  issues,
  onZoom,
  zoom,
  initialBounds,
  onViewportChange,
}: {
  lat: number;
  lng: number;
  onPick?: (lat: number, lng: number) => void;
  issues: ReportMapPoint[];
  onZoom: (zoom: number) => void;
  zoom?: number;
  initialBounds?: ReportMapBounds | null;
  onViewportChange?: (bounds: ReportMapBounds) => void;
}) {
  const map = useMap();
  const startupIssues = useRef(issues);
  const reportViewport = () => {
    const bounds = map.getBounds();
    onViewportChange?.({
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
    });
  };
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useMapEvents({
    click: (e) => onPick?.(e.latlng.lat, e.latlng.lng),
    zoomend: () => onZoom(map.getZoom()),
    moveend: reportViewport,
  });
  useEffect(() => {
    map.setView([lat, lng], zoom ?? (onPick ? 15 : 12));
    if (!onPick && (initialBounds || startupIssues.current.length > 1))
      map.fitBounds(
        initialBounds
          ? [
              [initialBounds.south, initialBounds.west],
              [initialBounds.north, initialBounds.east],
            ]
          : startupIssues.current.map((i) => [i.lat, i.lng] as [number, number]),
        { padding: [35, 35], maxZoom: 15 },
      );
    reportViewport();
  }, [map, lat, lng, onPick, zoom, initialBounds]);
  return null;
}
const emptyIssues: ReportMapPoint[] = [];
export default function LeafletMap({
  lat,
  lng,
  issues = emptyIssues,
  onPick,
  onSelect,
  zoom: initialZoom,
  pointLabel,
  initialBounds,
  onViewportChange,
}: {
  lat: number;
  lng: number;
  issues?: ReportMapPoint[];
  onPick?: (lat: number, lng: number) => void;
  onSelect: (issues: ReportMapPoint[], marker: HTMLElement | null) => void;
  zoom?: number;
  pointLabel?: string;
  initialBounds?: ReportMapBounds | null;
  onViewportChange?: (bounds: ReportMapBounds) => void;
}) {
  const [zoom, setZoom] = useState(initialZoom ?? (onPick ? 15 : 12));
  const groups = useMemo(() => clusterReports(issues, zoom), [issues, zoom]);
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={initialZoom ?? (onPick ? 15 : 12)}
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Controls
        lat={lat}
        lng={lng}
        onPick={onPick}
        issues={issues}
        zoom={initialZoom}
        onZoom={setZoom}
        initialBounds={initialBounds}
        onViewportChange={onViewportChange}
      />
      {onPick || pointLabel ? (
        <CircleMarker
          center={[lat, lng]}
          radius={10}
          pathOptions={{ color: "#fff", weight: 3, fillColor: "#173e31", fillOpacity: 1 }}
        />
      ) : (
        groups.map((group) => <PhotoMarker key={group.id} group={group} onSelect={onSelect} />)
      )}
    </MapContainer>
  );
}

function PhotoMarker({
  group,
  onSelect,
}: {
  group: ReportCluster;
  onSelect: (issues: ReportMapPoint[], marker: HTMLElement | null) => void;
}) {
  const marker = useRef<LeafletMarker>(null);
  useEffect(() => {
    const element = marker.current?.getElement();
    const open = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      onSelect(group.issues, element ?? null);
    };
    element?.addEventListener("keydown", open);
    return () => element?.removeEventListener("keydown", open);
  }, [group, onSelect]);
  const icon = useMemo(
    () =>
      divIcon({
        html: createPhotoPin(group),
        className: "leaflet-photo-marker",
        iconSize: [52, 52],
        iconAnchor: [26, 26],
      }),
    [group],
  );
  return (
    <Marker
      ref={marker}
      position={[group.lat, group.lng]}
      icon={icon}
      title={clusterLabel(group)}
      alt={clusterLabel(group)}
      keyboard
      eventHandlers={{ click: (e) => onSelect(group.issues, e.target.getElement()) }}
    />
  );
}
