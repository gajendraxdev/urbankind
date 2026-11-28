"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export type CursorPage<T> = { items: T[]; total: number; nextCursor: string | null };
/** Read-only keyset collections; cursor interpretation stays on the server. */
export function useCursorResults<T extends { slug: string }>(
  initial: CursorPage<T>,
  query: string,
  path: string,
  field: string,
) {
  const [page, setPage] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    request.current?.abort();
    request.current = null;
    setPage(initial);
    setBusy(false);
    setError("");
    return () => request.current?.abort();
  }, [initial, query, path, field]);
  async function loadMore() {
    if (!page.nextCursor || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    const params = new URLSearchParams(query);
    params.set("before", page.nextCursor);
    try {
      const next = await api<Record<string, unknown>>(`${path}?${params}`, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      });
      if (!controller.signal.aborted)
        setPage((current) => {
          const seen = new Set<string>();
          return {
            items: [...current.items, ...(next[field] as T[])].filter((item) => {
              if (seen.has(item.slug)) return false;
              seen.add(item.slug);
              return true;
            }),
            total: Number(next.total),
            nextCursor: next.nextCursor as string | null,
          };
        });
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error && e.name !== "TimeoutError"
            ? e.message
            : "Loading timed out. Please try again.",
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
