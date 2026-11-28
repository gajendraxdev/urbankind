"use client";
import { InputControl, ValidationGroup } from "@/components/form-validation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authorityTypes, categoryLabels, type Category } from "@urbankind/shared";
import { usePlatform } from "@/components/provider";
import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";
import { Select } from "@/components/select";
import { api } from "@/lib/api";
import { authorityReviewState } from "@/lib/authority-status";
type Application = {
  subtype: string;
  official_website?: string;
  official_email?: string;
  phone?: string;
  services: string;
  communities: string[];
  categories: string[];
  evidence_note?: string;
  review_note?: string;
  status: string;
  revision: number;
};
type Workspace = {
  application: Application | null;
  manager: boolean;
  approved: boolean;
  identityRevision: number;
  team: { id: string; name: string; role: string }[];
};
type Report = {
  id: number;
  slug: string;
  title: string;
  category: string;
  city_slug: string;
  status: string | null;
  revision: number | null;
  assignee: string | null;
  assignee_ref: string | null;
};
export function AuthorityWorkspace({
  slug,
  verification,
  onSaved,
}: {
  slug: string;
  verification: { status: string; verified: boolean };
  onSaved?: () => void;
}) {
  const [data, setData] = useState<Workspace | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    api<Workspace>(`/workspace/${slug}/authority`, { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [slug, version]);
  const reload = () => setVersion((v) => v + 1);
  const review = data ? authorityReviewState(verification, data) : null;
  return (
    <div className="form-stack">
      <div className="panel">
        <p className="kicker">PUBLIC SERVICE. CLEAR RESPONSIBILITY.</p>
        <h2>Authority coordination</h2>
        <p className="fine">
          UrbanKind provides community coordination. These reports are not official municipal
          complaints. Approval is a manual UrbanKind identity and service-scope review, not
          government endorsement.
        </p>
      </div>
      {error ? (
        <p role="alert" className="banner bad">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Retry
          </button>
        </p>
      ) : null}
      {!data && !error ? <div className="skeleton" /> : null}
      {data ? (
        <>
          <p className="banner">
            {review?.status === "verified"
              ? "Current identity and service scope approved."
              : review?.status === "unverified"
                ? data.application
                  ? "Handling is inactive. Identity and service scope require review."
                  : "Handling is inactive. Application: not submitted."
                : `Handling is inactive. Application: ${review?.status}.`}
          </p>
          {review?.changed ? (
            <div className="banner" role="status">
              <p>Review status changed. Reload to see the current application details.</p>
              <p className="fine">Reloading discards unsaved application changes.</p>
              <button type="button" className="text-link" onClick={reload}>
                Reload application details
              </button>
            </div>
          ) : null}
          {review?.showFeedback && data.application?.review_note ? (
            <p className="panel">
              <strong>Private review response:</strong> {data.application.review_note}
            </p>
          ) : null}
          {data.manager ? (
            <AuthorityApplicationForm
              key={`${slug}-${version}`}
              slug={slug}
              initial={data.application}
              onSaved={() => {
                reload();
                onSaved?.();
              }}
            />
          ) : (
            <p className="fine">
              Your authority manager maintains the application and assigns work. Staff can update
              their assigned reports after approval.
            </p>
          )}
          {review?.canHandle ? <AuthorityInbox slug={slug} workspace={data} /> : null}
        </>
      ) : null}
    </div>
  );
}
function AuthorityApplicationForm({
  slug,
  initial,
  onSaved,
}: {
  slug: string;
  initial: Application | null;
  onSaved: () => void;
}) {
  const { cities } = usePlatform(),
    [communities, setCommunities] = useState(initial?.communities ?? []),
    [categories, setCategories] = useState(initial?.categories ?? []);
  function toggle(value: string, items: string[], set: (a: string[]) => void) {
    set(items.includes(value) ? items.filter((c) => c !== value) : [...items, value]);
  }
  return (
    <details className="panel" open={!initial}>
      <summary>
        {initial ? "Edit and resubmit authority application" : "Apply for authority handling"}
      </summary>
      <ActionForm
        path={`/organisations/${slug}/authority`}
        button="Submit for manual review"
        onSaved={onSaved}
        encode={(form) => ({
          ...Object.fromEntries(form),
          expectedRevision: initial?.revision ?? 0,
          communities,
          categories,
        })}
      >
        <p className="fine">
          Resubmitting pauses handling until this identity and scope are reviewed. Existing
          assignments remain visible publicly. Do not submit confidential documents through photo
          uploads.
        </p>
        <label className="field">
          Authority type
          <Select
            name="subtype"
            aria-label="Authority type"
            defaultValue={initial?.subtype ?? "local_authority"}
          >
            {Object.entries(authorityTypes).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </label>
        <TextField
          name="officialWebsite"
          label="Official website or registry URL"
          type="url"
          defaultValue={initial?.official_website}
        />
        <TextField
          name="officialEmail"
          label="Official contact email (private for review)"
          type="email"
          defaultValue={initial?.official_email}
        />
        <TextField
          name="phone"
          label="Official contact phone (private for review)"
          minLength={5}
          maxLength={40}
          defaultValue={initial?.phone}
        />
        <TextArea
          name="services"
          label="Department responsibilities and services"
          minLength={20}
          maxLength={2000}
          defaultValue={initial?.services}
        />
        <ValidationGroup
          as="fieldset"
          name="communities"
          label="Service communities"
          error={communities.length ? undefined : "Choose at least one service community."}
          className="profile-section"
        >
          <legend>Service communities</legend>
          <p className="fine">
            Approximate UrbanKind communities, not certified jurisdiction boundaries.
          </p>
          <div className="authority-scope-options">
            {cities.map((c) => (
              <label key={c.slug} className="checkbox-label">
                <InputControl
                  type="checkbox"
                  checked={communities.includes(c.slug)}
                  onChange={() => toggle(c.slug, communities, setCommunities)}
                />
                {c.name}
              </label>
            ))}
          </div>
        </ValidationGroup>
        <ValidationGroup
          as="fieldset"
          name="categories"
          label="Categories handled"
          error={categories.length ? undefined : "Choose at least one category."}
          className="profile-section"
        >
          <legend>Categories handled</legend>
          <div className="authority-scope-options">
            {Object.entries(categoryLabels).map(([id, name]) => (
              <label key={id} className="checkbox-label">
                <InputControl
                  type="checkbox"
                  checked={categories.includes(id)}
                  onChange={() => toggle(id, categories, setCategories)}
                />
                {name}
              </label>
            ))}
          </div>
        </ValidationGroup>
        <TextArea
          name="evidenceNote"
          label="Private identity and jurisdiction evidence"
          minLength={30}
          maxLength={4000}
          defaultValue={initial?.evidence_note}
          placeholder="Provide official registry references, department contact details and how an administrator can independently verify your authority and service scope."
        />
        <p className="fine">
          Only organisation managers and platform administrators can read your application evidence
          and review response. Services and approved service communities are public. Select at least
          one community and category.
        </p>
      </ActionForm>
    </details>
  );
}
function AuthorityInbox({ slug, workspace }: { slug: string; workspace: Workspace }) {
  const [mode, setMode] = useState("assigned"),
    [reports, setReports] = useState<Report[]>([]),
    [before, setBefore] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setReports([]);
    setError("");
    setBusy(true);
    api<{ reports: Report[]; nextBefore: number | null }>(
      `/workspace/${slug}/authority/reports?mode=${mode}`,
      { signal: c.signal },
    )
      .then((d) => {
        if (!c.signal.aborted) {
          setReports(d.reports);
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
  }, [slug, mode, version]);
  const reload = () => setVersion((v) => v + 1);
  return (
    <section className="form-stack">
      <div className="section-head">
        <h2>Reports to act on</h2>
        {workspace.manager ? (
          <label className="field">
            Show
            <Select
              aria-label="Authority report list"
              value={mode}
              onValueChange={setMode}
              disabled={busy}
            >
              <option value="assigned">Assigned work</option>
              <option value="eligible">Available in approved scope</option>
            </Select>
          </label>
        ) : null}
      </div>
      {error ? (
        <p className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Reload
          </button>
        </p>
      ) : null}
      {busy && !reports.length ? <div className="skeleton" /> : null}
      {!busy && !reports.length ? (
        <p className="panel">
          {mode === "eligible"
            ? "No unassigned reports in your approved service communities and categories."
            : "No reports assigned to this team member yet."}
        </p>
      ) : null}
      {reports.map((r) => (
        <article className="panel form-stack" key={r.id}>
          <p className="kicker">
            {r.city_slug} · {categoryLabels[r.category as Category]}
          </p>
          <h3>
            <Link href={`/issues/${r.slug}`}>{r.title}</Link>
          </h3>
          <p className="fine">
            {r.status?.replaceAll("_", " ") ?? "Available for assignment"}
            {r.assignee ? ` · Assigned to ${r.assignee}` : ""}
          </p>
          {workspace.manager && r.status !== "closed" ? (
            <details>
              <summary>{r.status ? "Change assigned staff" : "Assign responsibility"}</summary>
              <ActionForm
                path={`/organisations/${slug}/authority/assign`}
                button="Assign report"
                onSaved={reload}
                encode={(form) => ({
                  ...Object.fromEntries(form),
                  issue: r.slug,
                  expectedRevision: r.revision ?? 0,
                })}
              >
                <label className="field">
                  Responsible staff
                  <Select
                    aria-label={`Assign ${r.title}`}
                    name="assignee"
                    defaultValue={r.assignee_ref ?? workspace.team[0]?.id}
                    required
                  >
                    {workspace.team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.role}
                      </option>
                    ))}
                  </Select>
                </label>
                <TextArea
                  name="note"
                  label="Public assignment note"
                  minLength={10}
                  maxLength={1000}
                />
              </ActionForm>
            </details>
          ) : null}
          {r.status && ["assigned", "in_progress", "reopened"].includes(r.status) ? (
            <AuthorityProgress report={r} onSaved={reload} />
          ) : null}
          {r.status === "resolution_submitted" ? (
            <p className="banner">
              Completion evidence is public. An independent participant can verify it from the
              report page.
            </p>
          ) : null}
        </article>
      ))}
      {before ? (
        <button
          className="btn-quiet"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const d = await api<{ reports: Report[]; nextBefore: number | null }>(
                `/workspace/${slug}/authority/reports?mode=${mode}&before=${before}`,
              );
              setReports((old) => [...old, ...d.reports]);
              setBefore(d.nextBefore);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Please retry.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Load more reports
        </button>
      ) : null}
    </section>
  );
}
function AuthorityProgress({ report, onSaved }: { report: Report; onSaved: () => void }) {
  const [action, setAction] = useState("progress");
  return (
    <details>
      <summary>Publish a work update</summary>
      <ActionForm
        path={`/issues/${report.slug}/authority`}
        button={action === "completion" ? "Submit completion evidence" : "Publish progress"}
        onSaved={onSaved}
        encode={(form) => ({ ...Object.fromEntries(form), expectedRevision: report.revision })}
      >
        <label className="field">
          Update type
          <Select
            name="action"
            aria-label="Authority update type"
            value={action}
            onValueChange={setAction}
          >
            <option value="progress">Work in progress</option>
            <option value="completion">Completion ready for independent review</option>
          </Select>
        </label>
        <TextArea name="note" label="Public update" minLength={10} maxLength={1000} />
        {action === "completion" ? (
          <UploadField required name="photo" label="Completion evidence photo" />
        ) : null}
      </ActionForm>
    </details>
  );
}
