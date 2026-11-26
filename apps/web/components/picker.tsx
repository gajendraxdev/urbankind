"use client";
import { MapSurface } from "./map-surface";
export function PinPicker({
  lat,
  lng,
  onPick,
}: {
  lat: number;
  lng: number;
  onPick: (lat: number, lng: number) => void;
}) {
  return <MapSurface lat={lat} lng={lng} onPick={onPick} />;
}
