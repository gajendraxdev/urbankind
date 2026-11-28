type ReviewState = "unverified" | "pending" | "rejected" | "verified";

/** Public identity changes may arrive before the privately loaded application details. */
export function authorityReviewState(
  current: { status: string; verified: boolean },
  loaded: { application: { status: string } | null; approved: boolean },
) {
  const status: ReviewState = current.verified
    ? "verified"
    : current.status === "pending" || current.status === "rejected"
      ? current.status
      : "unverified";
  const loadedStatus: ReviewState = loaded.approved
    ? "verified"
    : loaded.application?.status === "pending" || loaded.application?.status === "rejected"
      ? loaded.application.status
      : "unverified";
  const changed = status !== loadedStatus;
  return {
    status,
    changed,
    // Public identity approval alone cannot establish approval of the loaded service scope.
    canHandle:
      status === "verified" && loaded.approved && loaded.application?.status === "approved",
    showFeedback: !changed && (loaded.application?.status !== "approved" || loaded.approved),
  };
}
