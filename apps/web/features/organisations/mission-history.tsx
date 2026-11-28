"use client";
import { useMemo } from "react";
import type { Mission } from "@/lib/types";
import { MissionCard } from "@/components/ui";
import { useCursorResults } from "@/features/discovery/use-cursor-results";

export function MissionHistory({
  initial,
  slug,
  limit,
}: {
  initial: { missions: Mission[]; total: number; nextCursor: string | null };
  slug: string;
  limit: number;
}) {
  const first = useMemo(
    () => ({ items: initial.missions, total: initial.total, nextCursor: initial.nextCursor }),
    [initial],
  );
  const { page, busy, error, loadMore } = useCursorResults(
    first,
    `limit=${limit}`,
    `/organisations/${slug}/missions`,
    "missions",
  );
  return (
    <>
      <div className="grid-2">
        {page.items.map((m) => (
          <MissionCard key={m.slug} mission={m} />
        ))}
      </div>
      <div className="collection-pagination" aria-busy={busy}>
        <p className="fine" role="status">
          Showing {page.items.length} of {page.total} missions
        </p>
        {error ? (
          <p className="banner bad" role="alert">
            {error}
          </p>
        ) : null}
        {page.nextCursor ? (
          <button
            className="btn-quiet"
            type="button"
            disabled={busy}
            onClick={() => void loadMore()}
          >
            {busy ? "Loading missions…" : "Load more missions"}
          </button>
        ) : null}
      </div>
    </>
  );
}
