"use client";
import { ValidatedForm, TextAreaControl } from "@/components/form-validation";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { usePlatform } from "@/components/provider";

export type ReportTarget =
  | { kind: "comment"; commentId: number }
  | { kind: "profile_link" | "organisation_link"; ref: string; linkId: string };
export function ReportContent({ target }: { target: ReportTarget }) {
  const { user } = usePlatform(),
    path = usePathname();
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false);
  if (!user)
    return (
      <Link className="text-link" href={`/login?next=${encodeURIComponent(path)}`}>
        Sign in to report
      </Link>
    );
  return (
    <div className="content-report">
      {!open ? (
        <button type="button" className="text-link" onClick={() => setOpen(true)}>
          Report content
        </button>
      ) : (
        <ValidatedForm
          className="form-stack"
          onSubmit={async (e, validation) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setFailed(false);
            setMessage("");
            try {
              await api("/community/reports", {
                method: "POST",
                body: JSON.stringify({ ...target, reason }),
              });
              setOpen(false);
              setReason("");
              setMessage("Report received. An administrator will review it.");
            } catch (error) {
              setFailed(true);
              validation.showServerErrors(error);
              setMessage(error instanceof Error ? error.message : "Could not send this report.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            Why should this be reviewed?
            <TextAreaControl
              name="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={10}
              maxLength={1000}
              required
              disabled={busy}
            />
          </label>
          <p className="fine">
            This reason is shared with platform administrators, not posted in the discussion.
          </p>
          <div className="actions">
            <button className="btn-quiet" disabled={busy}>
              {busy ? "Sending…" : "Send report"}
            </button>
            <button
              className="text-link"
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </ValidatedForm>
      )}
      {message ? (
        <p className={failed ? "banner bad" : "fine"} role={failed ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
