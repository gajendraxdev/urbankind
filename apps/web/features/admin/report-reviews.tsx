"use client";
import { useEffect, useState } from "react";
import type { Issue } from "@/lib/types";
import { api } from "@/lib/api";
import { IssueCard } from "@/components/ui";
import { ActionForm, TextArea } from "@/components/forms";
import { Select } from "@/components/select";
import { statusLabels, type Status } from "@urbankind/shared";

type Page = { issues: Issue[]; total: number; nextCursor: number | null };
export function ReportReviews() {
  const [page, setPage] = useState<Page | null>(null),
    [state, setState] = useState("pending"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setBusy(true);
    setError("");
    setPage(null);
    api<Page>(`/admin/report-reviews?state=${state}`, { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setPage(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, [state, version]);
  async function more() {
    if (busy || page?.nextCursor == null) return;
    setBusy(true);
    setError("");
    try {
      const next = await api<Page>(`/admin/report-reviews?state=${state}&after=${page.nextCursor}`);
      setPage((p) =>
        p
          ? {
              ...next,
              issues: [...p.issues, ...next.issues].filter(
                (v, i, a) => a.findIndex((x) => x.slug === v.slug) === i,
              ),
            }
          : next,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load reports.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form-stack">
      <label className="field">
        Review queue
        <Select
          aria-label="Report review queue"
          value={state}
          disabled={busy}
          onValueChange={setState}
        >
          <option value="pending">Awaiting review, oldest first</option>
          <option value="all">All reports</option>
        </Select>
      </label>
      {error ? (
        <p className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={() => setVersion((v) => v + 1)}>
            Reload queue
          </button>
        </p>
      ) : null}
      {!page && busy ? <div className="skeleton" /> : null}
      {page ? (
        <>
          <p role="status" className="fine">
            {page.issues.length} shown, {page.total} reports
          </p>
          {!page.total ? <p className="panel">No reports waiting for review.</p> : null}
          {page.issues.map((issue) => (
            <section key={issue.slug}>
              <IssueCard issue={issue} />
              <ActionForm
                path={`/admin/issues/${issue.slug}/moderate`}
                button="Record decision"
                encode={(f) => ({
                  ...Object.fromEntries(f),
                  expectedPublicationStatus: issue.publicationStatus,
                })}
                onSaved={(result) =>
                  setPage((p) => {
                    if (!p) return p;
                    if (state === "pending")
                      return {
                        ...p,
                        issues: p.issues.filter((i) => i.slug !== issue.slug),
                        total: Math.max(0, p.total - 1),
                      };
                    const status =
                      result.status === "published"
                        ? issue.status === "rejected"
                          ? "reported"
                          : issue.status
                        : String(result.status);
                    return {
                      ...p,
                      issues: p.issues.map((i) =>
                        i.slug === issue.slug
                          ? {
                              ...i,
                              status,
                              statusLabel: statusLabels[status as Status] ?? status,
                              publicationStatus:
                                result.status === "rejected" ? "rejected" : "published",
                            }
                          : i,
                      ),
                    };
                  })
                }
              >
                <label className="field">
                  Action
                  <Select name="status" aria-label={`Decision for ${issue.title}`}>
                    <option value="rejected">Reject report</option>
                    <option value="published">Approve publication</option>
                    <option value="reopened">Reopen report</option>
                  </Select>
                </label>
                <TextArea
                  name="note"
                  label="Reason for this decision"
                  minLength={10}
                  maxLength={2000}
                />
              </ActionForm>
            </section>
          ))}
          {page.nextCursor != null ? (
            <button className="btn-quiet" disabled={busy} onClick={() => void more()}>
              {busy ? "Loading reports…" : "Load more reports"}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
