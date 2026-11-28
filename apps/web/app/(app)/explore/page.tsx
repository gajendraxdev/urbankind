import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { ExploreBoard } from "@/components/explore";
import { api } from "@/lib/server-api";
import type { IssuePage } from "@/lib/types";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { issueFilters, setIssueFilters } from "@/lib/issue-query";
import { HotspotSummary } from "@/features/discovery/hotspot-summary";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    scope?: string;
    category?: string;
    state?: string;
    q?: string;
    limit?: string;
  }>;
}) {
  const input = await searchParams;
  const scope = await discoveryQuery(input.scope);
  const filters = issueFilters(input);
  const query = setIssueFilters(new URLSearchParams(scope), filters);
  const city = (await cookies()).get("uk_city")?.value;
  if (!scope && city) query.set("city", city);
  const data = await api<IssuePage>(`/issues?${query}`);
  return (
    <>
      <DiscoveryScope />
      <ExploreBoard initial={data} filters={filters} queryString={query.toString()} />
      <Suspense fallback={null}>
        <HotspotSummary query={scope} />
      </Suspense>
    </>
  );
}
