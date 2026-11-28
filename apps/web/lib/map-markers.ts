import type { ReportMapPoint } from "@urbankind/shared";
import { photoSource } from "./photo-source.ts";

export type ReportCluster = { id: string; lat: number; lng: number; issues: ReportMapPoint[] };

/** Group nearby pins in screen-sized world-grid cells; these are not civic hotspots. */
export function clusterReports(issues: ReportMapPoint[], zoom: number): ReportCluster[] {
  const scale = 256 * 2 ** Math.max(0, Math.min(22, Number.isFinite(zoom) ? zoom : 12));
  const cells = new Map<string, ReportMapPoint[]>();
  for (const issue of issues) {
    if (
      issue.publicationStatus !== "published" ||
      !Number.isFinite(issue.lat) ||
      !Number.isFinite(issue.lng) ||
      Math.abs(issue.lat) > 90 ||
      Math.abs(issue.lng) > 180
    )
      continue;
    const sin = Math.sin((Math.max(-85.0511, Math.min(85.0511, issue.lat)) * Math.PI) / 180);
    const x = ((issue.lng + 180) / 360) * scale;
    const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
    const id = `${Math.floor(x / 68)}:${Math.floor(y / 68)}`;
    const cell = cells.get(id) ?? [];
    cell.push(issue);
    cells.set(id, cell);
  }
  return [...cells.entries()].map(([id, reports]) => ({
    id,
    lat: reports.reduce((sum, i) => sum + i.lat, 0) / reports.length,
    lng: reports.reduce((sum, i) => sum + i.lng, 0) / reports.length,
    issues: reports,
  }));
}

export function pinTone(issue: ReportMapPoint) {
  return issue.status === "verified_resolved"
    ? "resolved"
    : issue.severity === "high"
      ? "urgent"
      : "open";
}

export function clusterTone(cluster: ReportCluster) {
  if (cluster.issues.every((issue) => pinTone(issue) === "resolved")) return "resolved";
  return cluster.issues.some((issue) => pinTone(issue) === "urgent") ? "urgent" : "open";
}

/** Native DOM content is shared by both map SDKs. No submitted text is parsed as HTML. */
export function createPhotoPin(cluster: ReportCluster) {
  const issue = cluster.issues[0];
  const tone = clusterTone(cluster);
  const pin = document.createElement("span");
  pin.className = "map-photo-pin";
  pin.dataset.tone = tone;
  const fallback = document.createElement("span");
  fallback.className = "map-photo-fallback";
  fallback.textContent = "⌖";
  fallback.setAttribute("aria-hidden", "true");
  pin.append(fallback);
  if (issue.photo) {
    const image = document.createElement("img");
    image.src = photoSource(issue.photo, "thumb");
    image.alt = "";
    image.width = 48;
    image.height = 48;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => image.remove(), { once: true });
    pin.append(image);
  }
  const badge = document.createElement("span");
  badge.className = "map-pin-badge";
  badge.textContent =
    cluster.issues.length > 1
      ? String(cluster.issues.length)
      : tone === "resolved"
        ? "✓"
        : tone === "urgent"
          ? "!"
          : "•";
  badge.setAttribute("aria-hidden", "true");
  pin.append(badge);
  return pin;
}

export function clusterLabel(cluster: ReportCluster) {
  return cluster.issues.length > 1
    ? `${cluster.issues.length} community reports. Show reports.`
    : `${cluster.issues[0].title}. ${cluster.issues[0].statusLabel}. Show report preview.`;
}
