import type { ImgHTMLAttributes } from "react";
import type { MediaVariantSize } from "@urbankind/shared";
import { responsivePhoto } from "@/lib/photo-source";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & {
  src: string;
  size?: MediaVariantSize;
};

/** Load prepared bytes at the requested size; no request-time image transformation. */
export function Photo({
  src,
  size = "card",
  loading = "lazy",
  decoding = "async",
  sizes,
  ...props
}: Props) {
  return (
    <img {...props} {...responsivePhoto(src, size, sizes)} loading={loading} decoding={decoding} />
  );
}
