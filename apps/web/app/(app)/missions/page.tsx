import { DiscoveryEmpty } from "@/components/discovery-empty";
import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { PageHeading } from "@/components/ui";
import { api, publicViewer } from "@/lib/server-api";
import { canManageOrganisation } from "@/lib/discovery-content";
import { MissionList } from "@/features/discovery/collections";
import type { Mission } from "@/lib/types";
import Link from "next/link";
export default async function Missions({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const missionPath = `/missions${scope}${scope ? "&" : "?"}view=`;
  const [data, archive, user] = await Promise.all([
    api<{ missions: Mission[]; total: number; nextCursor: number | null }>(
      `${missionPath}upcoming`,
    ),
    api<{ missions: Mission[]; total: number; nextCursor: number | null }>(`${missionPath}archive`),
    publicViewer(),
  ]);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="together"
        title="Volunteer missions"
        description="Opportunities to give your time and skills."
        action={
          canManageOrganisation(user) ? (
            <Link className="btn-quiet" href="/workspace">
              Organise a mission
            </Link>
          ) : undefined
        }
      />
      {data.missions.length ? (
        <MissionList
          path={`${missionPath}upcoming`}
          upcoming
          initial={{ items: data.missions, total: data.total, nextCursor: data.nextCursor }}
        />
      ) : archive.total ? (
        <p className="muted">No upcoming missions in this view.</p>
      ) : (
        <DiscoveryEmpty kind="missions" />
      )}
      {archive.total ? (
        <details className="mission-archive">
          <summary>Past and closed missions ({archive.total})</summary>
          <MissionList
            path={`${missionPath}archive`}
            initial={{
              items: archive.missions,
              total: archive.total,
              nextCursor: archive.nextCursor,
            }}
          />
        </details>
      ) : null}
    </>
  );
}
