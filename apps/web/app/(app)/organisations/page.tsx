import { DiscoveryScope } from "@/components/discovery-scope";
import { EmptyState, OrgCard, PageHeading } from "@/components/ui";
import { api } from "@/lib/server-api";
import type { Org } from "@/lib/types";
import Link from "next/link";

export default async function Organisations({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = (await searchParams).scope === "everywhere" ? "?scope=everywhere" : "";
  const { organisations } = await api<{ organisations: Org[] }>(`/organisations${scope}`);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        module="connect"
        eyebrow="YOUR LOCAL CHANGEMAKERS"
        title="Good people. Shared purpose."
        description="Meet the NGOs, trusts and community groups turning care into action in communities near and far."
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
        <EmptyState
          icon="building"
          title="Help build your city’s circle."
          description="No organisations have joined this community yet. Give your group a home here."
          href="/organisations/new"
          label="Register your organisation"
        />
      )}
    </>
  );
}
