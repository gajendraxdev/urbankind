import { DiscoveryScope } from "@/components/discovery-scope";
import { EmptyState, MissionCard, PageHeading } from "@/components/ui";
import { api } from "@/lib/server-api";
import type { Mission } from "@/lib/types";
import Link from "next/link";
export default async function Missions({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = (await searchParams).scope === "everywhere" ? "?scope=everywhere" : "";
  const { missions } = await api<{ missions: Mission[] }>(`/missions${scope}`);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="together"
        eyebrow="VOLUNTEER MISSIONS"
        title="A little of your time. A lot of good."
        description="Find a cause that feels close to home. Show up, bring your skills, and leave your neighbourhood a little better."
        action={
          <Link className="btn-quiet" href="/workspace">
            Organise a mission
          </Link>
        }
      />
      {missions.length ? (
        <div className="grid-2">
          {missions.map((m) => (
            <MissionCard key={m.slug} mission={m} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon="flag"
          title="Good things are on the horizon."
          description="No missions have been published in this view yet. Your organisation could create the first one."
          href="/workspace"
          label="Start a community mission"
        />
      )}
    </>
  );
}
