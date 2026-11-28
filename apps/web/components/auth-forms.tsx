"use client";
import { ValidatedForm, InputControl } from "@/components/form-validation";
import { Select } from "@/components/select";
import { api, ApiError } from "@/lib/api";
import type { ValidationController } from "./form-validation";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { usePlatform } from "./provider";
import { Brand } from "./ui";
import { LocationPicker } from "./location-picker";
import type { LocationChoice } from "@/lib/location";
import {
  safeReturnPath as safeNext,
  authPageHref,
  postOnboardingDestination,
} from "@urbankind/shared";
import { CausePicker } from "./cause-picker";
import { ContextHelp } from "./context-help";
export function AuthScreen({ signup = false }: { signup?: boolean }) {
  const router = useRouter(),
    { refresh } = usePlatform();
  const [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [devCode, setDevCode] = useState("");
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get("next"), "");
  const [retry, setRetry] = useState(0);
  const [resendAt, setResendAt] = useState(0),
    [seconds, setSeconds] = useState(0);
  const pending = useRef(false);
  const [options, setOptions] = useState<{
    google: boolean;
    email: boolean;
    development: boolean;
  } | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "google")
      setMessage("Google sign-in could not finish. Try again or continue with email.");
  }, []);
  useEffect(() => {
    let alive = true;
    api<{ google: boolean; email: boolean; development: boolean }>("/auth/options")
      .then((value) => {
        if (alive) setOptions(value);
      })
      .catch(() => {
        if (alive)
          setMessage("Account services are currently unavailable. Please try again shortly.");
      });
    return () => {
      alive = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!sent) {
      setSeconds(0);
      return;
    }
    const tick = () => setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resendAt, sent]);
  async function requestCode() {
    const result = await api<{ devCode?: string }>("/auth/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setDevCode(result.devCode ?? "");
    setSent(true);
    setCode("");
    setResendAt(Date.now() + 60000);
  }
  async function resend() {
    if (pending.current || seconds) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      await requestCode();
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send a new code.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>, validation: ValidationController) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!sent) {
        await requestCode();
      } else {
        const next = new URLSearchParams(window.location.search).get("next") ?? undefined;
        const result = await api<{ redirectTo: string }>("/auth/verify", {
          method: "POST",
          body: JSON.stringify({ email, code, next }),
        });
        await refresh();
        router.replace(safeNext(result.redirectTo));
        router.refresh();
      }
    } catch (error) {
      validation.showServerErrors(error);
      if (sent && error instanceof ApiError && error.status === 401)
        validation.showFieldErrors({ code: error.message });
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="auth-shell">
      <aside className="auth-story">
        <Brand />
        <div>
          <span className="eyebrow">A LITTLE MORE KIND.</span>
          <h2>
            Your city.
            <br />
            Your people.
            <br />
            <em>Your kind of change.</em>
          </h2>
          <p>There’s a whole community waiting to make good things happen. You belong here.</p>
        </div>
        <small>Illustrative community photography · UrbanKind</small>
      </aside>
      <section className="auth-panel">
        <Link href="/" className="text-link">
          Back to UrbanKind
        </Link>
        <div className="auth-box">
          <span className="feature-icon">
            <Icon name={sent ? "shield" : "heart"} />
          </span>
          <p className="kicker">{sent ? "CHECK YOUR INBOX" : "WELCOME TO THE NEIGHBOURHOOD"}</p>
          <h1>
            {sent ? "Check your inbox" : signup ? "Create your account" : "Sign in to UrbanKind"}
          </h1>
          <p className="lede">
            {sent
              ? `Enter the six-digit code for ${email}. It expires in 10 minutes.`
              : signup
                ? "Track reports, join activities and connect with your community."
                : "Continue to your reports, activities and organisations."}
          </p>
          {!sent && options?.google ? (
            <>
              <button
                className="google-button"
                disabled={busy || !options?.google}
                onClick={() => {
                  const next = safeNext(
                    new URLSearchParams(window.location.search).get("next"),
                    "",
                  );
                  window.location.href = `/backend/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`;
                }}
              >
                <span className="google-g">G</span>Continue with Google
              </button>
              <div className="divider">
                <span>or continue with email</span>
              </div>
            </>
          ) : null}
          <ValidatedForm onSubmit={submit}>
            <fieldset disabled={busy} style={{ display: "contents" }}>
              <label className="field">
                {sent ? "Verification code" : "Email address"}
                {sent ? (
                  <InputControl
                    name="code"
                    hint="Enter the six-digit code from your email."
                    patternMessage="Enter all six digits."
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    required
                    placeholder="000000"
                    className="code-input"
                  />
                ) : (
                  <InputControl
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                )}
              </label>
              <button
                className="btn full"
                disabled={busy || !options || (!options.email && !options.development)}
              >
                {busy ? "Just a moment…" : sent ? "Verify & continue" : "Continue with email"}
              </button>
            </fieldset>
          </ValidatedForm>
          {devCode ? (
            <p className="banner">
              Local development only: <strong>{devCode}</strong>. No email was sent.
            </p>
          ) : null}
          {sent ? (
            <div className="auth-recovery">
              <button
                className="text-link"
                type="button"
                disabled={busy || seconds > 0}
                onClick={() => void resend()}
              >
                {seconds ? `Resend code in ${seconds}s` : "Send a new code"}
              </button>
              <button
                className="text-link"
                type="button"
                disabled={busy}
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setDevCode("");
                  setMessage("");
                }}
              >
                Use a different email
              </button>
            </div>
          ) : null}
          {!options && message ? (
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                setMessage("");
                setRetry((value) => value + 1);
              }}
            >
              Retry account connection
            </button>
          ) : null}
          {message ? (
            <p role="alert" className="banner bad">
              {message}
            </p>
          ) : null}
          <p className="auth-switch">
            {signup ? "Already part of the community?" : "New around here?"}{" "}
            <Link href={authPageHref(signup ? "/login" : "/signup", next)}>
              {signup ? "Sign in" : "Create an account"}
            </Link>
          </p>
          <p className="fine">
            Your account is private. Reports and photos become public after publication checks or
            admin approval, so your community can help.
          </p>
          <p className="fine">
            By continuing, you agree to our <Link href="/terms">Terms of use</Link>. Read our{" "}
            <Link href="/privacy">Privacy notice</Link> to understand how your information is
            handled.
          </p>
        </div>
      </section>
    </main>
  );
}
export function ProfileForm({ onboarding = false }: { onboarding?: boolean }) {
  const { user, cities, city, location, selectLocation, refresh, loading } = usePlatform(),
    router = useRouter();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [home, setHome] = useState<LocationChoice | null>(null);
  const homeCity =
    home?.city ??
    (onboarding ? (location?.city ?? city) : (cities.find((c) => c.slug === user?.city) ?? city));
  async function save(e: React.FormEvent<HTMLFormElement>, validation: ValidationController) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const f = new FormData(e.currentTarget),
      body = Object.fromEntries(f);
    try {
      await api("/me", { method: "PATCH", body: JSON.stringify(body) });
      if (home) selectLocation(home);
      await refresh();
      if (onboarding) {
        router.push(
          postOnboardingDestination(
            String(body.role),
            new URLSearchParams(window.location.search).get("next"),
          ),
        );
      } else setMessage("Your profile is up to date.");
    } catch (error) {
      validation.showServerErrors(error);
      setMessage(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <div className="skeleton" />;
  if (!user)
    return (
      <div className="empty-state">
        <Icon name="user" />
        <h2>A place of your own.</h2>
        <p>Sign in to set up your profile and choose your community.</p>
        <Link className="btn" href="/login">
          Sign in
        </Link>
      </div>
    );
  return (
    <ValidatedForm className="panel form-stack" onSubmit={save}>
      <fieldset disabled={busy} style={{ display: "contents" }}>
        <div className="form-heading">
          <Icon name="user" />
          <div>
            <div className="heading-title-row">
              <h2>Your profile</h2>
              <ContextHelp label="About your profile">
                <p>
                  A few details help us connect you with your community. You can update these later.
                </p>
              </ContextHelp>
            </div>
          </div>
        </div>
        <label className="field">
          Your name
          <InputControl
            name="name"
            minLength={2}
            maxLength={80}
            required
            defaultValue={user.name}
            autoComplete="name"
          />
        </label>
        <div className="onboarding-location">
          <div className="heading-title-row">
            <p className="kicker">Your location</p>
            <ContextHelp label="About your location">
              <p>
                Choose a starting point for nearby activity. You can report and volunteer anywhere.
                Your neighbourhood is an optional area or locality within your city.
              </p>
            </ContextHelp>
          </div>
          <LocationPicker
            field
            city={homeCity}
            cities={cities}
            selected={!!home || !!location || !onboarding}
            onSelect={setHome}
          />
          <InputControl type="hidden" name="city" value={homeCity.slug} />
          <label className="field">
            Neighbourhood
            <InputControl
              name="neighbourhood"
              maxLength={80}
              key={home?.neighbourhood ?? "initial"}
              defaultValue={home?.neighbourhood || user.neighbourhood || ""}
              placeholder="Your neighbourhood (optional)"
            />
          </label>
        </div>
        <label className="field">
          I’m here as a
          <Select aria-label="Participation role" name="role" defaultValue={user.role}>
            <option value="citizen">Citizen: report and follow local issues</option>
            <option value="volunteer">Volunteer: give my time and skills</option>
            <option value="organisation">Organisation: bring people together</option>
          </Select>
        </label>
        <CausePicker key={user.id} defaultValue={user.interests} />
        <button disabled={busy} className="btn">
          {busy ? "Saving…" : onboarding ? "Let’s get involved" : "Save profile"}
        </button>
        {onboarding && !home && !location ? (
          <p className="fine">Prefer to explore first? Continue now and set your location later.</p>
        ) : null}
        {message ? (
          <p className="banner" role="status">
            {message}
          </p>
        ) : null}
      </fieldset>
    </ValidatedForm>
  );
}
