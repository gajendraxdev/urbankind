"use client";
import { api, ApiError } from "@/lib/api";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
export function MutationButton({
  path,
  body,
  children,
  className = "btn",
  onSuccess,
}: {
  path: string;
  body?: unknown;
  children: React.ReactNode;
  className?: string;
  onSuccess?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    router = useRouter(),
    pathname = usePathname();
  async function run() {
    setBusy(true);
    setMessage("");
    try {
      await api(path, { method: "POST", body: JSON.stringify(body ?? {}) });
      setMessage("Saved. Thank you for being part of the change.");
      router.refresh();
      onSuccess?.();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401)
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
      else setMessage(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button className={className} disabled={busy} onClick={run} type="button">
        {busy ? "Saving…" : children}
      </button>
      {message ? (
        <p className="inline-message" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
