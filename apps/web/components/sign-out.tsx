"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Icon } from "./icons";

export function SignOut({ className = "btn-quiet" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="sign-out-control">
      <button
        className={className}
        type="button"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await api("/auth/sign-out", { method: "POST" });
            // A fresh document clears private client state and cached authenticated views.
            window.location.assign("/");
          } catch {
            setError("Could not sign out. Please try again.");
            setBusy(false);
          }
        }}
      >
        <Icon name="logout" />
        {busy ? "Signing out…" : "Log out"}
      </button>
      {error ? (
        <p role="alert" className="fine">
          {error}
        </p>
      ) : null}
    </div>
  );
}
