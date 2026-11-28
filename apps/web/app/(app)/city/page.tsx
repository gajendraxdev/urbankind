import { ReportMap } from "@/features/discovery/report-map";

import { IssueCard, MissionCard, OrgCard, PageHeading } from "@/components/ui";
import { DiscoveryEmpty } from "@/components/discovery-empty";

import { Icon } from "@/components/icons";

import { api, publicViewer } from "@/lib/server-api";

import type { HomePayload } from "@/lib/types";
import { GuestHome } from "@/features/discovery/guest-home";
import { discoveryMapQuery, discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { DiscoveryWelcome } from "@/components/discovery-welcome";

import Link from "next/link";

export default async function CityPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const signedIn = !!(await publicViewer());
  if (!signedIn) return <GuestHome scope={(await searchParams).scope} />;
  const scope = await discoveryQuery((await searchParams).scope);
  const mapQuery = await discoveryMapQuery(scope);
  const home = await api<HomePayload>(`/home${scope}`);
  const places = [home.featured, ...home.issues].filter((i) => i != null);
  const hasActivity = places.length || home.missions.length || home.organisations.length;
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        icon="report"
        title="Your community"
        description="See what needs attention and follow progress on local issues."
        action={
          hasActivity ? (
            <Link className="btn" href="/report">
              <Icon name="plus" />
              Report an issue
            </Link>
          ) : undefined
        }
      />
      <DiscoveryWelcome />

      <div className="section-head">
        <div>
          <h2>Latest issues</h2>
        </div>
        <Link href={`/explore${scope}`}>View all issues</Link>
      </div>

      {places.length ? (
        <div className="split">
          <div>
            {places.slice(0, 4).map((i) => (
              <IssueCard key={i.slug} issue={i} />
            ))}
          </div>
          <ReportMap query={mapQuery} />
        </div>
      ) : (
        <>
          <ReportMap query={mapQuery} />
          {!hasActivity ? (
            <DiscoveryEmpty kind="community" everywhereHref="/explore?scope=everywhere" />
          ) : null}
        </>
      )}

      {Object.values(home.stats).some((n) => n > 0) ? (
        <div className="stat-cards">
          {(
            [
              ["/explore", "Issues reported", home.stats.issues, "report"],
              ["/explore", "Verified resolutions", home.stats.resolved, "impact"],
              ["/missions", "Volunteer registrations", home.stats.volunteers, "volunteer"],
              ["/organisations", "Organisations", home.stats.organisations, "building"],
            ] as const
          ).map(([href, label, n, icon]) => (
            <Link key={String(label)} href={`${href}${scope}`}>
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

      {home.missions.length ? (
        <>
          <div className="section-head">
            <div>
              <h2>Volunteer missions</h2>
            </div>
            <Link href={`/missions${scope}`}>All missions</Link>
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
            <h2>Community organisations</h2>
            <Link href={`/organisations${scope}`}>All organisations</Link>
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
