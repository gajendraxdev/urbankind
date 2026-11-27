"use client";
import { Select } from "@/components/select";
import { ActionForm, TextArea, UploadField } from "@/components/forms";
import { Icon } from "@/components/icons";
import { MutationButton } from "@/components/mutation";
import { usePlatform } from "@/components/provider";
import type { Issue } from "@/lib/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ReportReview } from "@/components/report-review";
export function IssueWorkflow({ issue, owns = false }: { issue: Issue; owns?: boolean }) {
  const { user } = usePlatform(),
    router = useRouter(),
    org = user?.organisations.find(
      (o) =>
        o.slug === issue.org?.slug &&
        ["owner", "admin"].includes(o.role) &&
        o.kind !== "government",
    );
  useEffect(() => {
    if (issue.analysisStatus !== "queued" && issue.analysisStatus !== "processing") return;
    let tries = 0;
    const id = setInterval(() => {
      if (++tries > 24) {
        clearInterval(id);
        return;
      }
      router.refresh();
    }, 5000);
    return () => clearInterval(id);
  }, [issue.analysisStatus, router]);
  if (issue.publicationStatus !== "published") return null;
  if (issue.demo)
    return (
      <aside className="panel">
        <h2>Demo report</h2>
        <p className="muted">
          This is an illustrative, read-only example. Create a new report for a real issue.
        </p>
      </aside>
    );
  return (
    <div className="detail-actions">
      {owns ? <ReportReview issue={issue} /> : null}
      {!owns ? (
        <div className="panel form-stack">
          <span className="feature-icon">
            <Icon name="community" />
          </span>
          <h2>Seen this too?</h2>
          <p className="muted">
            Add your voice to this report. More context helps your community understand.
          </p>
          <MutationButton path="/issues/confirm" body={{ slug: issue.slug }}>
            Confirm this issue
          </MutationButton>
        </div>
      ) : null}
      {!issue.org &&
      ["reported", "community_verified", "under_review", "reopened"].includes(issue.status) ? (
        <div className="panel">
          <h2>Help move this forward.</h2>
          <p className="section-subtitle">
            An organisation can adopt suitable community work and organise a mission.
          </p>
          {user?.organisations.some(
            (o) => ["owner", "admin"].includes(o.role) && o.kind !== "government",
          ) ? (
            <ActionForm path={`/issues/${issue.slug}/adopt`} button="Adopt this issue">
              <label className="field">
                Your organisation
                <Select aria-label="Your organisation" name="organisation">
                  {user.organisations
                    .filter((o) => ["owner", "admin"].includes(o.role) && o.kind !== "government")
                    .map((o) => (
                      <option key={o.slug} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                </Select>
              </label>
            </ActionForm>
          ) : (
            <Link className="text-link" href="/organisations/new">
              Register an organisation
            </Link>
          )}
        </div>
      ) : null}
      {org && ["action_planned", "in_progress", "reopened"].includes(issue.status) ? (
        <ActionForm
          title="Ready to show the change?"
          description="Upload a recent completion photo and explain the work. An independent citizen will review it."
          path={`/issues/${issue.slug}/completion`}
          button="Submit completion evidence"
        >
          <input type="hidden" name="organisation" value={org.slug} />
          <UploadField required label="After photo" />
          <TextArea label="What changed?" name="note" minLength={20} />
        </ActionForm>
      ) : null}
      {issue.status === "resolution_submitted" &&
      user &&
      !owns &&
      !user.organisations.some((o) => o.slug === issue.org?.slug) ? (
        <ActionForm
          title="Verify the difference."
          description="Only verify what you have independently checked. Reporters and organisation members cannot verify their own work."
          path={`/issues/${issue.slug}/verify`}
          button="Verify this resolution"
        >
          <TextArea label="What did you independently observe?" name="note" minLength={10} />
        </ActionForm>
      ) : null}
      {issue.analysis || ["queued", "processing", "failed"].includes(issue.analysisStatus) ? (
        <div className="panel form-stack">
          <div className="form-heading">
            <Icon name="spark" />
            <h2>Photo insights</h2>
          </div>
          {issue.analysis ? (
            <>
              <span className="pill">
                {issue.analysis.provider === "openai" ? "OpenAI" : "AI"} suggestion · Review
                required
              </span>
              <p>{issue.analysis.description}</p>
              <p className="fine">
                Suggested category: {issue.analysis.category} · Severity: {issue.analysis.severity}
              </p>
              {!issue.analysis.relevant ? (
                <p className="banner">
                  The photo may not show a civic issue. Please review your evidence.
                </p>
              ) : null}
              {issue.analysis.containsPersonalData ? (
                <p className="banner">
                  This photo may contain identifiable information. Review it before sharing further.
                </p>
              ) : null}
              <p className="fine">{issue.analysis.safetyNote}</p>
            </>
          ) : (
            <>
              <p className="muted">
                {["queued", "processing"].includes(issue.analysisStatus)
                  ? "Your photo is in the analysis queue. Insights will appear here when the check is complete."
                  : issue.analysisStatus === "failed"
                    ? "Photo analysis did not complete. The report remains available for human review."
                    : "Photo insights are currently unavailable. Your community can still review this report."}
              </p>
              {issue.analysisStatus === "failed" && owns ? (
                <MutationButton className="btn-quiet" path={`/issues/${issue.slug}/analysis`}>
                  Request photo analysis
                </MutationButton>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
