"use client";
import { ValidatedForm, InputControl } from "@/components/form-validation";
import { api, ApiError } from "@/lib/api";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MutationButton } from "./mutation";
export { AuthScreen as LoginForm } from "./auth-forms";
export function ConfirmButton({ slug }: { slug: string }) {
  return (
    <MutationButton path="/issues/confirm" body={{ slug }}>
      Confirm this issue
    </MutationButton>
  );
}
export function JoinButton({ slug }: { slug: string }) {
  return (
    <MutationButton path="/missions/join" body={{ slug }}>
      Count me in
    </MutationButton>
  );
}
export function GiftForm({ slug }: { slug: string }) {
  const [amount, setAmount] = useState(500),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [busy, setBusy] = useState(false),
    router = useRouter();
  async function give(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      await api("/campaigns/contribute", {
        method: "POST",
        body: JSON.stringify({ slug, amount }),
      });
      setMessage("Your contribution is recorded. No payment was taken.");
      router.refresh();
    } catch (e) {
      setFailed(true);
      if (e instanceof ApiError && e.status === 401)
        router.push(`/login?next=${encodeURIComponent(`/give/${slug}`)}`);
      else setMessage(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ValidatedForm className="form-stack" onSubmit={give}>
      <h2>A little support goes a long way.</h2>
      <p className="fine">No payment details or money are collected.</p>
      <div className="chips">
        {[250, 500, 1000].map((v) => (
          <button
            key={v}
            className="chip"
            type="button"
            data-on={v === amount}
            onClick={() => setAmount(v)}
          >
            ₹{v}
          </button>
        ))}
      </div>
      <label className="field">
        Your contribution (₹)
        <InputControl
          type="number"
          min={100}
          max={50000}
          step={1}
          required
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
      </label>
      <button className="btn full" disabled={busy}>
        {busy ? "Recording…" : "Record contribution"}
      </button>
      {message ? (
        <p className={failed ? "banner bad" : "banner"} role={failed ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
    </ValidatedForm>
  );
}
