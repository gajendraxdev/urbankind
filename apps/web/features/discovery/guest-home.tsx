import Link from "next/link";
import { api } from "@/lib/server-api";
import { discoveryQuery } from "@/lib/discovery";
import type { Issue, Mission, Org } from "@/lib/types";
import { IssueCard, MissionCard, OrgCard, PageHeading } from "@/components/ui";
import { CityMap } from "@/components/map";
import { DiscoveryScope } from "@/components/discovery-scope";
import { DiscoveryEmpty } from "@/components/discovery-empty";
import { DiscoveryWelcome } from "@/components/discovery-welcome";

export async function GuestHome({ scope }: { scope?: string }) {
  const query = await discoveryQuery(scope);
  const [{ issues }, { missions }, { organisations }] = await Promise.all([
    api<{ issues: Issue[] }>(`/issues${query}`),
    api<{ missions: Mission[] }>(`/missions${query}`),
    api<{ organisations: Org[] }>(`/organisations${query}`),
  ]);
  const hasActivity = issues.length || missions.length || organisations.length;
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        icon="community"
        eyebrow="SMALL ACTIONS. SHARED POSSIBILITIES."
        title="Around your community."
        description="Explore reports, volunteer missions and organisations."
      />
      <DiscoveryWelcome />
      {!issues.length ? <CityMap issues={issues} /> : null}
      {!hasActivity ? <DiscoveryEmpty kind="community" /> : null}
      {issues.length ? (
        <>
          <div className="section-head">
            <div>
              <h2>Community reports</h2>
            </div>
            <Link href={`/explore${query}`}>View all reports</Link>
          </div>
          <div className="split">
            <div>
              {issues.slice(0, 3).map((issue) => (
                <IssueCard key={issue.slug} issue={issue} />
              ))}
            </div>
            <CityMap issues={issues} />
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
