"use client";
import { useState } from "react";
import { usePlatform } from "@/components/provider";
import { ContextHelp } from "@/components/context-help";
import { api } from "@/lib/api";

export function WorkflowEmailPreferences() {
  const { user, refresh } = usePlatform();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!user) return null;
  return (
    <section className="panel">
      <div className="heading-title-row">
        <h2>Email updates</h2>
        <ContextHelp label="About email updates">
          <p>
            Report progress, resolution reviews, mission registrations and organisation activity.
            Sign-in codes are always sent when requested. Discussion replies use in-app
            notifications.
          </p>
        </ContextHelp>
      </div>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={user.notificationEmails !== false}
          disabled={busy}
          onChange={async (event) => {
            const email = event.target.checked;
            setBusy(true);
            setError("");
            try {
              await api("/me/notification-preferences", {
                method: "PATCH",
                body: JSON.stringify({ email }),
              });
              await refresh();
            } catch (error) {
              setError(error instanceof Error ? error.message : "Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        />
        Email me about activity
      </label>
      {busy ? (
        <p className="fine" role="status">
          Saving preference…
        </p>
      ) : null}
      {error ? (
        <p className="banner bad" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
