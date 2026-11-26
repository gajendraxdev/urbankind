export function safeReturnPath(value: unknown, fallback = "/city") {
  return typeof value === "string" &&
    /^\/(?!\/|\\)/.test(value) &&
    !/[\\\u0000-\u001f\u007f]/.test(value)
    ? value
    : fallback;
}

// This controls navigation only. Administrative permission is established by
// the API's email allowlist and independently checked on every protected route.
export function postSignInDestination(
  user: { admin: boolean; onboarded: boolean },
  next?: unknown,
) {
  const destination = safeReturnPath(next, user.admin ? "/admin" : "/city");
  return user.admin || user.onboarded
    ? destination
    : `/onboarding?next=${encodeURIComponent(destination)}`;
}
