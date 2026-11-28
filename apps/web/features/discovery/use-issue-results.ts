"use client";
import { useMemo } from "react";
import type { IssuePage } from "@/lib/types";
import { useCursorResults } from "./use-cursor-results";
export function useIssueResults(initial: IssuePage, query: string, path = "/issues") {
  const first = useMemo(
    () => ({ items: initial.issues, total: initial.total, nextCursor: initial.nextCursor }),
    [initial],
  );
  const results = useCursorResults(first, query, path, "issues");
  return {
    ...results,
    page: {
      ...initial,
      issues: results.page.items,
      total: results.page.total,
      nextCursor: results.page.nextCursor,
    },
  };
}
