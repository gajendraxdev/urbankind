import Link from "next/link";
import { Heart } from "lucide-react";

export function SupportButton({ href, label = "Support" }: { href: string; label?: string }) {
  return (
    <Link className="support-button" href={href}>
      <Heart size={18} strokeWidth={1.8} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
