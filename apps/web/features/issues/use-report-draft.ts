"use client";
import { useCallback, useEffect, useState } from "react";
import {
  clearReportDraft,
  loadReportDraft,
  prepareReportDraft,
  saveReportDraft,
  type ReportDraft,
} from "@/lib/report-draft";

export function useReportDraft(restore: (draft: ReportDraft, photo: Blob | null) => void) {
  const [ready, setReady] = useState(false),
    [exists, setExists] = useState(false),
    [restored, setRestored] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    let ownershipError = false;
    prepareReportDraft()
      .catch(() => {
        ownershipError = true;
      })
      .then(() => loadReportDraft())
      .then((record) => {
        if (!alive || !record) return;
        restore(record.draft, record.photo);
        setExists(true);
        setRestored(true);
        setNotice(
          record.legacy
            ? "An older draft was restored. Check its photo and location before submitting."
            : "Your saved draft is restored. Review it before sharing.",
        );
        if (ownershipError)
          setError(
            "Your draft is restored, but this browser could not prepare a separate saved copy. Save again before leaving this tab.",
          );
      })
      .catch(() => {
        if (alive) {
          setExists(true);
          setError(
            "Your saved draft could not be read. You can clear the saved copy, or keep writing here. Browser storage may be unavailable.",
          );
        }
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [restore]);
  const save = useCallback(async (draft: ReportDraft, photo: Blob | null) => {
    await saveReportDraft(draft, photo);
    setExists(true);
    setError("");
    setNotice(
      "Draft saved in this tab. Return here within 7 days to continue. It has not been published.",
    );
  }, []);
  const clear = useCallback(async () => {
    await clearReportDraft();
    setExists(false);
    setError("");
    setNotice("Saved copy cleared. The details currently in your form are unchanged.");
  }, []);
  return { ready, exists, restored, notice, error, save, clear };
}
