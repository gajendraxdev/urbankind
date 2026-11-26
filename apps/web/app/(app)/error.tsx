"use client";
import { EmptyState } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <>
      <EmptyState
        title="A small pause in the neighbourhood."
        description="We couldn’t load this page. Please try again in a moment."
      />
      <div className="actions">
        <button className="btn" onClick={reset}>
          Try again
        </button>
      </div>
    </>
  );
}
