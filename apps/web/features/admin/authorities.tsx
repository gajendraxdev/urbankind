"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ActionForm, TextArea } from "@/components/forms";
import { Select } from "@/components/select";
type Application = {
  id: number;
  slug: string;
  name: string;
  subtype: string;
  official_website: string;
  official_email: string;
  phone: string;
  services: string;
  communities: string[];
  categories: string[];
  evidence_note: string;
  review_note: string | null;
  status: string;
  revision: number;
  review_revision: number;
  identity_revision: number;
  verified: boolean;
};
export function AuthorityReviews() {
  const [items, setItems] = useState<Application[]>([]),
    [before, setBefore] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setBusy(true);
    setError("");
    api<{ applications: Application[]; nextBefore: number | null }>("/admin/authorities", {
      signal: c.signal,
    })
      .then((d) => {
        if (!c.signal.aborted) {
          setItems(d.applications);
          setBefore(d.nextBefore);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, [version]);
  const reload = () => setVersion((v) => v + 1);
  return (
    <div className="form-stack">
      <div className="panel">
        <h2>Authority applications</h2>
        <p className="fine">
          Independently check identity, contacts and service scope before approval. Choosing a type
          or using a government-looking email is not proof. Evidence and review notes remain
          private.
        </p>
      </div>
      {error ? (
        <p className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Retry
          </button>
        </p>
      ) : null}
      {busy && !items.length ? <div className="skeleton" /> : null}
      {!busy && !items.length ? <p className="panel">No authority applications yet.</p> : null}
      {items.map((a) => (
        <article className="panel form-stack" key={a.id}>
          <h3>
            <Link href={`/organisations/${a.slug}`}>{a.name}</Link>
          </h3>
          <p className="pill">
            {a.status} {a.identity_revision !== a.review_revision ? "· identity changed" : ""}
          </p>
          <p>
            {a.subtype.replaceAll("_", " ")} · {a.communities.join(", ")}
          </p>
          <p>{a.services}</p>
          <p className="fine">Categories: {a.categories.join(", ")}</p>
          <a
            className="text-link"
            href={a.official_website}
            target="_blank"
            rel="noopener noreferrer"
          >
            Official website / registry ↗
          </a>
          <p className="fine">
            Review contact: {a.official_email} · {a.phone}
          </p>
          <blockquote className="reported-snapshot">{a.evidence_note}</blockquote>
          {a.review_note ? <p>Review response: {a.review_note}</p> : null}
          {a.status === "approved" ? (
            <ActionForm
              path={`/admin/authorities/${a.slug}/suspend`}
              button="Suspend authority handling"
              onSaved={reload}
              encode={(form) => ({
                ...Object.fromEntries(form),
                expectedRevision: a.revision,
                expectedIdentityRevision: a.review_revision,
              })}
            >
              <TextArea
                name="note"
                label="Reason for suspending handling"
                minLength={10}
                maxLength={1000}
              />
            </ActionForm>
          ) : null}
          {a.status === "pending" && a.identity_revision === a.review_revision ? (
            <ActionForm
              path={`/admin/authorities/${a.slug}/review`}
              button="Record authority review"
              onSaved={reload}
              encode={(form) => ({
                ...Object.fromEntries(form),
                expectedRevision: a.revision,
                expectedIdentityRevision: a.review_revision,
              })}
            >
              <label className="field">
                Decision
                <Select name="decision" aria-label={`Authority decision for ${a.name}`}>
                  <option value="rejected">Not approved</option>
                  <option value="approved">Identity and service scope independently checked</option>
                </Select>
              </label>
              <TextArea
                name="note"
                label="Evidence checked and decision reason"
                minLength={10}
                maxLength={1000}
              />
            </ActionForm>
          ) : null}
        </article>
      ))}
      {before ? (
        <button
          disabled={busy}
          className="btn-quiet"
          onClick={async () => {
            setBusy(true);
            try {
              const d = await api<{ applications: Application[]; nextBefore: number | null }>(
                `/admin/authorities?before=${before}`,
              );
              setItems((old) => [...old, ...d.applications]);
              setBefore(d.nextBefore);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Please retry.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Earlier applications
        </button>
      ) : null}
    </div>
  );
}
