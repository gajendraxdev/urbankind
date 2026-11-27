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
import { SectionNavigation } from "@/components/section-navigation";
import { RetainedSections } from "@/components/retained-sections";
import { OrganisationReviews } from "./organisation-reviews";
type Data = {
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
    if (user?.admin) {
      setError("");
      api<Data>("/admin")
        .then(setData)
        .catch((e) => setError(e.message));
    }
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
        title="Administration"
        description="Review organisation identities, moderate reports and keep a clear record of decisions."
        action={
          <Link className="btn-quiet" href="/onboarding?mode=community">
            Community profile
          </Link>
        }
      />
      <SectionNavigation
        label="Administration section"
        panelId="admin-content"
        value={tab}
        onChange={setTab}
        options={[
          "Verification",
          "Moderation",
          "Community",
          "Authorities",
          "Cities",
          "Integrations",
          "Image jobs",
          "Audit log",
        ]}
      />
      {error ? (
        <div className="banner bad" role="alert">
          <p>{error}</p>
          <button type="button" className="text-link" onClick={reload}>
            Retry loading administration
          </button>
        </div>
      ) : null}
      {!data && !error ? (
        <div className="skeleton" />
      ) : data ? (
        <RetainedSections id="admin-content" value={tab}>
          {(section) => (
            <>
              {section === "Authorities" ? <AuthorityReviews /> : null}
              {section === "Community" ? <CommunityModeration /> : null}
              {section === "Integrations" ? <IntegrationPanel /> : null}
              {section === "Verification" ? <OrganisationReviews /> : null}
              {section === "Moderation"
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
              {section === "Cities" ? (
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
              {section === "Image jobs" ? (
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
              {section === "Audit log" ? (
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
            </>
          )}
        </RetainedSections>
      ) : null}
    </>
  );
}
