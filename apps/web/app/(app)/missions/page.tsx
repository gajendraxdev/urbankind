import { DiscoveryEmpty } from "@/components/discovery-empty";
import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { MissionCard, PageHeading } from "@/components/ui";
import { api, publicViewer } from "@/lib/server-api";
import { canManageOrganisation, isUpcomingMission } from "@/lib/discovery-content";
import type { Mission } from "@/lib/types";
import Link from "next/link";
export default async function Missions({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const [{ missions }, user] = await Promise.all([
    api<{ missions: Mission[] }>(`/missions${scope}`),
    publicViewer(),
  ]);
  const now = Date.now();
  const upcoming = missions.filter((mission) => isUpcomingMission(mission, now));
  const past = missions.filter((mission) => !isUpcomingMission(mission, now));
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="together"
        eyebrow="VOLUNTEER MISSIONS"
        title="Find a volunteer mission."
        description="Opportunities to give your time and skills."
        action={
          missions.length && canManageOrganisation(user) ? (
            <Link className="btn-quiet" href="/workspace">
              Organise a mission
            </Link>
          ) : undefined
        }
      />
      {upcoming.length ? (
        <div className="grid-2">
          {upcoming.map((m) => (
            <MissionCard key={m.slug} mission={m} />
          ))}
        </div>
      ) : past.length ? (
        <p className="muted">
          No upcoming volunteer missions in this view. Past and closed missions are listed below.
        </p>
      ) : (
        <DiscoveryEmpty kind="missions" />
      )}
      {past.length ? (
        <details className="mission-archive">
          <summary>Past and closed missions ({past.length})</summary>
          <div className="grid-2">
            {past.map((mission) => (
              <MissionCard key={mission.slug} mission={mission} />
            ))}
          </div>
        </details>
      ) : null}
    </>
  );
}
