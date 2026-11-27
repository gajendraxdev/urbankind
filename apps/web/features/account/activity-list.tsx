"use client";
import Link from "next/link";
import { IssueCard, MissionCard } from "@/components/ui";
import { PagedList, type CollectionPage } from "@/features/discovery/paged-list";
import { rupee } from "@/lib/format";
import type { Issue, Mission } from "@/lib/types";
export type Gift = { id: number; slug: string; title: string; amount: number };
export function ReportActivity({ initial }: { initial: CollectionPage<Issue> }) {
  return (
    <PagedList
      initial={initial}
      path="/activity/reports"
      field="reports"
      keyOf={(i) => i.slug}
      render={(i) => <IssueCard issue={i} />}
    />
  );
}
export function MissionActivity({ initial }: { initial: CollectionPage<Mission> }) {
  return (
    <PagedList
      initial={initial}
      path="/activity/missions"
      field="missions"
      className="grid-2"
      keyOf={(m) => m.slug}
      render={(m) => <MissionCard mission={m} />}
    />
  );
}
export function GiftActivity({ initial }: { initial: CollectionPage<Gift> }) {
  return (
    <PagedList
      initial={initial}
      path="/activity/contributions"
      field="contributions"
      keyOf={(g) => g.id}
      render={(g) => (
        <div className="settings-row">
          <Link href={`/give/${g.slug}`}>{g.title}</Link>
          <span className="pill">{rupee(g.amount)} · Simulated</span>
        </div>
      )}
    />
  );
}
