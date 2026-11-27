import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { MissionCard, PageHeading } from "@/components/ui";
import { DiscoveryEmpty } from "@/components/discovery-empty";
import { ResourceCard, type ResourceRequest } from "@/features/community/resources";
import { rupee } from "@/lib/format";
import { api } from "@/lib/server-api";
import type { Mission } from "@/lib/types";
import Link from "next/link";

type Campaign = {
  slug: string;
  title: string;
  summary: string;
  raised: number;
  target: number;
  org: { slug: string; name: string };
};

export default async function Support({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const [{ missions }, { requests }] = await Promise.all([
    api<{ missions: Mission[] }>(`/missions${scope}`),
    api<{ requests: ResourceRequest[] }>(`/resource-requests${scope}`),
  ]);
  const slugs = [
    ...new Set(missions.flatMap((mission) => mission.campaigns.map((campaign) => campaign.slug))),
  ];
  const campaigns = (
    await Promise.all(
      slugs.map((s) => api<{ campaign: Campaign }>(`/campaigns/${s}`).catch(() => null)),
    )
  ).flatMap((c) => (c ? [c.campaign] : []));
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="give"
        eyebrow="GIVE WHAT YOU CAN"
        title="Support your community."
        description="Help with materials, skills or volunteer time."
      />
      <div className="section-head" id="requests">
        <h2>Materials & skills</h2>
      </div>
      {requests.length ? (
        <div className="grid-2">
          {requests.map((r) => (
            <ResourceCard key={r.id} request={r} />
          ))}
        </div>
      ) : (
        <DiscoveryEmpty kind="requests" />
      )}
      {campaigns.length ? (
        <>
          <div className="section-head" id="campaigns">
            <h2>Campaigns</h2>
          </div>
          <p className="banner">
            Campaign contributions are simulated. No money is collected or transferred.
          </p>
          <div className="grid-2">
            {campaigns.map((c) => (
              <article className="panel" key={c.slug}>
                <p className="kicker">DEMONSTRATION CAMPAIGN</p>
                <h2>{c.title}</h2>
                <p className="section-subtitle">{c.summary}</p>
                <p className="amount">{rupee(c.raised)}</p>
                <p className="fine">of {rupee(c.target)} · Simulated contributions</p>
                <div className="meter">
                  <span style={{ width: `${Math.min(100, (c.raised / c.target) * 100)}%` }} />
                </div>
                <Link className="text-link" href={`/give/${c.slug}`}>
                  See the campaign & budget
                </Link>
              </article>
            ))}
          </div>
        </>
      ) : null}
      {missions.length ? (
        <>
          <div className="section-head">
            <h2>Volunteer missions</h2>
          </div>
          <div className="grid-2">
            {missions.slice(0, 2).map((m) => (
              <MissionCard key={m.slug} mission={m} />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
