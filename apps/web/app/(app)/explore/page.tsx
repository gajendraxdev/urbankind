import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { ExploreBoard } from "@/components/explore";
import { api } from "@/lib/server-api";
import type { Issue } from "@/lib/types";
import { Icon } from "@/components/icons";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const [data, { hotspots }] = await Promise.all([
    api<{ issues: Issue[] }>(`/issues${scope}`),
    api<{ hotspots: { x: number; y: number; reports: number; neighbourhood: string }[] }>(
      `/hotspots${scope}`,
    ),
  ]);
  return (
    <>
      <DiscoveryScope />
      {hotspots.length ? (
        <section className="hotspot-strip">
          <span className="feature-icon">
            <Icon name="community" />
          </span>
          <div>
            <p className="kicker">PLACES WE’RE PAYING ATTENTION TO</p>
            <p className="fine">Nearby open reports, grouped by approximate map area.</p>
          </div>
          <div className="hotspot-pills">
            {hotspots.slice(0, 3).map((h) => (
              <span key={`${h.x}:${h.y}`}>
                <strong>{h.neighbourhood}</strong>
                <small>{h.reports} open reports</small>
              </span>
            ))}
          </div>
        </section>
      ) : null}
      <ExploreBoard issues={data.issues} />
    </>
  );
}
