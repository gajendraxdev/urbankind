"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlatform } from "@/components/provider";
import { api, ApiError } from "@/lib/api";
import { useRouter } from "next/navigation";
import { subscribeMembershipRefresh } from "@/lib/membership-refresh";

/** Data is scoped to both URL and account; stale account data is never rendered. */
export function useMembershipResource<T>(
  path: string | null,
  { active = true, poll = true }: { active?: boolean; poll?: boolean } = {},
) {
  const { user } = usePlatform();
  const key = user && path ? `${user.id}:${path}` : null;
  const [result, setResult] = useState<{ key: string; value: T } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const reading = useRef(false);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    if (!key || !path || !active) {
      reading.current = false;
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    reading.current = true;
    setLoading(true);
    setError("");
    api<T>(path, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setResult({ key, value });
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setResult(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          reading.current = false;
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
      reading.current = false;
    };
  }, [key, path, version, active]);
  useEffect(() => {
    if (!key || !active) return;
    return subscribeMembershipRefresh(() => {
      if (!reading.current) reload();
    }, poll);
  }, [key, active, poll, reload]);
  const data = result?.key === key ? result.value : null;
  // Background refresh must not disable a form while somebody is typing.
  return { data, loading: loading && !data, refreshing: loading && !!data, error, reload };
}

export function MembershipFeedback({ error, reload }: { error: string; reload: () => void }) {
  return error ? (
    <div className="banner bad" role="alert">
      <p>{error}</p>
      <button className="text-link" onClick={reload}>
        Reload
      </button>
    </div>
  ) : null;
}

export function MembershipDecision({
  path,
  actions,
  onSaved,
  disabled = false,
  label,
}: {
  path: string;
  actions: { action?: string; label: string; quiet?: boolean }[];
  onSaved: () => void;
  disabled?: boolean;
  label: string;
}) {
  const { refresh } = usePlatform(),
    router = useRouter();
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState("");
  const feedback = useRef<HTMLDivElement>(null),
    pending = useRef(false);
  useEffect(() => {
    if (error) feedback.current?.focus();
  }, [error]);
  async function decide(action?: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(action ?? "save");
    setError("");
    try {
      await api(path, { method: "POST", body: JSON.stringify(action ? { action } : {}) });
      onSaved();
      await refresh();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      if (e instanceof ApiError && e.status === 401)
        router.push(
          `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
        );
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }
  return (
    <div className="membership-decision" role="group" aria-label={label}>
      <div className="actions">
        {actions.map((a) => (
          <button
            key={a.label}
            className={a.quiet ? "btn-quiet btn-small" : "btn btn-small"}
            disabled={!!busy || disabled}
            onClick={() => void decide(a.action)}
          >
            {busy === (a.action ?? "save") ? "Updating…" : a.label}
          </button>
        ))}
      </div>
      {error ? (
        <div ref={feedback} tabIndex={-1} role="alert" className="banner bad">
          <p>{error}</p>
          <button className="text-link" onClick={onSaved}>
            Reload status
          </button>
        </div>
      ) : null}
    </div>
  );
}
