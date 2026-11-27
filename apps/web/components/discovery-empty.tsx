"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlatform } from "./provider";
import { Icon } from "./icons";
import {
  canManageOrganisation,
  discoveryEmptyContent,
  type DiscoveryKind,
} from "@/lib/discovery-content";

export function DiscoveryEmpty({
  kind,
  everywhereHref,
}: {
  kind: DiscoveryKind;
  everywhereHref?: string;
}) {
  const { locationChosen, user } = usePlatform();
  const path = usePathname();
  const params = useSearchParams();
  const local = locationChosen && params.get("scope") !== "everywhere";
  const all = new URLSearchParams(params);
  all.set("scope", "everywhere");
  const content = discoveryEmptyContent(kind, local, canManageOrganisation(user));
  return (
    <section className="discovery-empty">
      <span className="discovery-empty-icon">
        <Icon name={content.icon} />
      </span>
      <div>
        <h2>{content.title}</h2>
        <p>{content.description}</p>
        <div className="actions">
          {content.primary ? (
            <Link className="btn btn-small" href={content.primary.href}>
              {content.primary.label}
            </Link>
          ) : null}
          {local ? (
            <Link
              className={content.primary ? "text-link" : "btn btn-small"}
              href={everywhereHref ?? `${path}?${all}`}
            >
              Explore everywhere <Icon name="arrow-up-right" className="inline-arrow" />
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
