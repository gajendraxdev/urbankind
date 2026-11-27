import { DiscoveryEmpty } from "@/components/discovery-empty";
import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { PageHeading } from "@/components/ui";
import { api } from "@/lib/server-api";
import type { Org } from "@/lib/types";
import Link from "next/link";
import { OrganisationList } from "@/features/discovery/collections";

export default async function Organisations({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const { organisations, total, nextCursor } = await api<{
    organisations: Org[];
    total: number;
    nextCursor: number | null;
  }>(`/organisations${scope}`);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="connect"
        title="Organisations"
        description="Find NGOs, trusts, community groups and public authorities."
        action={
          organisations.length ? (
            <Link className="btn" href="/organisations/new">
              Create organisation
            </Link>
          ) : undefined
        }
      />
      {organisations.length ? (
        <OrganisationList
          path={`/organisations${scope}`}
          initial={{ items: organisations, total, nextCursor }}
        />
      ) : (
        <DiscoveryEmpty kind="organisations" />
      )}
    </>
  );
}
