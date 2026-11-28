import test from "node:test";
import assert from "node:assert/strict";
import { signInHref, signInRedirectUrl } from "../lib/sign-in-redirect.ts";

test("expired form submissions return to the selected organisation, section and filters", () => {
  for (const query of [
    "?organisation=second-org&section=Support",
    "organisation=second-org&section=Verification&return=%2Fyou%3Ffilter%3Dopen",
    "",
  ]) {
    const next = new URL(signInHref("/workspace", query), "https://test.invalid").searchParams.get(
      "next",
    );
    const expected = `/workspace${query ? `?${query.replace(/^\?/, "")}` : ""}`;
    assert.equal(next, expected);
  }
});

test("proxy sign-in redirects discard the internal port and preserve the requested action", () => {
  const requestedPath = "/organisations/new?source=directory";
  const redirect = signInRedirectUrl(
    "http://localhost:3000/organisations/new?source=directory",
    requestedPath,
    new Headers({ host: "urbankind.thesudoer.com", "x-forwarded-proto": "https" }),
  );
  assert.equal(redirect.origin, "https://urbankind.thesudoer.com");
  assert.equal(redirect.pathname, "/login");
  assert.equal(redirect.searchParams.get("next"), requestedPath);
});

test("explicit public ports and IPv6 authorities survive sign-in redirects", () => {
  for (const [host, protocol, expected] of [
    ["localhost:3108", "http", "http://localhost:3108"],
    ["urban.example:8443", "https", "https://urban.example:8443"],
    ["[::1]:3108", "http", "http://[::1]:3108"],
    ["[2001:db8::1]", "https", "https://[2001:db8::1]"],
    ["urban.example:443", "https", "https://urban.example"],
  ])
    assert.equal(
      signInRedirectUrl(
        "http://localhost:3000/settings",
        "/settings",
        new Headers({ host, "x-forwarded-proto": protocol }),
      ).origin,
      expected,
    );
});

test("direct requests without a host header retain their original authority", () => {
  assert.equal(
    signInRedirectUrl("http://127.0.0.1:3108/settings", "/settings", new Headers()).origin,
    "http://127.0.0.1:3108",
  );
});
