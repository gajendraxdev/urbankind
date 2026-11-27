import { CityMap } from "@/components/map";

import { IssueCard, MissionCard, OrgCard, PageHeading } from "@/components/ui";
import { DiscoveryEmpty } from "@/components/discovery-empty";

import { Icon } from "@/components/icons";

import { api, publicViewer } from "@/lib/server-api";

import type { HomePayload } from "@/lib/types";
import { GuestHome } from "@/features/discovery/guest-home";

import Link from "next/link";

export default async function CityPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const signedIn = !!(await publicViewer());
  if (!signedIn) return <GuestHome scope={(await searchParams).scope} />;
  const home = await api<HomePayload>("/home");
  const places = [home.featured, ...home.issues].filter((i) => i != null);
  const hasActivity = places.length || home.missions.length || home.organisations.length;
  return (
    <>
      <PageHeading
        icon="home"
        eyebrow={`${home.city.toUpperCase()} · YOUR COMMUNITY`}
        title="Your community."
        description="Local reports, volunteer missions and organisations."
        action={
          hasActivity ? (
            <Link className="btn" href="/report">
              <Icon name="plus" />
              Report an issue
            </Link>
          ) : undefined
        }
      />

      {Object.values(home.stats).some((n) => n > 0) ? (
        <div className="stat-cards">
          {(
            [
              ["/explore", "Issues reported", home.stats.issues, "report"],
              ["/explore", "Verified resolutions", home.stats.resolved, "impact"],
              ["/missions", "Volunteer registrations", home.stats.volunteers, "volunteer"],
              ["/organisations", "Verified organisations", home.stats.organisations, "building"],
            ] as const
          ).map(([href, label, n, icon]) => (
            <Link key={String(label)} href={String(href)}>
              <span className="stat-top">
                {label}
                <Icon name={icon} />
              </span>
              <strong>{n}</strong>
              <small>Community activity</small>
            </Link>
          ))}
        </div>
      ) : null}

      <div className="section-head">
        <div>
          <h2>Local reports</h2>
        </div>
        <Link href="/explore">View city map</Link>
      </div>

      {places.length ? (
        <div className="split">
          <div>
            {places.slice(0, 4).map((i) => (
              <IssueCard key={i.slug} issue={i} />
            ))}
          </div>
          <CityMap issues={places} />
        </div>
      ) : (
        <>
          <CityMap issues={places} />
          {!hasActivity ? (
            <DiscoveryEmpty kind="community" everywhereHref="/explore?scope=everywhere" />
          ) : null}
        </>
      )}

      {home.missions.length ? (
        <>
          <div className="section-head">
            <div>
              <h2>Volunteer missions</h2>
            </div>
            <Link href="/missions">All missions</Link>
          </div>
          <div className="grid-2">
            {home.missions.slice(0, 2).map((m) => (
              <MissionCard key={m.slug} mission={m} />
            ))}
          </div>
        </>
      ) : null}

      {home.organisations.length ? (
        <>
          <div className="section-head">
            <h2>Local organisations</h2>
            <Link href="/organisations">All organisations</Link>
          </div>
          <div className="grid-3">
            {home.organisations.map((o) => (
              <OrgCard key={o.slug} org={o} />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
