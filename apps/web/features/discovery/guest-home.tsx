import Link from "next/link";
import { api } from "@/lib/server-api";
import { discoveryMapQuery, discoveryQuery } from "@/lib/discovery";
import type { Issue, Mission, Org } from "@/lib/types";
import { IssueCard, MissionCard, OrgCard, PageHeading } from "@/components/ui";
import { ReportMap } from "./report-map";
import { DiscoveryScope } from "@/components/discovery-scope";
import { DiscoveryEmpty } from "@/components/discovery-empty";
import { DiscoveryWelcome } from "@/components/discovery-welcome";
import { isUpcomingMission } from "@/lib/discovery-content";

export async function GuestHome({ scope }: { scope?: string }) {
  const query = await discoveryQuery(scope);
  const mapQuery = await discoveryMapQuery(query);
  const [{ issues }, missionData, { organisations }] = await Promise.all([
    api<{ issues: Issue[] }>(`/issues${query}`),
    api<{ missions: Mission[] }>(`/missions${query}`),
    api<{ organisations: Org[] }>(`/organisations${query}`),
  ]);
  const missions = missionData.missions.filter((mission) => isUpcomingMission(mission));
  const hasActivity = issues.length || missions.length || organisations.length;
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        icon="report"
        title="Community reports"
        description="See what needs attention and follow progress on local issues."
        action={
          hasActivity ? (
            <Link className="btn" href="/report">
              Report an issue
            </Link>
          ) : undefined
        }
      />
      <DiscoveryWelcome />
      {!issues.length ? <ReportMap query={mapQuery} /> : null}
      {!hasActivity ? <DiscoveryEmpty kind="community" /> : null}
      {issues.length ? (
        <>
          <div className="section-head">
            <div>
              <h2>Latest issues</h2>
            </div>
            <Link href={`/explore${query}`}>View all issues</Link>
          </div>
          <div className="split">
            <div>
              {issues.slice(0, 3).map((issue) => (
                <IssueCard key={issue.slug} issue={issue} />
              ))}
            </div>
            <ReportMap query={mapQuery} />
          </div>
        </>
      ) : null}
      {missions.length ? (
        <>
          <div className="section-head">
            <h2>Volunteer missions</h2>
            <Link href={`/missions${query}`}>All missions</Link>
          </div>
          <div className="grid-2">
            {missions.slice(0, 4).map((mission) => (
              <MissionCard key={mission.slug} mission={mission} />
            ))}
          </div>
        </>
      ) : null}
      {organisations.length ? (
        <>
          <div className="section-head">
            <h2>Community organisations</h2>
            <Link href={`/organisations${query}`}>All organisations</Link>
          </div>
          <div className="grid-3">
            {organisations.slice(0, 3).map((org) => (
              <OrgCard key={org.slug} org={org} />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
