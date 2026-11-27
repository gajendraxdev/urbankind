"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ActionForm, TextArea } from "@/components/forms";
import { Select } from "@/components/select";
import { when } from "@/lib/format";
type Request = {
  id: number;
  kind: string;
  note: string;
  status: string;
  response: string | null;
  revision: number;
  created_at: string;
  display_name?: string;
};
type Page = { requests: Request[]; nextCursor?: number | null };
export function PrivacyRequests({ admin = false }: { admin?: boolean }) {
  const [page, setPage] = useState<Page | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false);
  const path = admin ? "/admin/privacy-requests" : "/me/privacy-requests",
    reload = () => setVersion((v) => v + 1);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    api<Page>(path, { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setPage(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [path, version]);
  async function more() {
    if (!page?.nextCursor || busy) return;
    setBusy(true);
    try {
      const d = await api<Page>(`${path}?after=${page.nextCursor}`);
      setPage((p) => (p ? { ...d, requests: [...p.requests, ...d.requests] } : d));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form-stack">
      {!admin ? (
        <ActionForm
          title="Privacy & account requests"
          path="/me/privacy-requests"
          button="Submit private request"
          onSaved={reload}
        >
          <label className="field">
            Request type
            <Select name="kind" aria-label="Privacy request type">
              <option value="access">Access or correct my information</option>
              <option value="export">Request a copy of my data</option>
              <option value="deletion">Request account deletion</option>
              <option value="concern">Raise a privacy concern</option>
            </Select>
          </label>
          <TextArea label="How can we help?" name="note" minLength={10} maxLength={2000} />
          <p className="fine">
            Only you and platform administrators can read this request. Submitting a deletion
            request does not immediately delete your account. Do not include passwords, identity
            documents or payment details.
          </p>
        </ActionForm>
      ) : (
        <p className="fine">
          Review requests privately. Mark completed only after carrying out the requested work and
          explaining the outcome. This screen does not erase accounts automatically.
        </p>
      )}
      {error ? (
        <p className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Reload requests
          </button>
        </p>
      ) : null}
      {page?.requests.map((r) => (
        <section className="panel form-stack" key={`${r.id}-${r.revision}`}>
          <div className="settings-row">
            <h3>
              {r.display_name ? `${r.display_name}: ` : ""}
              {r.kind} request
            </h3>
            <span className="pill">{r.status.replaceAll("_", " ")}</span>
          </div>
          <small>{when(r.created_at)}</small>
          <p className="comment-body">{r.note}</p>
          {r.response ? <p className="banner">{r.response}</p> : null}
          {admin ? (
            <ActionForm
              path={`/admin/privacy-requests/${r.id}`}
              button="Record private response"
              onSaved={reload}
              encode={(f) => ({ ...Object.fromEntries(f), expectedRevision: r.revision })}
            >
              <label className="field">
                Status
                <Select name="status" aria-label="Privacy review status">
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                  <option value="declined">Declined with explanation</option>
                </Select>
              </label>
              <TextArea
                label="Response visible to the account holder"
                name="response"
                minLength={10}
                maxLength={2000}
              />
            </ActionForm>
          ) : null}
        </section>
      ))}
      {page && !page.requests.length ? (
        <p className="panel">No {admin ? "open " : ""}privacy requests.</p>
      ) : null}
      {page?.nextCursor ? (
        <button className="btn-quiet" disabled={busy} onClick={() => void more()}>
          Load more requests
        </button>
      ) : null}
    </div>
  );
}
