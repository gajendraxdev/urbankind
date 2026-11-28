import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getImage, sniffImage } from "./storage.ts";

const bundledRoots = [
  new URL("../../../web/public/media/", import.meta.url),
  new URL("../../../web/apps/web/public/media/", import.meta.url),
].map((url) => fileURLToPath(url));

/** Read existing upload or bundled image references without rewriting the report. */
export async function reportImage(image: {
  key: string | null;
  mime: string | null;
  provider: string | null;
  photo_url: string;
}) {
  let bytes: Buffer;
  if (image.key && image.provider) bytes = await getImage(image.key, image.provider);
  else if (image.photo_url.startsWith("/uploads/"))
    bytes = await getImage(image.photo_url.slice("/uploads/".length), "local");
  else {
    if (
      !/^\/media\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(image.photo_url)
    )
      throw new Error("Image metadata is missing or the reference is invalid.");
    const key = image.photo_url.slice("/media/".length);
    let found: Buffer | undefined;
    for (const root of bundledRoots) {
      try {
        const directory = await realpath(root),
          file = await realpath(path.resolve(root, key));
        const relative = path.relative(directory, file);
        if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
          throw new Error("Invalid bundled image path.");
        const info = await stat(file);
        if (!info.isFile() || info.size > 5_000_000) throw new Error("Invalid bundled image size.");
        found = await readFile(file);
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    if (!found) throw new Error("Bundled report image is unavailable.");
    bytes = found;
  }
  const kind = sniffImage(bytes);
  if (!kind) throw new Error("Unsupported report image.");
  return { bytes, mime: kind.mime };
}
