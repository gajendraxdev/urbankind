/** Build from the public authority so an internal server port cannot survive a proxy redirect. */
export function signInRedirectUrl(
  requestUrl: string,
  requestedPath: string,
  headers: Pick<Headers, "get">,
) {
  const internal = new URL(requestUrl);
  const protocol = headers.get("x-forwarded-proto") === "https" ? "https:" : internal.protocol;
  const host = headers.get("host") ?? internal.host;
  const url = new URL("/login", `${protocol}//${host}`);
  url.searchParams.set("next", requestedPath);
  return url;
}
