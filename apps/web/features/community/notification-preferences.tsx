"use client";
import { useState } from "react";
import { usePlatform } from "@/components/provider";
import { api } from "@/lib/api";
import { ContextHelp } from "@/components/context-help";
export function DiscussionNotificationPreferences() {
  const { user, refresh } = usePlatform();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!user) return null;
  return (
    <div className="panel">
      <div className="heading-title-row">
        <h2>Discussion notifications</h2>
        <ContextHelp label="About discussion notifications">
          <p>
            In-app updates for comments on your content and replies to your comments. This does not
            send email.
          </p>
        </ContextHelp>
      </div>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={user.discussionNotifications !== false}
          disabled={busy}
          onChange={async (event) => {
            const enabled = event.target.checked;
            setBusy(true);
            setError("");
            try {
              await api("/me/discussion-preferences", {
                method: "PATCH",
                body: JSON.stringify({ enabled }),
              });
              await refresh();
            } catch (error) {
              setError(error instanceof Error ? error.message : "Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        />
        Notify me about discussion replies
      </label>
      {error ? (
        <p className="banner bad" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
