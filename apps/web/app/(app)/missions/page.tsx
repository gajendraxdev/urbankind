import { DiscoveryEmpty } from "@/components/discovery-empty";
import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { MissionCard, PageHeading } from "@/components/ui";
import { api, publicViewer } from "@/lib/server-api";
import { canManageOrganisation } from "@/lib/discovery-content";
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
      {missions.length ? (
        <div className="grid-2">
          {missions.map((m) => (
            <MissionCard key={m.slug} mission={m} />
          ))}
        </div>
      ) : (
        <DiscoveryEmpty kind="missions" />
      )}
    </>
  );
}
