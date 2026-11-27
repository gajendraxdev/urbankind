"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlatform } from "./provider";
import { Icon } from "./icons";

export function DiscoveryEmpty({
  title = "A little care could start something here.",
  description = "No published reports are available in this view yet. Your first report could help neighbours notice what needs attention.",
  compact = false,
}: {
  title?: string;
  description?: string;
  compact?: boolean;
}) {
  const { locationChosen } = usePlatform();
  const path = usePathname();
  const params = useSearchParams();
  const local = locationChosen && params.get("scope") !== "everywhere";
  const all = new URLSearchParams(params);
  all.set("scope", "everywhere");
  return (
    <section className={`discovery-empty${compact ? " discovery-empty-compact" : ""}`}>
      {!compact ? (
        <div className="empty-map-art" aria-hidden="true">
          <span>
            <Icon name="report" />
          </span>
          <i />
          <i />
        </div>
      ) : null}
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
              Explore everywhere <Icon name="arrow-up-right" className="inline-arrow" />
            </Link>
          ) : (
            <Link className="text-link" href="/#how">
              How UrbanKind works <Icon name="arrow-up-right" className="inline-arrow" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
