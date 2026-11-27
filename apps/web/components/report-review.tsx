"use client";

import type { Issue } from "@/lib/types";
import { Icon } from "./icons";

export function ReportReview({ issue }: { issue: Issue }) {
  const pending = issue.publicationStatus === "pending";
  const published = issue.publicationStatus === "published";
  const irrelevant = issue.analysis?.relevant === false;
  return (
    <section className="panel report-review" aria-live="polite" aria-busy={pending}>
      <span className="review-symbol" data-pending={pending}>
        <Icon name={pending ? "spark" : published ? "check" : "shield"} />
      </span>
      <p className="kicker">
        {pending
          ? "PUBLICATION CHECK"
          : published
            ? "READY FOR YOUR COMMUNITY"
            : "PRIVATE SUBMISSION"}
      </p>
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
      <p>
        {pending
          ? "We’re comparing the photo with your title and description. Your submission stays private while the check runs."
          : published
            ? "Your community can now see the report and add independent observations."
            : irrelevant
              ? "The photo and description may not show a matching civic issue. Your submission remains private for admin review."
              : "Your submission is saved privately. An administrator must review it before it becomes public."}
      </p>
      {pending ? (
        <div className="review-progress" aria-hidden="true">
          <span />
        </div>
      ) : null}
      {pending ? (
        <p className="fine">
          You can leave this page and find the result under Your profile → Reports. If the check is
          delayed, your report stays private.
        </p>
      ) : null}
      {!published && issue.analysis?.description ? (
        <p className="banner">{issue.analysis.description}</p>
      ) : null}
      <p className="fine">
        The selected location is resolved from your map pin. A photo check cannot verify where it
        was taken.
      </p>
      {!published && !pending ? (
        <a className="btn-quiet" href="/report">
          Create a corrected report
        </a>
      ) : null}
    </section>
  );
}
