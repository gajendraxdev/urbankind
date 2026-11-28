"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/provider";
import { api, ApiError } from "@/lib/api";
import { supportLoginHref } from "./support-model";
import { SupportRead } from "./support-read";

export function useSupportData<T>(path: string | null, active = true) {
  const { user } = usePlatform();
  const scope = user && path ? `${user.id}:${path}` : null;
  const [result, setResult] = useState<{ scope: string; data: T } | null>(null),
    [failure, setFailure] = useState<{
      scope: string;
      message: string;
      signIn: boolean;
      denied: boolean;
    } | null>(null),
    [fetching, setFetching] = useState<string | null>(null),
    [version, setVersion] = useState(0);
  const inFlight = useRef(false),
    reads = useRef(new SupportRead());
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const clear = useCallback(() => {
    reads.current.invalidate();
    inFlight.current = false;
    setFetching(null);
    setResult(null);
  }, []);
  useEffect(() => {
    if (!scope || !path || !active) return;
    const sequence = reads.current,
      controller = sequence.begin();
    inFlight.current = true;
    setFetching(scope);
    setFailure(null);
    api<T>(path, { signal: controller.signal })
      .then((data) => {
        if (sequence.accepts(controller)) setResult({ scope, data });
      })
      .catch((e) => {
        if (!sequence.accepts(controller)) return;
        const denied = e instanceof ApiError && [401, 403, 404].includes(e.status);
        if (denied) setResult(null);
        setFailure({
          scope,
          signIn: e instanceof ApiError && e.status === 401,
          denied,
          message: e instanceof Error ? e.message : "Could not load support details.",
        });
      })
      .finally(() => {
        if (sequence.finish(controller)) {
          inFlight.current = false;
          setFetching(null);
        }
      });
    return () => {
      if (sequence.accepts(controller)) {
        sequence.invalidate();
        inFlight.current = false;
      }
    };
  }, [scope, path, active, version]);
  useEffect(() => {
    if (!scope || !active) return;
    const resume = () => {
      if (!document.hidden && !inFlight.current) reload();
    };
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [scope, active, reload]);
  const data = result?.scope === scope ? result.data : null;
  const error = failure?.scope === scope ? failure.message : "";
  return {
    data,
    error,
    needsSignIn: failure?.scope === scope && failure.signIn,
    accessDenied: failure?.scope === scope && failure.denied,
    loading: !data && !!scope && active && !error,
    refreshing: fetching === scope && !!data,
    reload,
    clear,
  };
}
export function SupportError({
  error,
  onRetry,
  needsSignIn = false,
}: {
  error: string;
  onRetry: () => void;
  needsSignIn?: boolean;
}) {
  const path = usePathname(),
    search = useSearchParams();
  return error ? (
    <div className="banner bad" role="alert">
      <p>{error}</p>
      {needsSignIn ? (
        <Link className="text-link" href={supportLoginHref(path, search.toString())}>
          Sign in again
        </Link>
      ) : (
        <button type="button" className="text-link" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  ) : null;
}
