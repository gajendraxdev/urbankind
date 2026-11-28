import Link from "next/link";
import { Heart } from "lucide-react";
import type { SupportKind, SupportTarget } from "@urbankind/shared";
import { api } from "@/lib/server-api";

export async function SupportButton({
  kind,
  slug,
  label = "Support",
}: {
  kind: SupportKind;
  slug: string;
  label?: string;
}) {
  // Use checkout's server eligibility, including owner settings, identity and event status.
  // An unavailable optional action must not prevent the public profile from loading.
  const target = await api<SupportTarget>(`/support/${kind}/${encodeURIComponent(slug)}`, {
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!target?.available) return null;
  const href = kind === "campaign" ? `/give/${slug}` : `/support/${kind}/${slug}`;
  return (
    <Link className="support-button" href={href}>
      <Heart size={18} strokeWidth={1.8} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
