import type { ReportMapBounds } from "@urbankind/shared";

const longitude = (value: number) => ((((value + 180) % 360) + 360) % 360) - 180;
/** SDKs can expose wrapped longitudes outside the normal world range. */
export function mapViewport(bounds: ReportMapBounds): ReportMapBounds | null {
  if (!Object.values(bounds).every(Number.isFinite)) return null;
  if (bounds.north < bounds.south) return null;
  const world = Math.abs(bounds.east - bounds.west) >= 359.99999;
  const round = (value: number) => Number(value.toFixed(5));
  return {
    south: round(Math.min(90, Math.max(-90, bounds.south))),
    north: round(Math.max(-90, Math.min(90, bounds.north))),
    west: world ? -180 : round(longitude(bounds.west)),
    east: world ? 180 : round(longitude(bounds.east)),
  };
}

export function viewportQuery(query: string, bounds: ReportMapBounds) {
  const params = new URLSearchParams(query);
  for (const [edge, value] of Object.entries(bounds)) params.set(edge, String(value));
  return params.toString();
}
