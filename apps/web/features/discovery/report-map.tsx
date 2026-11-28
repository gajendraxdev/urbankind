"use client";

import { useEffect, useState } from "react";
import { CityMap } from "@/components/map";
import { api } from "@/lib/api";
import type { Issue } from "@/lib/types";
import { issueMapQuery } from "@/lib/issue-query";

type MapResults = { issues: Issue[]; total: number; limit: number; truncated: boolean };

/** Map coverage is independent of list pages and Home's short issue preview. */
export function ReportMap({ query, emptyMessage }: { query: string; emptyMessage?: string }) {
  const key = issueMapQuery(query);
  const [result, setResult] = useState<{ key: string; data: MapResults } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<MapResults>(`/issues/map?${key}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ key, data });
          setFailure(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setFailure({ key, message: "Could not load report locations. Please retry." });
      });
    return () => controller.abort();
  }, [key, attempt]);
  const data = result?.key === key ? result.data : null;
  const error = failure?.key === key ? failure.message : null;
  if (!data)
    return (
      <section className="discovery-map" aria-label="Community report map">
        <div className="map-loading" role={error ? "alert" : "status"}>
          {error ? (
            <div className="form-stack">
              <p>{error}</p>
              <button
                type="button"
                className="btn-quiet"
                onClick={() => {
                  setFailure(null);
                  setAttempt((value) => value + 1);
                }}
              >
                Retry map
              </button>
            </div>
          ) : (
            "Loading report locations…"
          )}
        </div>
      </section>
    );
  return (
    <div>
      <CityMap issues={data.issues} emptyMessage={emptyMessage} />
      {data.truncated ? (
        <p className="fine" role="status">
          Showing {data.issues.length} of {data.total} locations across statuses. Narrow your
          filters for more detail.
        </p>
      ) : null}
    </div>
  );
}
