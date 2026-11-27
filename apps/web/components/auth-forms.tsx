"use client";
import { Select } from "@/components/select";
import { api } from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./icons";
import { usePlatform } from "./provider";
import { Brand } from "./ui";
import { LocationPicker } from "./location-picker";
import type { LocationChoice } from "@/lib/location";
import { safeReturnPath as safeNext } from "@urbankind/shared";
import { LegalLinks } from "./legal-links";
import { CausePicker } from "./cause-picker";
export function AuthScreen({ signup = false }: { signup?: boolean }) {
  const router = useRouter(),
    { refresh } = usePlatform();
  const [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [devCode, setDevCode] = useState("");
  const [options, setOptions] = useState<{
    google: boolean;
    email: boolean;
    development: boolean;
  } | null>(null);
  useEffect(() => {
    api<{ google: boolean; email: boolean; development: boolean }>("/auth/options")
      .then(setOptions)
      .catch(() =>
        setMessage("Account services are currently unavailable. Please try again shortly."),
      );
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (!sent) {
        const result = await api<{ devCode?: string }>("/auth/request", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setDevCode(result.devCode ?? "");
        setSent(true);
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
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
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
            {sent
              ? "You’re almost here."
              : signup
                ? "Good starts with you."
                : "Hello again, neighbour."}
          </h1>
          <p className="lede">
            {sent
              ? `Enter the six-digit code for ${email}. It expires in 10 minutes.`
              : signup
                ? "Join a community that cares about the places you call home."
                : "Sign in to pick up where you left off."}
          </p>
          {!sent && options?.google ? (
            <>
              <button
                className="google-button"
                disabled={!options?.google}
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
          <form onSubmit={submit}>
            <label className="field">
              {sent ? "Verification code" : "Email address"}
              {sent ? (
                <input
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
                <input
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
          </form>
          {devCode ? (
            <p className="banner">
              Local development only: <strong>{devCode}</strong>. No email was sent.
            </p>
          ) : null}
          {sent ? (
            <button
              className="text-link"
              type="button"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setCode("");
                setDevCode("");
              }}
            >
              Use a different email or request a new code
            </button>
          ) : null}
          {message ? (
            <p role="alert" className="banner bad">
              {message}
            </p>
          ) : null}
          <p className="auth-switch">
            {signup ? "Already part of the community?" : "New around here?"}{" "}
            <Link href={signup ? "/login" : "/signup"}>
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
          <LegalLinks />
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
  async function save(e: React.FormEvent<HTMLFormElement>) {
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
        const next = safeNext(new URLSearchParams(window.location.search).get("next"));
        router.push(body.role === "organisation" ? "/organisations/new" : next);
      } else setMessage("Your profile is up to date.");
    } catch (error) {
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
    <form className="panel form-stack" onSubmit={save}>
      <fieldset disabled={busy} style={{ display: "contents" }}>
        <div className="form-heading">
          <Icon name="user" />
          <div>
            <h2>{onboarding ? "Make yourself at home." : "Your profile"}</h2>
            <p className="muted">A few details help us connect you with your community.</p>
          </div>
        </div>
        <label className="field">
          Your name
          <input
            name="name"
            minLength={2}
            maxLength={80}
            required
            defaultValue={user.name}
            autoComplete="name"
          />
        </label>
        <div className="onboarding-location">
          <p className="kicker">{onboarding ? "FIND YOUR COMMUNITY" : "YOUR STARTING POINT"}</p>
          <LocationPicker
            field
            city={homeCity}
            cities={cities}
            selected={!!home || !!location || !onboarding}
            onSelect={setHome}
          />
          <input type="hidden" name="city" value={homeCity.slug} />
          <p className="fine">
            Use your location or search for a place. This helps you discover nearby activity; you
            can report and volunteer anywhere.
          </p>
          <label className="field">
            Neighbourhood
            <input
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
            <option value="citizen">Citizen — report and follow local issues</option>
            <option value="volunteer">Volunteer — give my time and skills</option>
            <option value="organisation">Organisation — bring people together</option>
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
    </form>
  );
}
