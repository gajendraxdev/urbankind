import type {
  DonationOrder,
  DonationStatus,
  SupportKind,
  SupportWorkspace,
} from "@urbankind/shared";
import { signInHref } from "../../lib/sign-in-redirect.ts";

export function supportHref(kind: SupportKind, slug: string) {
  return `/support/${kind}/${encodeURIComponent(slug)}`;
}
export function supportSourceHref(kind: SupportKind, slug: string) {
  return kind === "campaign"
    ? `/give/${encodeURIComponent(slug)}`
    : `/${kind === "mission" ? "missions" : "organisations"}/${encodeURIComponent(slug)}`;
}
export const donationStatusLabels: Record<DonationStatus, string> = {
  pending: "Awaiting checkout",
  succeeded: "Test payment completed",
  failed: "Test payment failed",
  cancelled: "Cancelled",
  expired: "Checkout expired",
};
export function donationAmount(value: unknown) {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(amount) && amount >= 100 && amount <= 50_000 ? amount : null;
}

/** A terminal mutation may beat an older GET. Pending reads never override a fresher GET. */
export function checkoutRecord(
  current: DonationOrder | null,
  decision: DonationOrder | null,
  denied = false,
) {
  if (denied) return null;
  return decision && decision.status !== "pending" ? decision : (current ?? decision);
}

export function supportLoginHref(path: string, query: string) {
  return signInHref(path, query);
}

export type SupportSettingsSnapshot = { scope: string; settings: SupportWorkspace["settings"] };
export function supportSettingsSnapshot(
  previous: SupportSettingsSnapshot | null,
  scope: string,
  settings: SupportWorkspace["settings"],
  replace = false,
): SupportSettingsSnapshot {
  return !previous || previous.scope !== scope || replace ? { scope, settings } : previous;
}

/** Pending work belongs to one account and target; an abandoned response cannot finish newer work. */
export class SupportOperation {
  private pending: { scope: string } | null = null;
  begin(scope: string) {
    if (this.pending?.scope === scope) return null;
    const token = { scope };
    this.pending = token;
    return token;
  }
  current(token: { scope: string }, scope: string) {
    return this.pending === token && token.scope === scope;
  }
  finish(token: { scope: string }, scope: string) {
    if (!this.current(token, scope)) return false;
    this.pending = null;
    return true;
  }
  reset() {
    this.pending = null;
  }
}

/** A network retry of the same submission keeps the original request identity. */
export class DonationRequestKey {
  private fingerprint = "";
  private key = "";
  private generate: () => string;
  constructor(generate: () => string = () => crypto.randomUUID()) {
    this.generate = generate;
  }
  for(account: string, kind: SupportKind, slug: string, amount: number) {
    const next = JSON.stringify([account, kind, slug, amount]);
    if (next !== this.fingerprint) {
      this.fingerprint = next;
      this.key = this.generate();
    }
    return this.key;
  }
}
