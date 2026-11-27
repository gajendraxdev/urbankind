import { DiscoveryEmpty } from "@/components/discovery-empty";
import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { OrgCard, PageHeading } from "@/components/ui";
import { api } from "@/lib/server-api";
import type { Org } from "@/lib/types";
import Link from "next/link";

export default async function Organisations({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const { organisations } = await api<{ organisations: Org[] }>(`/organisations${scope}`);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="connect"
        eyebrow="YOUR LOCAL CHANGEMAKERS"
        title="Good people. Shared purpose."
        description="Meet the NGOs, trusts, community groups and public authorities turning care into action in communities near and far."
        action={
          <Link className="btn" href="/organisations/new">
            Register an organisation
          </Link>
        }
      />
      {organisations.length ? (
        <div className="grid-3">
          {organisations.map((o) => (
            <OrgCard key={o.slug} org={o} />
          ))}
        </div>
      ) : (
        <DiscoveryEmpty
          title="Help build your city’s circle."
          description="No organisations have joined this community yet. Give your group a home here."
        />
      )}
    </>
  );
}
