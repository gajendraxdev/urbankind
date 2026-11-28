import sharp from "sharp";
import { mediaVariantSizes, mediaVariantQuality, type MediaVariantSize } from "@urbankind/shared";
import { AppError } from "../errors.ts";

export const variantNames = Object.keys(mediaVariantSizes) as MediaVariantSize[];

/** Public reads must name an original; derivatives never have independent ownership. */
export function originalImageKey(key: string) {
  if (!/^[a-z]+\/[a-f0-9]+\.(jpg|png|webp)$/.test(key))
    throw new AppError(400, "invalid_media", "Invalid original image reference.");
  return key;
}

export function imageVariantKey(key: string, size: MediaVariantSize) {
  return originalImageKey(key).replace(/\.(jpg|png|webp)$/, `-${size}.webp`);
}

export async function prepareImageVariants(bytes: Buffer) {
  const result: { size: MediaVariantSize; bytes: Buffer }[] = [];
  // Sequential encodes bound peak native memory on small application servers.
  for (const size of variantNames) {
    result.push({
      size,
      bytes: await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" })
        .rotate()
        .resize({
          width: mediaVariantSizes[size],
          height: mediaVariantSizes[size],
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: mediaVariantQuality[size], effort: 3 })
        .toBuffer(),
    });
  }
  return result;
}
