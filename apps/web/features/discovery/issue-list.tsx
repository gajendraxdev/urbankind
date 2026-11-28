"use client";
import { IssueCard } from "@/components/ui";
import type { IssuePage } from "@/lib/types";
import { useIssueResults } from "./use-issue-results";

export function IssueList({ initial, path }: { initial: IssuePage; path: string }) {
  const { page, busy, error, loadMore } = useIssueResults(initial, `limit=${initial.limit}`, path);
  return (
    <>
      {page.issues.map((issue) => (
        <IssueCard key={issue.slug} issue={issue} />
      ))}
      <div className="collection-pagination" aria-busy={busy}>
        <p className="fine" role="status">
          Showing {page.issues.length} of {page.total} issues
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
            {busy ? "Loading reports…" : "Load more issues"}
          </button>
        ) : null}
      </div>
    </>
  );
}
