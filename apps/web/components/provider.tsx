"use client";
import { api, ApiError } from "@/lib/api";
import type { Me } from "@/lib/types";
import { starterCities, type City } from "@urbankind/shared";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { LocationChoice } from "@/lib/location";
import { prepareReportDraft } from "@/lib/report-draft";
type Context = {
  city: City;
  cities: City[];
  user: Me["user"];
  loading: boolean;
  selectLocation: (choice: LocationChoice) => void;
  location: LocationChoice | null;
  locationChosen: boolean;
  refresh: () => Promise<void>;
};
const PlatformContext = createContext<Context | null>(null);
export function PlatformProvider({
  children,
  initialCity = "pune",
  initialLocationChosen = false,
}: {
  children: React.ReactNode;
  initialCity?: string;
  initialLocationChosen?: boolean;
}) {
  const [cities, setCities] = useState<City[]>([...starterCities]),
    [citySlug, setCity] = useState(initialCity),
    [user, setUser] = useState<Me["user"]>(null),
    [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<LocationChoice | null>(null);
  const [locationChosen, setLocationChosen] = useState(initialLocationChosen);
  const [authError, setAuthError] = useState("");
  const requestVersion = useRef(0);
  const router = useRouter(),
    pathname = usePathname();
  useEffect(() => {
    // Claim saved drafts even when a reloaded/duplicated tab starts on another
    // page. Failure must not block browsing; the report form explains it.
    void prepareReportDraft().catch(() => {});
  }, []);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const me = await api<Me>("/me");
      if (version === requestVersion.current) {
        setUser(me.user);
        setAuthError("");
      }
    } catch (error) {
      if (version !== requestVersion.current) return;
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setAuthError("");
      } else
        setAuthError(
          "We couldn’t check your account connection. You may still be signed in; please retry.",
        );
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);
  useEffect(
    () => () => {
      requestVersion.current++;
    },
    [],
  );
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("uk-location") ?? "null",
      ) as LocationChoice | null;
      if (
        saved?.city?.slug === initialCity &&
        Number.isFinite(saved.lat) &&
        Number.isFinite(saved.lng)
      )
        setLocation(saved);
    } catch {}
  }, [initialCity]);
  useEffect(() => {
    void refresh();
  }, [refresh, pathname]);
  useEffect(() => {
    if (!user?.photoPending) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 5 * 60_000;
    async function updatePhoto() {
      const version = requestVersion.current;
      try {
        if (document.visibilityState !== "hidden") {
          const me = await api<Me>("/me", { signal: AbortSignal.timeout(5000) });
          if (!cancelled && version === requestVersion.current) setUser(me.user);
        }
      } catch {
        /* Optional refresh must not interrupt the current screen. */
      }
      if (!cancelled && Date.now() < deadline) timer = setTimeout(updatePhoto, 5000);
    }
    timer = setTimeout(updatePhoto, 5000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [user?.id, user?.photoPending]);
  useEffect(() => {
    api<{ cities: City[] }>("/cities")
      .then((v) => setCities(v.cities))
      .catch(() => {});
  }, []);
  function selectLocation(choice: LocationChoice) {
    document.cookie = `uk_city=${encodeURIComponent(choice.city.slug)};path=/;max-age=31536000;SameSite=Lax`;
    try {
      localStorage.setItem("uk-location", JSON.stringify(choice));
    } catch {}
    setCities((previous) =>
      previous.some((c) => c.slug === choice.city.slug) ? previous : [...previous, choice.city],
    );
    setLocation(choice);
    setLocationChosen(true);
    setCity(choice.city.slug);
    const params = new URLSearchParams(window.location.search);
    if (params.get("scope") === "everywhere") {
      params.delete("scope");
      router.replace(`${pathname}${params.size ? `?${params}` : ""}`);
    } else router.refresh();
  }
  const city = cities.find((c) => c.slug === citySlug) ?? location?.city ?? cities[0];
  return (
    <PlatformContext.Provider
      value={{ city, cities, user, loading, selectLocation, location, locationChosen, refresh }}
    >
      {children}
      {authError ? (
        <div className="auth-status-notice banner bad" role="alert">
          <p>{authError}</p>
          <button className="text-link" type="button" onClick={() => void refresh()}>
            Retry account connection
          </button>
        </div>
      ) : null}
    </PlatformContext.Provider>
  );
}
export function usePlatform() {
  const context = useContext(PlatformContext);
  if (!context) throw new Error("PlatformProvider is missing");
  return context;
}
