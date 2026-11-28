"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { DonationPage } from "@urbankind/shared";
import { usePlatform } from "@/components/provider";
import { PageHeading } from "@/components/ui";
import { SupportError, useSupportData } from "./support-data";
import { DonationOrderList } from "./order-list";

export function DonationHistoryPreview() {
  const { user } = usePlatform();
  const { data, error, needsSignIn, reload } = useSupportData<DonationPage>(
    user ? "/me/donations?limit=5" : null,
  );
  if (!user) return null;
  if (!data && !error)
    return (
      <p className="fine" role="status">
        Loading support history…
      </p>
    );
  if (data && !data.items.length)
    return (
      <Link className="btn-quiet" href="/you/support">
        Support history
      </Link>
    );
  return (
    <section className="panel support-history-preview">
      <div className="section-head">
        <h2>Your support</h2>
        <Link className="text-link" href="/you/support">
          View all
        </Link>
      </div>
      <SupportError error={error} needsSignIn={needsSignIn} onRetry={reload} />
      {data ? <DonationOrderList orders={data.items} /> : null}
    </section>
  );
}
export function DonationHistory() {
  const { user, loading: accountLoading } = usePlatform();
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const focus = useRef<HTMLDivElement>(null),
    focusPage = useRef(false);
  const cursor = cursors.at(-1),
    { data, error, needsSignIn, loading, reload } = useSupportData<DonationPage>(
      `/me/donations?limit=25${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`,
    );
  useEffect(() => {
    setCursors([null]);
    focusPage.current = false;
  }, [user?.id]);
  useEffect(() => {
    if (data && focusPage.current) {
      focus.current?.focus();
      focusPage.current = false;
    }
  }, [data]);
  if (accountLoading) return <div className="skeleton" aria-label="Loading support history" />;
  if (!user)
    return (
      <section className="panel">
        <h1>Sign in to view your support</h1>
        <Link className="btn" href="/login?next=%2Fyou%2Fsupport">
          Sign in
        </Link>
      </section>
    );
  return (
    <>
      <PageHeading
        icon="heart"
        title="Your support"
        action={
          <Link className="btn-quiet" href="/you">
            Your activity
          </Link>
        }
      />
      <p className="fine">
        Your checkout history, including completed, cancelled and unsuccessful test payments.
      </p>
      <section className="panel form-stack">
        <SupportError error={error} needsSignIn={needsSignIn} onRetry={reload} />
        {loading && !error ? (
          <p className="fine" role="status">
            Loading support history…
          </p>
        ) : null}
        {data ? (
          <div ref={focus} tabIndex={-1} role="region" aria-label="Support history page">
            {data.items.length ? (
              <DonationOrderList orders={data.items} />
            ) : (
              <p className="muted">
                {cursors.length > 1
                  ? "No records on this page. Return to the previous page."
                  : "Your support checkout history will appear here."}
              </p>
            )}
            <p className="fine" role="status">
              {data.items.length} on this page · {data.total} total
            </p>
          </div>
        ) : null}
        <div className="actions" role="group" aria-label="Support history pages">
          {cursors.length > 1 ? (
            <button
              type="button"
              className="btn-quiet"
              disabled={loading}
              onClick={() => {
                focusPage.current = true;
                setCursors((v) => v.slice(0, -1));
              }}
            >
              Previous
            </button>
          ) : null}
          {data?.nextCursor ? (
            <button
              type="button"
              className="btn-quiet"
              disabled={loading || !!error}
              onClick={() => {
                focusPage.current = true;
                setCursors((v) => [...v, data.nextCursor]);
              }}
            >
              Next
            </button>
          ) : null}
        </div>
      </section>
      <Link className="text-link" href="/organisations">
        Find organisations to support
      </Link>
    </>
  );
}
