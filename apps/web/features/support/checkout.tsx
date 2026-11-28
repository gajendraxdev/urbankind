"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Clock3, Heart, LoaderCircle, X } from "lucide-react";
import type { DonationOrder } from "@urbankind/shared";
import { usePlatform } from "@/components/provider";
import { Select } from "@/components/select";
import { api, ApiError } from "@/lib/api";
import { rupee, when } from "@/lib/format";
import { SupportError, useSupportData } from "./support-data";
import { checkoutRecord, SupportOperation, supportHref } from "./support-model";

export function DonationCheckout({ id }: { id: string }) {
  const { user, loading: accountLoading } = usePlatform();
  const {
    data,
    error: readError,
    needsSignIn,
    loading,
    reload,
    clear,
    accessDenied,
  } = useSupportData<DonationOrder>(`/donation-orders/${id}`);
  const [decision, setDecision] = useState<{ owner: string; order: DonationOrder } | null>(null),
    [busy, setBusy] = useState<"complete" | "cancel" | "status" | null>(null),
    [outcome, setOutcome] = useState("success"),
    [error, setError] = useState(""),
    [uncertain, setUncertain] = useState(false),
    [accessFailure, setAccessFailure] = useState<{
      scope: string;
      message: string;
      signIn: boolean;
    } | null>(null);
  const operations = useRef(new SupportOperation()),
    feedback = useRef<HTMLDivElement>(null);
  const scope = `${user?.id ?? ""}:${id}`,
    currentScope = useRef(scope);
  currentScope.current = scope;
  const localDecision =
    decision && user && decision.owner === user.id && decision.order.id === id
      ? decision.order
      : null;
  const localFailure = accessFailure?.scope === scope ? accessFailure : null;
  const denied = accessDenied || !!localFailure;
  const order = checkoutRecord(data, localDecision, denied);
  useEffect(() => {
    const operation = operations.current;
    operation.reset();
    setDecision(null);
    setError("");
    setUncertain(false);
    setOutcome("success");
    setBusy(null);
    setAccessFailure(null);
    return () => operation.reset();
  }, [scope]);
  useEffect(() => {
    if (denied) {
      operations.current.reset();
      setDecision(null);
      setBusy(null);
    }
  }, [denied]);
  useEffect(() => {
    if (data) {
      setAccessFailure(null);
      setUncertain(false);
      if (data.status !== "pending") setError("");
    }
  }, [data]);
  useEffect(() => {
    if (error) feedback.current?.focus();
  }, [error]);
  useEffect(() => {
    if (order?.status !== "pending") return;
    const remaining = Date.parse(order.expiresAt) - Date.now();
    const timer = setTimeout(
      () => {
        setDecision(null);
        reload();
      },
      Math.max(20, Math.min(remaining + 25, 2_000_000_000)),
    );
    return () => clearTimeout(timer);
  }, [order?.id, order?.status, order?.expiresAt, reload]);
  async function status() {
    if (!user) return;
    const token = operations.current.begin(scope);
    if (!token) return;
    setBusy("status");
    try {
      const result = await api<DonationOrder>(`/donation-orders/${id}`);
      if (!operations.current.current(token, currentScope.current)) return;
      setDecision({ owner: user.id, order: result });
      setUncertain(false);
      setError("");
      reload();
    } catch (e) {
      if (!operations.current.current(token, currentScope.current)) return;
      if (denyAccess(e)) return;
      setError(e instanceof Error ? e.message : "Could not check payment status.");
    } finally {
      if (operations.current.finish(token, currentScope.current)) setBusy(null);
    }
  }
  function denyAccess(error: unknown) {
    if (!(error instanceof ApiError) || ![401, 403, 404].includes(error.status)) return false;
    clear();
    setDecision(null);
    setUncertain(true);
    setError("");
    setAccessFailure({ scope, message: error.message, signIn: error.status === 401 });
    return true;
  }
  async function decide(action: "complete" | "cancel") {
    if (!user || !order?.canManage || order.status !== "pending" || uncertain || denied) return;
    const token = operations.current.begin(scope);
    if (!token) return;
    setBusy(action);
    setError("");
    try {
      const result = await api<DonationOrder>(`/donation-orders/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "complete" ? { outcome } : {}),
      });
      if (!operations.current.current(token, currentScope.current)) return;
      setDecision({ owner: user.id, order: result });
      reload();
    } catch (e) {
      if (!operations.current.current(token, currentScope.current)) return;
      if (denyAccess(e)) return;
      const message = e instanceof Error ? e.message : "Could not confirm the checkout result.";
      let reconciled = false;
      try {
        const latest = await api<DonationOrder>(`/donation-orders/${id}`);
        if (!operations.current.current(token, currentScope.current)) return;
        setDecision({ owner: user.id, order: latest });
        reconciled = latest.status !== "pending";
        setUncertain(false);
      } catch (checkError) {
        if (!operations.current.current(token, currentScope.current)) return;
        if (denyAccess(checkError)) return;
        setUncertain(true);
      }
      setError(reconciled ? "" : message);
    } finally {
      if (operations.current.finish(token, currentScope.current)) setBusy(null);
    }
  }
  if (accountLoading || (loading && !readError && !localFailure && !order))
    return <div className="skeleton" aria-label="Loading checkout" />;
  if (!user)
    return (
      <div className="panel">
        <h1>Sign in to view checkout</h1>
        <Link className="btn" href={`/login?next=${encodeURIComponent(`/checkout/${id}`)}`}>
          Sign in
        </Link>
      </div>
    );
  if (!order)
    return (
      <div className="panel form-stack">
        <SupportError
          error={localFailure?.message || readError}
          needsSignIn={localFailure?.signIn || needsSignIn}
          onRetry={() => {
            setAccessFailure(null);
            reload();
          }}
        />
        <Link className="text-link" href="/you/support">
          Back to support history
        </Link>
      </div>
    );
  const complete = order.status === "succeeded",
    terminal = order.status !== "pending";
  const statusCopy = {
    succeeded: [
      "Test payment completed",
      "Your test contribution is recorded. No money was charged.",
    ],
    failed: [
      "Test payment failed",
      "No money was charged. You can start a new checkout and try again.",
    ],
    cancelled: ["Checkout cancelled", "No contribution was completed and no money was charged."],
    expired: [
      "Checkout expired",
      "This checkout is no longer active. Start a new one to continue.",
    ],
    pending: ["Review your support", "Check the recipient, purpose and amount before continuing."],
  }[order.status];
  const StatusIcon = complete
    ? Check
    : order.status === "failed"
      ? CircleAlert
      : order.status === "expired"
        ? Clock3
        : order.status === "cancelled"
          ? X
          : Heart;
  return (
    <div className="support-checkout">
      <Link className="text-link" href={supportHref(order.kind, order.slug)}>
        Back to support
      </Link>
      <section className="panel form-stack support-checkout-card">
        <div className={`support-result-icon ${complete ? "is-success" : ""}`}>
          <StatusIcon size={30} aria-hidden="true" />
        </div>
        <div className="support-result-heading" role={terminal ? "status" : undefined}>
          <p className="kicker">{terminal ? "PAYMENT RECORD" : "CHECKOUT"}</p>
          <h1>{statusCopy[0]}</h1>
          <p>{statusCopy[1]}</p>
        </div>
        <dl className="support-checkout-details">
          <div>
            <dt>Recipient</dt>
            <dd>
              <Link className="text-link" href={`/organisations/${order.organisation.slug}`}>
                {order.organisation.name}
              </Link>
            </dd>
          </div>
          {order.kind !== "organisation" ? (
            <div>
              <dt>Purpose</dt>
              <dd>{order.title}</dd>
            </div>
          ) : null}
          <div>
            <dt>Amount</dt>
            <dd className="support-checkout-amount">{rupee(order.amount)}</dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>
              <span className="pill">Mock payment</span>
            </dd>
          </div>
        </dl>
        {error ? (
          <div ref={feedback} tabIndex={-1} className="banner bad" role="alert">
            <p>{error}</p>
            <button
              type="button"
              className="text-link"
              disabled={!!busy}
              onClick={() => void status()}
            >
              {busy === "status" ? "Checking…" : "Check checkout status"}
            </button>
          </div>
        ) : null}
        {readError ? (
          <SupportError error={readError} needsSignIn={needsSignIn} onRetry={reload} />
        ) : null}
        {!terminal && order.canManage ? (
          <>
            <p className="support-mode">
              <span className="support-mode-dot" />
              No card or bank details are needed. This is a test checkout.
            </p>
            <details className="support-test-options">
              <summary>Test checkout options</summary>
              <label className="field">
                Payment outcome
                <Select
                  aria-label="Mock payment outcome"
                  value={outcome}
                  onValueChange={setOutcome}
                  disabled={!!busy}
                >
                  <option value="success">Successful test payment</option>
                  <option value="failure">Failed test payment</option>
                </Select>
              </label>
            </details>
            <div className="support-checkout-actions">
              <button
                type="button"
                className="btn full"
                disabled={!!busy || uncertain}
                onClick={() => void decide("complete")}
              >
                {busy === "complete" ? (
                  <>
                    <LoaderCircle className="support-spinning" size={18} aria-hidden="true" />
                    Processing test payment…
                  </>
                ) : (
                  "Complete test payment"
                )}
              </button>
              <button
                type="button"
                className="btn-quiet full"
                disabled={!!busy || uncertain}
                onClick={() => void decide("cancel")}
              >
                {busy === "cancel" ? "Cancelling…" : "Cancel checkout"}
              </button>
            </div>
          </>
        ) : !terminal ? (
          <p className="fine">Only the donor can complete or cancel this checkout.</p>
        ) : (
          <div className="actions">
            {order.status !== "succeeded" && order.canManage ? (
              <Link className="btn" href={supportHref(order.kind, order.slug)}>
                Start a new checkout
              </Link>
            ) : null}
            <Link
              className={complete ? "btn" : "btn-quiet"}
              href={
                order.canManage
                  ? "/you/support"
                  : `/workspace?organisation=${order.organisation.slug}&section=Support`
              }
            >
              {order.canManage ? "View support history" : "Back to organisation reporting"}
            </Link>
          </div>
        )}
        <details className="support-record-details">
          <summary>Record details</summary>
          <dl>
            <div>
              <dt>Reference</dt>
              <dd>{order.id}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{when(order.createdAt)}</dd>
            </div>
            {order.status === "pending" ? (
              <div>
                <dt>Expires</dt>
                <dd>{when(order.expiresAt)}</dd>
              </div>
            ) : null}
          </dl>
        </details>
        <p className="fine">
          This is a test payment record, not proof of funds received or a tax receipt.
        </p>
      </section>
    </div>
  );
}
