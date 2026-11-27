"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { ReactNode } from "react";
import { CollectionRefresh } from "@/components/collection-refresh";
import { readCollectionWindow, type CollectionPage } from "@/lib/collection-window";

export type { CollectionPage } from "@/lib/collection-window";
/** Client-side rendering callback is supplied by feature components, never across an RSC boundary. */
export function PagedList<T>({
  initial,
  path,
  field,
  render,
  renderAll,
  keyOf,
  className,
}: {
  initial: CollectionPage<T>;
  path: string;
  field: string;
  render: (item: T) => ReactNode;
  renderAll?: (items: T[]) => ReactNode;
  keyOf: (item: T) => string | number;
  className?: string;
}) {
  const [page, setPage] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const currentPage = useRef(initial);
  const source = useRef({ initial, path });
  const [notice, setNotice] = useState("");
  function commit(next: CollectionPage<T>) {
    currentPage.current = next;
    setPage(next);
  }
  async function refresh(first?: CollectionPage<T>, saved = false) {
    request.current?.abort();
    const c = new AbortController();
    request.current = c;
    const boundary = currentPage.current.nextCursor;
    setBusy(true);
    setError("");
    if (saved) setNotice("Changes saved.");
    try {
      const next = await readCollectionWindow(
        async (cursor) => {
          const separator = path.includes("?") ? "&" : "?";
          const result = await api<Record<string, unknown>>(
            `${path}${cursor == null ? "" : `${separator}before=${cursor}`}`,
            { signal: c.signal },
          );
          return {
            items: result[field] as T[],
            total: Number(result.total),
            nextCursor: result.nextCursor as number | null,
          };
        },
        boundary,
        keyOf,
        first,
      );
      if (!c.signal.aborted) commit(next);
    } catch (e) {
      if (!c.signal.aborted)
        setError(e instanceof Error ? e.message : "Could not refresh this list.");
    } finally {
      if (request.current === c) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    const previous = source.current;
    source.current = { initial, path };
    if (previous.path !== path) {
      request.current?.abort();
      request.current = null;
      commit(initial);
      setBusy(false);
      setError("");
      setNotice("");
    } else if (previous.initial !== initial) {
      void refresh(initial);
    }
  }, [initial, path]);
  useEffect(() => () => request.current?.abort(), []);
  async function more() {
    if (page.nextCursor == null || request.current) return;
    const c = new AbortController();
    request.current = c;
    setBusy(true);
    setError("");
    try {
      const separator = path.includes("?") ? "&" : "?";
      const next = await api<Record<string, unknown>>(
        `${path}${separator}before=${page.nextCursor}`,
        { signal: c.signal },
      );
      if (!c.signal.aborted)
        commit({
          items: [...currentPage.current.items, ...(next[field] as T[])].filter(
            (item, i, all) => all.findIndex((v) => keyOf(v) === keyOf(item)) === i,
          ),
          total: Number(next.total),
          nextCursor: next.nextCursor as number | null,
        });
    } catch (e) {
      if (!c.signal.aborted)
        setError(e instanceof Error ? e.message : "Could not load more items.");
    } finally {
      if (request.current === c) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <CollectionRefresh.Provider value={() => refresh(undefined, true)}>
      <div className={className}>
        {renderAll
          ? renderAll(page.items)
          : page.items.map((item) => <div key={keyOf(item)}>{render(item)}</div>)}
      </div>
      <div className="collection-pagination">
        {notice ? <p role="status">{notice}</p> : null}
        <p className="fine" role="status">
          Showing {page.items.length} of {page.total}
        </p>
        {error ? (
          <div className="banner bad" role="alert">
            <p>{error}</p>
            <button className="text-link" disabled={busy} onClick={() => void refresh()}>
              Refresh loaded results
            </button>
          </div>
        ) : null}
        {page.nextCursor != null ? (
          <button className="btn-quiet" disabled={busy} onClick={() => void more()}>
            {busy ? "Loading…" : "Load more"}
          </button>
        ) : null}
      </div>
    </CollectionRefresh.Provider>
  );
}
