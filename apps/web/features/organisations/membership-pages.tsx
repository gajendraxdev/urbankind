"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MembershipPage } from "@urbankind/shared";
import { usePlatform } from "@/components/provider";
import { MembershipFeedback, useMembershipResource } from "./membership-controls";

/** Each list has its own cursor stack; errors and page changes cannot discard the other list. */
export function MembershipPages<T extends { id: string }>({
  kind,
  empty,
  render,
}: {
  kind: "invitations" | "requests";
  empty: string;
  render: (item: T, reload: () => void, disabled: boolean) => ReactNode;
}) {
  const { user } = usePlatform();
  const content = useRef<HTMLDivElement>(null),
    focusPage = useRef(false);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors.at(-1);
  const { data, error, loading, reload } = useMembershipResource<MembershipPage<T>>(
    `/memberships/${kind}?limit=25${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`,
    { poll: false },
  );
  useEffect(() => {
    focusPage.current = false;
    setCursors([null]);
  }, [user?.id, kind]);
  useEffect(() => {
    if (data && focusPage.current) {
      content.current?.focus();
      focusPage.current = false;
    }
  }, [data]);
  return (
    <div className="form-stack">
      <MembershipFeedback error={error} reload={reload} />
      {loading ? (
        <p className="fine" role="status">
          Loading {kind === "invitations" ? "invitations" : "join requests"}…
        </p>
      ) : null}
      {data ? (
        <div
          ref={content}
          tabIndex={-1}
          role="region"
          aria-label={`${kind === "invitations" ? "Invitations" : "Join requests"} page`}
        >
          {data.items.length ? (
            data.items.map((item) => (
              <div key={item.id}>{render(item, reload, loading || !!error)}</div>
            ))
          ) : (
            <p className="muted">
              {cursors.length > 1
                ? "No more records on this page. Return to the previous page."
                : empty}
            </p>
          )}
          {data.total > 0 ? (
            <p className="fine" role="status">
              {data.items.length} on this page · {data.total} total
            </p>
          ) : null}
        </div>
      ) : null}
      <div
        className="actions"
        role="group"
        aria-label={`${kind === "invitations" ? "Invitations" : "Join requests"} pages`}
      >
        {cursors.length > 1 ? (
          <button
            className="btn-quiet btn-small"
            disabled={loading}
            onClick={() => {
              focusPage.current = true;
              setCursors((v) => v.slice(0, -1));
            }}
          >
            Previous {kind}
          </button>
        ) : null}
        {data?.nextCursor ? (
          <button
            className="btn-quiet btn-small"
            disabled={loading || !!error}
            onClick={() => {
              focusPage.current = true;
              setCursors((v) => [...v, data.nextCursor]);
            }}
          >
            Next {kind}
          </button>
        ) : null}
      </div>
    </div>
  );
}
