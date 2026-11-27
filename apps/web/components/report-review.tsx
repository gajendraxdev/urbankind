"use client";

import type { Issue } from "@/lib/types";
import { Icon } from "./icons";
import { ContextHelp } from "./context-help";

export function ReportReview({ issue }: { issue: Issue }) {
  const pending = issue.publicationStatus === "pending";
  const published = issue.publicationStatus === "published";
  const irrelevant = issue.analysis?.relevant === false;
  return (
    <section className="panel report-review" aria-live="polite" aria-busy={pending}>
      <span className="review-symbol" data-pending={pending}>
        <Icon name={pending ? "spark" : published ? "check" : "shield"} />
      </span>
      <div className="heading-title-row">
        <h2>
          {pending
            ? "Checking your report…"
            : published
              ? "Your report is published."
              : irrelevant
                ? "This report wasn’t published."
                : issue.publicationStatus === "rejected"
                  ? "This report was not accepted."
                  : "Your report needs a review."}
        </h2>
        <ContextHelp label="About report checks">
          <p>
            The photo is compared with your title and description. This cannot verify where the
            photo was taken; the map pin provides the location.
          </p>
          <p>
            Find your report and review status under Your activity → Reports. Pending reports stay
            private.
          </p>
        </ContextHelp>
      </div>
      <p>
        {pending
          ? "Your submission stays private while checks run."
          : published
            ? "Visible to your community."
            : irrelevant
              ? "The photo and description may not show a matching civic issue. Your submission remains private for admin review."
              : issue.publicationStatus === "rejected"
                ? "An administrator did not approve this submission. It remains private. Create a corrected report with matching evidence."
                : "Saved privately. Awaiting admin review before publication."}
      </p>
      {pending ? (
        <div className="review-progress" aria-hidden="true">
          <span />
        </div>
      ) : null}
      {!published && issue.analysis?.description ? (
        <p className="banner">{issue.analysis.description}</p>
      ) : null}
      {!published && !pending ? (
        <a className="btn-quiet" href="/report">
          Create a corrected report
        </a>
      ) : null}
    </section>
  );
}
