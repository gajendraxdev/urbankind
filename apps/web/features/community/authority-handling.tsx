"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { when } from "@/lib/format";
import { usePlatform } from "@/components/provider";
import { ActionForm, TextArea } from "@/components/forms";
import { Compare } from "@/components/compare";
import { EvidencePhoto } from "@/components/evidence-photo";
type Update = {
  id: number;
  kind: string;
  body: string;
  photo_key: string | null;
  created_at: string;
};
type Handling = {
  organisation: { slug: string; name: string };
  status: string;
  revision: number;
  approved: boolean;
  updates: Update[];
  nextBefore: number | null;
  canVerify: boolean;
  canReopen: boolean;
};
export function AuthorityHandling({
  slug,
  beforePhoto,
}: {
  slug: string;
  beforePhoto?: string | null;
}) {
  const { user } = usePlatform(),
    [data, setData] = useState<Handling | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    api<{ handling: Handling | null }>(`/issues/${slug}/authority`, { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setData(d.handling);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [slug, user?.id, version]);
  const reload = () => setVersion((v) => v + 1);
  if (error)
    return (
      <p className="banner bad" role="alert">
        Authority updates could not load.{" "}
        <button className="text-link" onClick={reload}>
          Retry
        </button>
      </p>
    );
  if (!data) return null;
  return (
    <section className="panel form-stack">
      <p className="kicker">AUTHORITY COORDINATION</p>
      <h2>
        <Link href={`/organisations/${data.organisation.slug}`}>{data.organisation.name}</Link>
      </h2>
      <span className="pill">{data.status.replaceAll("_", " ")}</span>
      <p className="fine">
        This is an UrbanKind coordination record, not an official municipal complaint receipt.
        Authority handling is separate from community organisation adoption.
      </p>
      {!data.approved ? (
        <p className="banner">
          The authority’s current identity or service scope awaits approval. Handling updates are
          paused; existing evidence remains available.
        </p>
      ) : null}
      <ol className="timeline">
        {data.updates.map((u) => (
          <li key={u.id}>
            <strong>
              {u.kind === "verify"
                ? "Independently verified"
                : u.kind === "completion"
                  ? "Completion evidence submitted"
                  : u.kind === "reopen"
                    ? "Reopened after feedback"
                    : u.kind === "assignment"
                      ? "Staff responsibility assigned"
                      : "Progress update"}
            </strong>
            <small>{when(u.created_at)}</small>
            <p className="comment-body">{u.body}</p>
            {u.photo_key ? (
              beforePhoto ? (
                <Compare
                  before={beforePhoto}
                  after={`/media/${u.photo_key}`}
                  label="Authority completion evidence"
                />
              ) : (
                <EvidencePhoto src={`/media/${u.photo_key}`} alt="Authority completion evidence" />
              )
            ) : null}
          </li>
        ))}
      </ol>
      {data.nextBefore ? (
        <button
          className="btn-quiet"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const d = await api<{ handling: Handling }>(
                `/issues/${slug}/authority?before=${data.nextBefore}`,
              );
              setData((old) =>
                old
                  ? { ...d.handling, updates: [...old.updates, ...d.handling.updates] }
                  : d.handling,
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : "Please retry.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Earlier updates
        </button>
      ) : null}
      {data.canVerify || data.canReopen ? (
        <ActionForm
          path={`/issues/${slug}/authority`}
          button={data.canReopen ? "Reopen authority resolution" : "Verify this completion"}
          onSaved={reload}
          encode={(form) => ({
            ...Object.fromEntries(form),
            action: data.canReopen ? "reopen" : "verify",
            expectedRevision: data.revision,
          })}
        >
          <p className="fine">
            {data.canReopen
              ? "Describe what is still wrong. Your feedback becomes part of the public record."
              : "Verify only after checking the location and evidence yourself. This is a community assessment, not a government certification."}
          </p>
          <TextArea
            label={data.canReopen ? "Public reopening reason" : "What did you independently check?"}
            name="note"
            minLength={10}
            maxLength={1000}
          />
        </ActionForm>
      ) : data.status === "resolution_submitted" ? (
        <p className="fine">
          An independent participant outside the reporting and authority team must verify this
          completion.
        </p>
      ) : null}
    </section>
  );
}
