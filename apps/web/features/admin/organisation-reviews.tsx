"use client";
import { useEffect, useRef, useState } from "react";
import type { OrganisationReview, OrganisationReviewPage } from "@urbankind/shared";
import { api } from "@/lib/api";
import { ActionForm, TextArea } from "@/components/forms";
import { Select } from "@/components/select";
import { EmptyState } from "@/components/ui";

export function OrganisationReviews() {
  const [page, setPage] = useState<OrganisationReviewPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);
  const generation = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    const request = ++generation.current;
    setLoading(true);
    setError("");
    api<OrganisationReviewPage>("/admin/organisation-reviews", { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setPage(result);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (request === generation.current && !controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      generation.current++;
    };
  }, [attempt]);
  async function loadMore() {
    if (page?.nextCursor == null || loading || pending.current) return;
    pending.current = true;
    setLoading(true);
    setError("");
    const request = generation.current;
    try {
      const result = await api<OrganisationReviewPage>(
        `/admin/organisation-reviews?after=${page.nextCursor}`,
      );
      if (request === generation.current)
        setPage((previous) =>
          previous
            ? {
                ...result,
                organisations: [...previous.organisations, ...result.organisations].filter(
                  (row, index, all) => all.findIndex((item) => item.id === row.id) === index,
                ),
              }
            : result,
        );
    } catch (error) {
      if (request === generation.current)
        setError(error instanceof Error ? error.message : "Could not load requests.");
    } finally {
      pending.current = false;
      if (request === generation.current) setLoading(false);
    }
  }
  function reviewed(slug: string) {
    setPage((previous) =>
      previous
        ? {
            ...previous,
            organisations: previous.organisations.filter((row) => row.slug !== slug),
            total: Math.max(0, previous.total - 1),
          }
        : previous,
    );
  }
  return (
    <>
      {error ? (
        <div className="banner bad" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="text-link"
            onClick={() => (page ? void loadMore() : setAttempt((value) => value + 1))}
          >
            Retry loading requests
          </button>
        </div>
      ) : null}
      {!page && loading ? (
        <div className="skeleton" aria-label="Loading verification requests" />
      ) : null}
      {page ? (
        <>
          <p className="fine" role="status">
            {page.organisations.length} shown · {page.total} pending requests
          </p>
          {page.total === 0 ? (
            <EmptyState
              title="No reviews waiting."
              description="New verification requests will appear here."
            />
          ) : null}
          {page.organisations.map((organisation) => (
            <ReviewCard
              key={organisation.slug}
              organisation={organisation}
              onReviewed={() => reviewed(organisation.slug)}
            />
          ))}
          {page.nextCursor != null ? (
            <button
              type="button"
              className="btn-quiet"
              disabled={loading}
              onClick={() => void loadMore()}
            >
              {loading ? "Loading requests…" : "Load more requests"}
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function ReviewCard({
  organisation: o,
  onReviewed,
}: {
  organisation: OrganisationReview;
  onReviewed: () => void;
}) {
  return (
    <section className="panel organisation-review-card">
      <h2>{o.name}</h2>
      <p className="fine">
        {o.city} · Registration: {o.registration_number}
      </p>
      <p className="review-evidence">{o.verification_note}</p>
      {o.website && /^https:\/\//.test(o.website) ? (
        <a className="text-link" target="_blank" rel="noopener noreferrer" href={o.website}>
          Visit the submitted website
        </a>
      ) : null}
      <ActionForm
        path={`/admin/organisations/${o.slug}/review`}
        button="Record verification decision"
        onSaved={onReviewed}
        encode={(form) => ({ ...Object.fromEntries(form), expectedRevision: o.review_revision })}
      >
        <label className="field">
          Decision
          <Select aria-label={`Verification decision for ${o.name}`} name="decision">
            <option value="rejected">Request not approved</option>
            <option value="verified">Identity independently verified</option>
          </Select>
        </label>
        <TextArea label="Review findings and evidence" name="note" minLength={10} />
      </ActionForm>
    </section>
  );
}
