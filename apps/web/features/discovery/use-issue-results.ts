"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { IssuePage } from "@/lib/types";

export function useIssueResults(initial: IssuePage, query: string) {
  const [page, setPage] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    request.current?.abort();
    request.current = null;
    setPage(initial);
    setBusy(false);
    setError("");
    return () => request.current?.abort();
  }, [initial, query]);
  async function loadMore() {
    if (!page.nextCursor || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    const params = new URLSearchParams(query);
    params.set("before", page.nextCursor);
    try {
      const next = await api<IssuePage>(`/issues?${params}`, { signal: controller.signal });
      if (!controller.signal.aborted)
        setPage((current) => ({
          ...next,
          issues: [...current.issues, ...next.issues].filter(
            (issue, index, all) => all.findIndex((other) => other.slug === issue.slug) === index,
          ),
        }));
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof Error ? error.message : "Could not load more reports. Please retry.",
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  return { page, busy, error, loadMore };
}
