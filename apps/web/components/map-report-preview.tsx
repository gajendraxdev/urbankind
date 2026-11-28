"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { ReportMapPoint } from "@urbankind/shared";
import { Icon } from "./icons";
import { CategoryIcon } from "./civic-icons";

export function MapReportPreview({
  issues,
  onClose,
}: {
  issues: ReportMapPoint[];
  onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.focus();
  }, [issues]);
  return (
    <section
      ref={panel}
      tabIndex={-1}
      className="map-report-preview"
      aria-label="Report preview"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <header>
        <strong>
          {issues.length > 1 ? `${issues.length} reports in this group` : "A closer look"}
        </strong>
        <button
          type="button"
          className="icon-button"
          aria-label="Close report preview"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div>
        {issues.map((issue) => (
          <article key={issue.slug}>
            <span className="category-label">
              <CategoryIcon category={issue.category} />
              {issue.categoryLabel}
            </span>
            <h3>{issue.title}</h3>
            <p className="fine">
              {issue.statusLabel} · {issue.neighbourhood}
            </p>
            <Link className="text-link" href={`/issues/${issue.slug}`}>
              View report <Icon name="arrow-up-right" className="inline-arrow" />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
