"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlatform } from "./provider";
export function DiscoveryScope() {
  const path = usePathname(),
    params = useSearchParams(),
    { city, location } = usePlatform();
  const everywhere = params.get("scope") === "everywhere";
  return (
    <div className="discovery-scope">
      <div className="segmented" aria-label="Discovery area">
        <Link href={path} aria-current={!everywhere ? "page" : undefined}>
          {location ? city.name : "Selected area"}
        </Link>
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
