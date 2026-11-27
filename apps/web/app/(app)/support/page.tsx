import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { PageHeading } from "@/components/ui";
import { DiscoveryEmpty } from "@/components/discovery-empty";
import type { ResourceRequest } from "@/features/community/resources";
import { ResourceList, CampaignList, type CampaignSummary } from "@/features/discovery/collections";
import { api } from "@/lib/server-api";
import Link from "next/link";
export default async function Support({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const [resources, campaigns] = await Promise.all([
    api<{ requests: ResourceRequest[]; total: number; nextCursor: number | null }>(
      `/resource-requests${scope}`,
    ),
    api<{ campaigns: CampaignSummary[]; total: number; nextCursor: number | null }>(
      `/campaigns${scope}`,
    ),
  ]);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="give"
        title="Support community action"
        description="Help with materials, skills or volunteer time."
      />
      <div className="section-head" id="requests">
        <h2>Materials & skills</h2>
      </div>
      {resources.requests.length ? (
        <ResourceList
          path={`/resource-requests${scope}`}
          initial={{
            items: resources.requests,
            total: resources.total,
            nextCursor: resources.nextCursor,
          }}
        />
      ) : (
        <DiscoveryEmpty kind="requests" />
      )}
      {campaigns.campaigns.length ? (
        <>
          <div className="section-head" id="campaigns">
            <h2>Campaigns</h2>
          </div>
          <p className="banner">
            Contributions are simulated. No money is collected or transferred.
          </p>
          <CampaignList
            path={`/campaigns${scope}`}
            initial={{
              items: campaigns.campaigns,
              total: campaigns.total,
              nextCursor: campaigns.nextCursor,
            }}
          />
        </>
      ) : null}
      <Link className="btn-quiet" href={`/missions${scope}`}>
        Find volunteer missions
      </Link>
    </>
  );
}
