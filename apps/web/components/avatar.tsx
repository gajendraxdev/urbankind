"use client";
import { useState } from "react";

/** Decorative beside an account/author name, with a consistent image-error fallback. */
export function Avatar({
  name,
  src,
  className = "",
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase() || "U";
  return (
    <span className={`avatar ${className}`.trim()} aria-hidden="true">
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
        />
      ) : (
        initial
      )}
    </span>
  );
}
