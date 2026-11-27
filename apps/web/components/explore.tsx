"use client";

import Link from "next/link";
import { CityMap } from "@/components/map";
import { IssueCard, PageHeading } from "@/components/ui";
import type { IssuePage } from "@/lib/types";
import { categories, categoryLabels } from "@urbankind/shared";
import { useEffect, useId, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { setIssueFilters, type IssueFilters } from "@/lib/issue-query";
import { useIssueResults } from "@/features/discovery/use-issue-results";
import { CategoryIcon } from "./civic-icons";
import { Select } from "./select";
import { DiscoveryEmpty } from "./discovery-empty";
import { Icon } from "./icons";

export function ExploreBoard({
  initial,
  filters,
  queryString,
}: {
  initial: IssuePage;
  filters: IssueFilters;
  queryString: string;
}) {
  const { page, busy, error, loadMore } = useIssueResults(initial, queryString);
  const { issues, total, nextCursor } = page;
  const { category, state } = filters;
  const [query, setQuery] = useState(filters.q);
  const [pending, startTransition] = useTransition();
  const router = useRouter(),
    path = usePathname(),
    params = useSearchParams(),
    searchId = useId();
  useEffect(() => setQuery(filters.q), [filters.q]);
  function updateFilters(changes: Partial<IssueFilters>) {
    const next = setIssueFilters(new URLSearchParams(params), {
      ...filters,
      q: query.trim(),
      ...changes,
    });
    startTransition(() =>
      router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false }),
    );
  }
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 801px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const filtered = category !== "all" || state !== "all" || !!filters.q;
  const clearFilters = () => {
    setQuery("");
    updateFilters({ category: "all", state: "all", q: "" });
  };

  return (
    <>
      <PageHeading
        icon="report"
        eyebrow="COMMUNITY REPORTS"
        title="Issues in your community."
        description="Find reported problems, see their status and follow progress."
        action={
          issues.length || filtered ? (
            <Link className="btn" href="/report">
              <Icon name="plus" />
              Report an issue
            </Link>
          ) : undefined
        }
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          updateFilters({ q: query.trim() });
        }}
        aria-label="Filter issues"
        aria-busy={pending}
      >
        <fieldset className="issue-browser-controls" disabled={pending || busy}>
          <div className="field">
            <label htmlFor={searchId}>Search issues</label>
            <div className="issue-search-input">
              <input
                id={searchId}
                type="search"
                maxLength={200}
                aria-label="Search community reports"
                placeholder="Street, issue or neighbourhood"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button type="submit" className="btn-quiet" aria-label="Search issues">
                <Icon name="search" />
              </button>
            </div>
          </div>
          <label className="field">
            Status
            <Select
              aria-label="Issue status"
              value={state}
              onValueChange={(value) => updateFilters({ state: value })}
            >
              <option value="all">All statuses</option>
              <option value="open">Open issues</option>
              <option value="resolved">Resolved issues</option>
            </Select>
          </label>
          <label className="field">
            Category
            <Select
              aria-label="Report category"
              value={category}
              onValueChange={(value) => updateFilters({ category: value })}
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
        </fieldset>
      </form>
      <div className="issue-browser-summary">
        <p className="muted" role="status">
          {pending
            ? "Updating results…"
            : `${total} ${total === 1 ? "issue" : "issues"}${filtered ? " matching your filters" : " in this view"}`}
        </p>
        {filtered ? (
          <button
            className="text-link"
            type="button"
            disabled={pending || busy}
            onClick={clearFilters}
          >
            Clear filters
          </button>
        ) : null}
        <div className="issue-browser-view-switch" aria-label="Issue view">
          <button
            type="button"
            aria-pressed={mobileView === "list"}
            aria-controls="issue-results-list"
            onClick={() => setMobileView("list")}
          >
            <Icon name="report" />
            List
          </button>
          <button
            type="button"
            aria-pressed={mobileView === "map"}
            aria-controls="issue-results-map"
            onClick={() => setMobileView("map")}
          >
            <Icon name="map" />
            Map
          </button>
        </div>
      </div>
      <div className="issue-browser-results" data-mobile-view={mobileView}>
        <section className="issue-browser-list" id="issue-results-list" aria-label="Issue list">
          {issues.map((issue) => (
            <IssueCard key={issue.slug} issue={issue} />
          ))}
          {!issues.length && !filtered ? (
            <DiscoveryEmpty kind="reports" />
          ) : !issues.length ? (
            <div className="panel form-stack">
              <h2>No issues match these filters.</h2>
              <p className="muted">Try another search, status or category.</p>
              <button
                type="button"
                className="btn-quiet"
                disabled={pending || busy}
                onClick={clearFilters}
              >
                Clear all filters
              </button>
            </div>
          ) : null}
        </section>
        <aside className="issue-browser-map" id="issue-results-map" aria-label="Issue locations">
          {wide || mobileView === "map" ? (
            <CityMap
              issues={issues}
              emptyMessage={
                filtered
                  ? "No issues match these filters. Clear filters to see report pins."
                  : undefined
              }
            />
          ) : (
            <div className="map-loading" role="status">
              Loading map…
            </div>
          )}
        </aside>
      </div>
      <div className="issue-browser-pagination" aria-busy={busy}>
        {total > 0 ? (
          <p className="fine">
            Showing {issues.length} of {total} matching reports in the list and map.
          </p>
        ) : null}
        {error ? (
          <p className="banner bad" role="alert">
            {error}
          </p>
        ) : null}
        {nextCursor ? (
          <button
            type="button"
            className="btn-quiet"
            disabled={busy || pending}
            onClick={() => void loadMore()}
          >
            {busy ? "Loading reports…" : "Load more reports"}
          </button>
        ) : null}
      </div>
    </>
  );
}
