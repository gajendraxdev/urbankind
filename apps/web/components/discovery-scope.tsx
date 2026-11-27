"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
export function DiscoveryScope() {
  const path = usePathname(),
    params = useSearchParams(),
    { city, locationChosen } = usePlatform();
  const everywhere = params.get("scope") === "everywhere" || !locationChosen;
  return (
    <div className="discovery-scope">
      <div className="segmented" aria-label="Discovery area">
        {locationChosen ? (
          <Link href={path} aria-current={!everywhere ? "page" : undefined}>
            {city.name}
          </Link>
        ) : (
          <BrowsingLocation />
        )}
        <Link href={`${path}?scope=everywhere`} aria-current={everywhere ? "page" : undefined}>
          Everywhere
        </Link>
      </div>
      <p className="fine">
        {everywhere
          ? "Discover communities beyond your neighbourhood."
          : "Your starting point is just the beginning."}
      </p>
    </div>
  );
}
