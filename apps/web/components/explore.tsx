"use client";

import { CityMap } from "@/components/map";
import { EmptyState, IssueCard, PageHeading } from "@/components/ui";
import type { Issue } from "@/lib/types";
import { categories, categoryLabels } from "@urbankind/shared";
import { useMemo, useState } from "react";
import { CategoryIcon } from "./civic-icons";
import { Select } from "./select";
import { DiscoveryEmpty } from "./discovery-empty";

export function ExploreBoard({ issues }: { issues: Issue[] }) {
  const [category, setCategory] = useState("all");
  const [state, setState] = useState("all");
  const [query, setQuery] = useState("");
  const shown = useMemo(
    () =>
      issues.filter((issue) => {
        if (category !== "all" && issue.category !== category) return false;
        if (
          state === "open" &&
          ["verified_resolved", "duplicate", "rejected"].includes(issue.status)
        )
          return false;
        if (state === "resolved" && issue.status !== "verified_resolved") return false;
        if (
          query &&
          !`${issue.title} ${issue.neighbourhood}`.toLowerCase().includes(query.toLowerCase())
        )
          return false;
        return true;
      }),
    [issues, category, state, query],
  );

  return (
    <>
      <PageHeading
        icon="explore"
        eyebrow="YOUR CITY, IN FOCUS"
        title="A closer look at your neighbourhood."
        description="Find what needs attention, follow community progress and see where you can help."
      />
      <CityMap issues={shown} />
      {!issues.length ? (
        <DiscoveryEmpty kind="reports" />
      ) : (
        <>
          <p className="muted" style={{ margin: "10px 0" }}>
            {shown.length} {shown.length === 1 ? "report" : "reports"} in this view
          </p>
          <input
            className="explore-search"
            aria-label="Search community reports"
            placeholder="Search a street, issue or neighbourhood"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <p className="muted">Searches up to 60 recent reports in this view.</p>
          <div className="chips" style={{ marginTop: 10 }}>
            {["all", "open", "resolved"].map((item) => (
              <button
                key={item}
                className="chip"
                data-on={state === item}
                aria-pressed={state === item}
                type="button"
                onClick={() => setState(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <label className="field" style={{ maxWidth: 360, margin: "16px 0" }}>
            Report category
            <Select
              aria-label="Report category"
              value={category}
              onValueChange={setCategory}
              renderOption={(value, label) => (
                <span className="category-option">
                  {value !== "all" ? <CategoryIcon category={value} /> : null}
                  {label}
                </span>
              )}
            >
              <option value="all">All categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {categoryLabels[item]}
                </option>
              ))}
            </Select>
          </label>
          {!shown.length ? (
            <EmptyState
              title="A fresh view of your city."
              description="No reports match these filters yet. Try another category, or share something you have noticed."
              href="/report"
              label="Report an issue"
            />
          ) : null}
          {!shown.length ? (
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                setQuery("");
                setCategory("all");
                setState("all");
              }}
            >
              Clear all filters
            </button>
          ) : null}
          {shown.map((issue) => (
            <IssueCard key={issue.slug} issue={issue} />
          ))}
        </>
      )}
    </>
  );
}
