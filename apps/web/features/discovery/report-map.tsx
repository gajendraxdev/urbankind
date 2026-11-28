"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReportMapBounds, ReportMapPage } from "@urbankind/shared";
import { CityMap } from "@/components/map";
import { api } from "@/lib/api";
import { issueMapQuery } from "@/lib/issue-query";
import { mapViewport, viewportQuery } from "@/lib/map-viewport";
import { mapResults } from "@/lib/map-results";

/** A scope/filter change discards the old viewport and any responses still in flight. */
export function ReportMap({ query, emptyMessage }: { query: string; emptyMessage?: string }) {
  const key = issueMapQuery(query);
  const mount = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!mount.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActive(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(mount.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={mount}>
      {active ? (
        <ReportMapView key={key} query={key} emptyMessage={emptyMessage} />
      ) : (
        <div className="map-loading" aria-hidden="true" />
      )}
    </div>
  );
}

function ReportMapView({ query, emptyMessage }: { query: string; emptyMessage?: string }) {
  const [bootstrap, setBootstrap] = useState<ReportMapPage | null>(null);
  const [bootstrapError, setBootstrapError] = useState(false);
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);
  const [viewportRequest, setViewportRequest] = useState<string | null>(null);
  const [viewportResult, setViewportResult] = useState<{
    request: string;
    data: ReportMapPage;
  } | null>(null);
  const [viewportError, setViewportError] = useState<string | null>(null);
  const [viewportAttempt, setViewportAttempt] = useState(0);
  const lastViewport = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<ReportMapPage>(`/issues/map?${query}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setBootstrap(data);
          setBootstrapError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setBootstrapError(true);
      });
    return () => controller.abort();
  }, [query, bootstrapAttempt]);
  const onViewportChange = useCallback(
    (raw: ReportMapBounds) => {
      const bounds = mapViewport(raw);
      if (!bounds) return;
      const next = viewportQuery(query, bounds);
      if (next === lastViewport.current) return;
      lastViewport.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setViewportRequest(next);
        setViewportError(null);
      }, 300);
    },
    [query],
  );
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (!viewportRequest) return;
    const controller = new AbortController();
    api<ReportMapPage>(`/issues/map?${viewportRequest}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setViewportResult({ request: viewportRequest, data });
          setViewportError(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setViewportError(viewportRequest);
      });
    return () => controller.abort();
  }, [viewportRequest, viewportAttempt]);
  const center = useMemo(() => {
    if (bootstrap?.bounds)
      return {
        lat: (bootstrap.bounds.north + bootstrap.bounds.south) / 2,
        lng: (bootstrap.bounds.east + bootstrap.bounds.west) / 2,
      };
    return bootstrap?.issues[0]
      ? { lat: bootstrap.issues[0].lat, lng: bootstrap.issues[0].lng }
      : undefined;
  }, [bootstrap]);
  if (!bootstrap)
    return (
      <section className="discovery-map" aria-label="Community report map">
        <div className="map-loading" role={bootstrapError ? "alert" : "status"}>
          {bootstrapError ? (
            <div className="form-stack">
              <p>Could not load report locations.</p>
              <button
                type="button"
                className="btn-quiet"
                onClick={() => {
                  setBootstrapError(false);
                  setBootstrapAttempt((value) => value + 1);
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
  const { data, refreshing } = mapResults(bootstrap, viewportRequest, viewportResult);
  const failed = viewportRequest !== null && viewportError === viewportRequest;
  return (
    <div>
      <CityMap
        issues={data.issues}
        emptyMessage={
          viewportRequest ? "No reports in this map area. Pan or zoom out." : emptyMessage
        }
        initialBounds={bootstrap.bounds}
        center={center}
        onViewportChange={onViewportChange}
        hideCaption={refreshing || failed}
      />
      {refreshing || failed ? (
        <p className="fine" role={failed ? "alert" : "status"}>
          {failed ? (
            <>
              Could not update this area. Showing the previous results.{" "}
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setViewportError(null);
                  setViewportAttempt((value) => value + 1);
                }}
              >
                Retry map
              </button>
            </>
          ) : (
            "Updating this area. Previous results remain visible…"
          )}
        </p>
      ) : data.truncated ? (
        <p className="fine" role="status">
          Showing {data.issues.length} of {data.total} locations in this area across statuses. Zoom
          in or narrow your filters.
        </p>
      ) : null}
    </div>
  );
}
