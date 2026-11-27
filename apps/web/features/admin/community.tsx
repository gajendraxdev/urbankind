"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ActionForm, TextArea } from "@/components/forms";
import { Select } from "@/components/select";
type Report = {
  id: number;
  target_kind: string;
  target_ref: string;
  snapshot: string;
  reason: string;
  status: string;
  revision: number;
  reporter: string;
  decision_note: string | null;
  discussion_kind: string | null;
  discussion_ref: string | null;
};
type Block = {
  id: number;
  target_kind: string;
  target_ref: string;
  url: string;
  reason: string;
  revision: number;
};
export function CommunityModeration() {
  const [status, setStatus] = useState("open"),
    [reports, setReports] = useState<Report[]>([]),
    [blocks, setBlocks] = useState<Block[]>([]),
    [before, setBefore] = useState<number | null>(null),
    [blockBefore, setBlockBefore] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setReports([]);
    setBlocks([]);
    setBusy(true);
    setError("");
    Promise.all([
      api<{ reports: Report[]; nextBefore: number | null }>(
        `/admin/community/reports?status=${status}`,
        { signal: controller.signal },
      ),
      api<{ links: Block[]; nextBefore: number | null }>("/admin/community/blocked-links", {
        signal: controller.signal,
      }),
    ])
      .then(([a, b]) => {
        if (!controller.signal.aborted) {
          setReports(a.reports);
          setBefore(a.nextBefore);
          setBlocks(b.links);
          setBlockBefore(b.nextBefore);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [version, status]);
  async function more(kind: "reports" | "links") {
    setBusy(true);
    setError("");
    try {
      if (kind === "reports") {
        const page = await api<{ reports: Report[]; nextBefore: number | null }>(
          `/admin/community/reports?status=${status}&before=${before}`,
        );
        setReports((old) => [...old, ...page.reports]);
        setBefore(page.nextBefore);
      } else {
        const page = await api<{ links: Block[]; nextBefore: number | null }>(
          `/admin/community/blocked-links?before=${blockBefore}`,
        );
        setBlocks((old) => [...old, ...page.links]);
        setBlockBefore(page.nextBefore);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  const reload = () => setVersion((v) => v + 1);
  return (
    <div className="form-stack">
      <div className="panel">
        <p className="kicker">SAFER CONVERSATIONS</p>
        <h2>Community reports</h2>
        <p className="fine">
          Review the reported version and current context. Decisions require a reason and remain in
          the audit log.
        </p>
        <label className="field">
          Queue
          <Select
            aria-label="Community report queue"
            value={status}
            onValueChange={setStatus}
            disabled={busy}
          >
            <option value="open">Awaiting review</option>
            <option value="resolved">Action taken</option>
            <option value="dismissed">Dismissed</option>
          </Select>
        </label>
      </div>
      {error ? (
        <p className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Reload queue
          </button>
        </p>
      ) : null}
      {busy && !reports.length ? <div className="skeleton" /> : null}
      {!busy && !reports.length ? <p className="panel">No reports in this queue.</p> : null}
      {reports.map((r) => (
        <article className="panel form-stack" key={r.id}>
          <h3>
            Report #{r.id} · {r.target_kind.replaceAll("_", " ")}
          </h3>
          <p className="fine">Reported by {r.reporter}</p>
          <blockquote className="reported-snapshot">{r.snapshot}</blockquote>
          <p>
            <strong>Concern:</strong> {r.reason}
          </p>
          {r.discussion_ref ? (
            <Link
              className="text-link"
              href={`${r.discussion_kind === "post" ? "/updates" : r.discussion_kind === "mission" ? "/missions" : "/issues"}/${r.discussion_ref}#discussion`}
            >
              Review current discussion
            </Link>
          ) : (
            <Link
              className="text-link"
              href={`${r.target_kind === "profile_link" ? "/people" : "/organisations"}/${r.target_ref}`}
            >
              Review current profile
            </Link>
          )}
          {r.status === "open" ? (
            <ActionForm
              path={`/admin/community/reports/${r.id}/decision`}
              button="Record decision"
              onSaved={reload}
              encode={(form) => ({ ...Object.fromEntries(form), expectedRevision: r.revision })}
            >
              <label className="field">
                Decision
                <Select aria-label={`Decision for report ${r.id}`} name="action">
                  <option value="dismiss">Dismiss report</option>
                  <option value={r.target_kind === "comment" ? "hide_comment" : "block_link"}>
                    {r.target_kind === "comment"
                      ? "Hide unchanged reported comment"
                      : "Block reported destination"}
                  </option>
                </Select>
              </label>
              <TextArea label="Decision reason" name="note" minLength={10} maxLength={1000} />
            </ActionForm>
          ) : (
            <p className="fine">{r.decision_note}</p>
          )}
        </article>
      ))}
      {before ? (
        <button className="btn-quiet" disabled={busy} onClick={() => void more("reports")}>
          Load earlier reports
        </button>
      ) : null}
      <div className="section-head">
        <h2>Blocked destinations</h2>
      </div>
      <p className="fine">
        Unblocking allows the owner to publish again. It does not republish the link automatically.
      </p>
      {blocks.map((b) => (
        <article className="panel form-stack" key={b.id}>
          <h3>{b.target_ref}</h3>
          <p className="reported-snapshot">{b.url}</p>
          <p>{b.reason}</p>
          <ActionForm
            path={`/admin/community/blocked-links/${b.id}/unblock`}
            button="Allow owner to republish"
            onSaved={reload}
            encode={(form) => ({ ...Object.fromEntries(form), expectedRevision: b.revision })}
          >
            <TextArea
              label="Reason for lifting the block"
              name="note"
              minLength={10}
              maxLength={1000}
            />
          </ActionForm>
        </article>
      ))}
      {!blocks.length && !busy ? <p className="fine">No active link blocks.</p> : null}
      {blockBefore ? (
        <button className="btn-quiet" disabled={busy} onClick={() => void more("links")}>
          Load more blocks
        </button>
      ) : null}
    </div>
  );
}
