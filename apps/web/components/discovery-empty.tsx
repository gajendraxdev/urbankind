"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlatform } from "./provider";
import { Icon } from "./icons";

export function DiscoveryEmpty({
  title = "A little care could start something here.",
  description = "No published reports are available in this view yet. Your first report could help neighbours notice what needs attention.",
}: {
  title?: string;
  description?: string;
}) {
  const { locationChosen } = usePlatform();
  const path = usePathname();
  const params = useSearchParams();
  const local = locationChosen && params.get("scope") !== "everywhere";
  const all = new URLSearchParams(params);
  all.set("scope", "everywhere");
  return (
    <section className="discovery-empty">
      <div className="empty-map-art" aria-hidden="true">
        <span>
          <Icon name="report" />
        </span>
        <i />
        <i />
      </div>
      <div>
        <p className="kicker">ROOM FOR SOMETHING GOOD</p>
        <h2>{title}</h2>
        <p>{description}</p>
        <div className="actions">
          <Link className="btn" href="/report">
            Report an issue
          </Link>
          {local ? (
            <Link className="text-link" href={`${path}?${all}`}>
              Explore everywhere ↗
            </Link>
          ) : (
            <Link className="text-link" href="/#how">
              How UrbanKind works ↗
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
