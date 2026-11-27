"use client";
import { MutationButton } from "@/components/mutation";
import type { Issue } from "@/lib/types";
export function PhotoInsights({ issue, owns }: { issue: Issue; owns: boolean }) {
  if (!issue.analysis && !["queued", "processing", "failed"].includes(issue.analysisStatus))
    return null;
  return (
    <section className="panel form-stack">
      <h2>Photo insights</h2>
      {issue.analysis ? (
        <>
          <span className="pill">AI suggestion, review required</span>
          <p>{issue.analysis.description}</p>
          <p className="fine">
            Suggested category: {issue.analysis.category}. Severity: {issue.analysis.severity}.
          </p>
          {!issue.analysis.relevant ? (
            <p className="banner">The photo may not show a matching civic issue.</p>
          ) : null}
          {issue.analysis.containsPersonalData ? (
            <p className="banner">This photo may contain identifiable information.</p>
          ) : null}
          <p className="fine">{issue.analysis.safetyNote}</p>
        </>
      ) : (
        <>
          <p className="muted">
            {issue.analysisStatus === "failed"
              ? "Analysis could not finish. An administrator can review the report."
              : "Photo checks are queued. Insights will appear when processing finishes."}
          </p>
          {owns && issue.analysisStatus === "failed" ? (
            <MutationButton path={`/issues/${issue.slug}/analysis`} className="btn-quiet">
              Retry photo analysis
            </MutationButton>
          ) : null}
        </>
      )}
    </section>
  );
}
