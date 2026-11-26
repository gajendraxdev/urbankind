"use client";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { starterCities, type City } from "@urbankind/shared";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { LocationChoice } from "@/lib/location";
type Context = {
  city: City;
  cities: City[];
  user: Me["user"];
  loading: boolean;
  selectLocation: (choice: LocationChoice) => void;
  location: LocationChoice | null;
  refresh: () => Promise<void>;
};
const PlatformContext = createContext<Context | null>(null);
export function PlatformProvider({
  children,
  initialCity = "pune",
}: {
  children: React.ReactNode;
  initialCity?: string;
}) {
  const [cities, setCities] = useState<City[]>([...starterCities]),
    [citySlug, setCity] = useState(initialCity),
    [user, setUser] = useState<Me["user"]>(null),
    [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<LocationChoice | null>(null);
  const router = useRouter(),
    pathname = usePathname();
  const refresh = useCallback(async () => {
    try {
      const me = await api<Me>("/me");
      setUser(me.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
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
    setCity(choice.city.slug);
    router.refresh();
  }
  const city = cities.find((c) => c.slug === citySlug) ?? location?.city ?? cities[0];
  return (
    <PlatformContext.Provider
      value={{ city, cities, user, loading, selectLocation, location, refresh }}
    >
      {children}
    </PlatformContext.Provider>
  );
}
export function usePlatform() {
  const context = useContext(PlatformContext);
  if (!context) throw new Error("PlatformProvider is missing");
  return context;
}
