import type { MediaVariantSize } from "@urbankind/shared";
import { bundledImageVersions, bundledPhotoWidths } from "./bundled-image-versions.ts";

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

/** Width descriptors use encoded widths, not long-edge limits (portrait photos differ). */
export function responsivePhoto(src: string, size: MediaVariantSize, sizes?: string) {
  if (!sizes || size === "thumb") return { src: photoSource(src, size) };
  const width = bundledPhotoWidths[src];
  if (!width) {
    // Uploaded objects have no exposed dimensions. Honour the explicit role without
    // inventing descriptors; wide tiles request detail, compact report cards request card.
    return { src: photoSource(src, size) };
  }
  const candidates = new Map<number, string>();
  candidates.set(width.card, photoSource(src, "card"));
  candidates.set(width.detail, photoSource(src, "detail"));
  return {
    src: photoSource(src, size),
    sizes,
    srcSet: [...candidates]
      .sort(([a], [b]) => a - b)
      .map(([width, url]) => `${url} ${width}w`)
      .join(", "),
  };
}
