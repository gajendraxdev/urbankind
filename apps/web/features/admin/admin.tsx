"use client";
import { Select } from "@/components/select";
import { ActionForm, TextArea, TextField } from "@/components/forms";
import { usePlatform } from "@/components/provider";
import { EmptyState, IssueCard, PageHeading } from "@/components/ui";
import { api } from "@/lib/api";
import type { Issue } from "@/lib/types";
import { useEffect, useState } from "react";
import { AuthorityReviews } from "./authorities";
import { CommunityModeration } from "./community";
import { IntegrationPanel } from "./integrations";
import Link from "next/link";
type Data = {
  organisations: {
    slug: string;
    name: string;
    city: string;
    verification_status: string;
    registration_number: string;
    website: string;
    verification_note: string;
    review_revision: number;
  }[];
  issues: Issue[];
  jobs: { id: number; status: string; attempts: number; error: string }[];
  audit: { action: string; target: string; detail: string; created_at: string }[];
};
export function Admin() {
  const { user, loading } = usePlatform(),
    [data, setData] = useState<Data | null>(null),
    [tab, setTab] = useState("Verification"),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    if (user?.admin)
      api<Data>("/admin")
        .then(setData)
        .catch((e) => setError(e.message));
  }, [user?.admin, version]);
  if (loading) return <div className="skeleton" />;
  if (!user?.admin)
    return (
      <EmptyState
        icon="shield"
        title="A space for platform stewards."
        description="This workspace is available to authorised UrbanKind administrators."
        href="/city"
        label="Back to your community"
      />
    );
  const reload = () => setVersion((v) => v + 1);
  return (
    <>
      <PageHeading
        icon="shield"
        eyebrow="PLATFORM ADMINISTRATION"
        title="Keep the community in good hands."
        description="Review organisation identities, moderate reports and keep a clear record of decisions."
        action={
          <Link className="btn-quiet" href="/onboarding?mode=community">
            Community profile
          </Link>
        }
      />
      <nav className="workspace-tabs">
        {[
          "Verification",
          "Moderation",
          "Community",
          "Authorities",
          "Cities",
          "Integrations",
          "Image jobs",
          "Audit log",
        ].map((t) => (
          <button className="chip" key={t} data-on={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      {error ? <p className="banner bad">{error}</p> : null}
      {!data ? (
        <div className="skeleton" />
      ) : (
        <div className="workspace-section">
          {tab === "Authorities" ? <AuthorityReviews /> : null}
          {tab === "Community" ? <CommunityModeration /> : null}
          {tab === "Integrations" ? <IntegrationPanel /> : null}
          {tab === "Verification" ? (
            data.organisations.filter((o) => o.verification_status === "pending").length ? (
              data.organisations
                .filter((o) => o.verification_status === "pending")
                .map((o) => (
                  <div className="panel" key={o.slug}>
                    <h2>{o.name}</h2>
                    <p className="fine">
                      {o.city} · Registration: {o.registration_number}
                    </p>
                    <p style={{ margin: "16px 0" }}>{o.verification_note}</p>
                    {o.website && /^https:\/\//.test(o.website) ? (
                      <a
                        className="text-link"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={o.website}
                      >
                        Visit the submitted website
                      </a>
                    ) : null}
                    <ActionForm
                      path={`/admin/organisations/${o.slug}/review`}
                      button="Record verification decision"
                      onSaved={reload}
                      encode={(form) => ({
                        ...Object.fromEntries(form),
                        expectedRevision: o.review_revision,
                      })}
                    >
                      <label className="field">
                        Decision
                        <Select aria-label="Verification decision" name="decision">
                          <option value="rejected">Request not approved</option>
                          <option value="verified">Identity independently verified</option>
                        </Select>
                      </label>
                      <TextArea label="Review findings and evidence" name="note" minLength={10} />
                    </ActionForm>
                  </div>
                ))
            ) : (
              <EmptyState
                title="No reviews waiting."
                description="New verification requests will appear here. Only approve identities you have independently checked."
              />
            )
          ) : null}
          {tab === "Moderation"
            ? data.issues.map((i) => (
                <div key={i.slug}>
                  <IssueCard issue={i} />
                  <ActionForm
                    path={`/admin/issues/${i.slug}/moderate`}
                    button="Record moderation decision"
                    onSaved={reload}
                  >
                    <label className="field">
                      Action
                      <Select aria-label="Moderation action" name="status">
                        <option value="rejected">Reject inappropriate report</option>
                        <option value="published">Approve and publish after review</option>
                        <option value="reopened">Reopen for community review</option>
                      </Select>
                    </label>
                    <TextArea label="Reason for this decision" name="note" minLength={10} />
                  </ActionForm>
                </div>
              ))
            : null}
          {tab === "Cities" ? (
            <ActionForm
              title="Welcome another city."
              path="/admin/cities"
              button="Add city"
              encode={(f) => ({
                ...Object.fromEntries(f),
                lat: Number(f.get("lat")),
                lng: Number(f.get("lng")),
              })}
            >
              <div className="form-row">
                <TextField label="City name" name="name" />
                <TextField label="URL identifier" name="slug" placeholder="e.g. jaipur" />
              </div>
              <div className="form-row">
                <TextField label="State or region" name="region" />
                <TextField
                  label="Two-letter country code"
                  name="country"
                  defaultValue="IN"
                  maxLength={2}
                />
              </div>
              <div className="form-row">
                <TextField label="City centre latitude" name="lat" />
                <TextField label="City centre longitude" name="lng" />
              </div>
              <TextField label="Time zone" name="timezone" defaultValue="Asia/Kolkata" />
            </ActionForm>
          ) : null}
          {tab === "Image jobs" ? (
            <div className="panel">
              <h2>Image processing queue</h2>
              {data.jobs.length ? (
                data.jobs.map((j) => (
                  <div className="settings-row" key={j.id}>
                    <div>
                      <strong>
                        Job {j.id} · {j.status}
                      </strong>
                      <p>
                        {j.attempts} attempts · {j.error ?? "No errors recorded"}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="muted">No image analysis jobs have been requested.</p>
              )}
            </div>
          ) : null}
          {tab === "Audit log" ? (
            <div className="panel">
              <h2>Decisions, on the record.</h2>
              {data.audit.map((a, i) => (
                <div className="settings-row" key={i}>
                  <div>
                    <strong>
                      {a.action} · {a.target}
                    </strong>
                    <p>{a.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}
