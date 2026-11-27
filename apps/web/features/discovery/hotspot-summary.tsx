import { api } from "@/lib/server-api";
import { Icon } from "@/components/icons";

export async function HotspotSummary({ query }: { query: string }) {
  // This optional summary must never prevent the report list from rendering.
  const data = await api<{
    hotspots: { x: number; y: number; reports: number; neighbourhood: string }[];
  }>(`/hotspots${query}`, { signal: AbortSignal.timeout(3000) }).catch(() => null);
  if (!data?.hotspots.length) return null;
  return (
    <section className="hotspot-strip">
      <span className="feature-icon">
        <Icon name="community" />
      </span>
      <div>
        <p className="kicker">PLACES WE’RE PAYING ATTENTION TO</p>
        <p className="fine">Nearby open reports, grouped by approximate map area.</p>
      </div>
      <div className="hotspot-pills">
        {data.hotspots.slice(0, 3).map((h) => (
          <span key={`${h.x}:${h.y}`}>
            <strong>{h.neighbourhood}</strong>
            <small>{h.reports} open reports</small>
          </span>
        ))}
      </div>
    </section>
  );
}
