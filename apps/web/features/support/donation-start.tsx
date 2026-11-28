"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Heart } from "lucide-react";
import type { SupportTarget } from "@urbankind/shared";
import {
  InputControl,
  ValidatedForm,
  type ValidationController,
} from "@/components/form-validation";
import { usePlatform } from "@/components/provider";
import { api, ApiError } from "@/lib/api";
import { rupee } from "@/lib/format";
import { DonationRequestKey, SupportOperation, donationAmount, supportHref } from "./support-model";

export function DonationStart({
  target,
  initialAmount = 500,
}: {
  target: SupportTarget;
  initialAmount?: number;
}) {
  const { user, loading: accountLoading } = usePlatform(),
    router = useRouter();
  const hintId = useId();
  const [amount, setAmount] = useState(String(donationAmount(initialAmount) ?? 500)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const requests = useRef(new DonationRequestKey()),
    operations = useRef(new SupportOperation()),
    feedback = useRef<HTMLParagraphElement>(null);
  const scope = `${user?.id ?? ""}:${target.kind}:${target.slug}`,
    currentScope = useRef(scope);
  currentScope.current = scope;
  useEffect(() => {
    const operation = operations.current;
    operation.reset();
    setBusy(false);
    setError("");
    return () => operation.reset();
  }, [scope]);
  async function start(event: React.FormEvent<HTMLFormElement>, validation: ValidationController) {
    event.preventDefault();
    if (accountLoading) return;
    const value = donationAmount(amount);
    if (value === null) {
      validation.showFieldErrors({ amount: "Enter a whole-rupee amount from ₹100 to ₹50,000." });
      return;
    }
    if (!user) {
      router.push(
        `/login?next=${encodeURIComponent(`${supportHref(target.kind, target.slug)}?amount=${value}`)}`,
      );
      return;
    }
    const token = operations.current.begin(scope);
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>("/donation-orders", {
        method: "POST",
        body: JSON.stringify({
          kind: target.kind,
          slug: target.slug,
          amount: value,
          requestKey: requests.current.for(user.id, target.kind, target.slug, value),
        }),
      });
      if (operations.current.current(token, currentScope.current))
        router.push(`/checkout/${encodeURIComponent(result.id)}`);
    } catch (e) {
      if (!operations.current.current(token, currentScope.current)) return;
      if (!validation.showServerErrors(e)) {
        setError(
          e instanceof Error ? e.message : "Checkout could not be started. Please try again.",
        );
        requestAnimationFrame(() => feedback.current?.focus());
      }
      if (e instanceof ApiError && e.status === 401)
        router.push(
          `/login?next=${encodeURIComponent(`${supportHref(target.kind, target.slug)}?amount=${value}`)}`,
        );
    } finally {
      if (operations.current.finish(token, currentScope.current)) setBusy(false);
    }
  }
  if (!target.available)
    return (
      <section className="panel support-unavailable">
        <Heart aria-hidden="true" size={26} />
        <h2>Support is not available yet</h2>
        <p>{target.reason || "This organisation is not accepting support right now."}</p>
      </section>
    );
  return (
    <ValidatedForm
      className="panel support-donation-form form-stack"
      aria-label={`Support ${target.title}`}
      onSubmit={start}
    >
      <div>
        <p className="kicker">YOUR SUPPORT</p>
        <h2>Choose an amount</h2>
      </div>
      <div className="support-amounts" role="group" aria-label="Suggested support amounts">
        {[250, 500, 1000, 2500].map((value) => (
          <button
            type="button"
            key={value}
            className="support-amount"
            aria-pressed={Number(amount) === value}
            onClick={() => setAmount(String(value))}
            disabled={busy}
          >
            {rupee(value)}
          </button>
        ))}
      </div>
      <label className="field">
        Amount (₹)
        <InputControl
          name="amount"
          type="number"
          inputMode="numeric"
          min={100}
          max={50000}
          step={1}
          aria-describedby={hintId}
          required
          value={amount}
          disabled={busy}
          onChange={(e) => setAmount(e.target.value)}
        />
        <small id={hintId} className="fine">
          ₹100 to ₹50,000, in whole rupees.
        </small>
      </label>
      <div className="support-recipient">
        <span>Recipient</span>
        <strong>{target.organisation.name}</strong>
        {target.kind !== "organisation" ? (
          <>
            <span>Purpose</span>
            <strong>{target.title}</strong>
          </>
        ) : null}
      </div>
      <p className="support-mode">
        <span className="support-mode-dot" />
        Test checkout. No money will be charged.
      </p>
      <button className="btn full" type="submit" disabled={busy || accountLoading}>
        {busy
          ? "Preparing checkout…"
          : accountLoading
            ? "Loading account…"
            : user
              ? "Continue to checkout"
              : "Sign in to continue"}
        <ArrowRight size={17} aria-hidden="true" />
      </button>
      {error ? (
        <p ref={feedback} tabIndex={-1} className="banner bad" role="alert">
          {error}
        </p>
      ) : null}
    </ValidatedForm>
  );
}
