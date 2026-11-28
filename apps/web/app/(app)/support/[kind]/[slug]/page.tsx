import { notFound } from "next/navigation";
import type { SupportKind, SupportTarget } from "@urbankind/shared";
import { api } from "@/lib/server-api";
import { SupportOverview } from "@/features/support/support-overview";
import { donationAmount } from "@/features/support/support-model";

export default async function SupportPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; slug: string }>;
  searchParams: Promise<{ amount?: string }>;
}) {
  const { kind, slug } = await params;
  if (!["organisation", "mission", "campaign"].includes(kind)) notFound();
  const target = await api<SupportTarget>(
    `/support/${kind as SupportKind}/${encodeURIComponent(slug)}`,
  );
  const query = await searchParams;
  return <SupportOverview target={target} initialAmount={donationAmount(query.amount) ?? 500} />;
}
