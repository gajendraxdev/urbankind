import type { MediaVariantSize } from "@urbankind/shared";
import { bundledImageVersions } from "./bundled-image-versions.ts";

/** Bundled siblings are public; uploaded images retain the authorised original URL. */
export function photoSource(src: string, size: MediaVariantSize) {
  const prepared = bundledImageVersions[src];
  if (prepared) {
    const version = prepared[size];
    return version ? `${src.replace(/\.[^.]+$/, "")}.${size}-${version}.webp` : src;
  }
  if (/^\/(?:media|uploads)\/[a-z]+\/[a-f0-9]+\.(?:jpg|png|webp)$/.test(src))
    return `${src}?size=${size}`;
  return src;
}
