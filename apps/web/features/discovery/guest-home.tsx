import Link from "next/link";
import { api } from "@/lib/server-api";
import { discoveryQuery } from "@/lib/discovery";
import type { Issue, Mission, Org } from "@/lib/types";
import { IssueCard, MissionCard, OrgCard, PageHeading } from "@/components/ui";
import { CityMap } from "@/components/map";
import { DiscoveryScope } from "@/components/discovery-scope";
import { DiscoveryEmpty } from "@/components/discovery-empty";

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
        title="A place to start making a difference."
        description="Explore what neighbours have shared and find people turning care into action. Sign in when you’re ready to take part."
      />
      {!issues.length ? <CityMap issues={issues} /> : null}
      {!hasActivity ? (
        <DiscoveryEmpty
          compact
          title="Your community’s next chapter starts with you."
          description="No published reports, missions or organisations are available in this view yet. Share something that needs attention, or discover another community."
        />
      ) : null}
      {issues.length ? (
        <>
          <div className="section-head">
            <div>
              <h2>What neighbours have noticed.</h2>
              <p className="muted">
                Published community reports. Tap a photo pin to take a closer look.
              </p>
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
            <h2>Make a little time for good.</h2>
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
            <h2>Good people. Shared purpose.</h2>
            <Link href={`/organisations${query}`}>All organisations</Link>
          </div>
          <div className="grid-3">
            {organisations.slice(0, 3).map((org) => (
              <OrgCard key={org.slug} org={org} />
            ))}
          </div>
        </>
      ) : null}
      <section className="visitor-invitation">
        <div>
          <p className="kicker">YOU HAVE A PART TO PLAY</p>
          <h2>Start with one small action.</h2>
          <p>Report an issue, give your time or connect your organisation with people who care.</p>
        </div>
        <Link className="btn" href="/signup?next=%2Fcity">
          Join your community
        </Link>
        <Link className="text-link" href="/#how">
          See how it works
        </Link>
      </section>
    </>
  );
}
