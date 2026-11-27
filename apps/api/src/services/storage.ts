import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { AppError } from "../errors.ts";
import { uploadRoot } from "../paths.ts";

import { checkedKey, putObject, readObject, deleteObject } from "./object-storage.ts";
export function storageProvider() {
  return process.env.STORAGE_PROVIDER === "r2"
    ? "r2"
    : process.env.STORAGE_PROVIDER === "s3"
      ? "s3"
      : "local";
}
export function sniffImage(buffer: Buffer) {
  if (buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { mime: "image/png", ext: "png" };
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255)
    return { mime: "image/jpeg", ext: "jpg" };
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}
export async function putImage(bytes: Buffer, folder = "reports", provider = storageProvider()) {
  if (bytes.length > 5_000_000)
    throw new AppError(413, "file_too_large", "Choose an image smaller than 5 MB.");
  const kind = sniffImage(bytes);
  if (!kind) throw new AppError(415, "unsupported_media", "Choose a JPEG, PNG or WebP image.");
  try {
    bytes = await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84, progressive: true })
      .toBuffer();
  } catch {
    throw new AppError(
      415,
      "invalid_image",
      "This image could not be decoded. Please choose a valid photo under 40 megapixels.",
    );
  }
  const key = `${folder}/${randomBytes(16).toString("hex")}.jpg`;
  checkedKey(key);
  if (provider === "s3" || provider === "r2") await putObject(key, bytes, "image/jpeg", provider);
  else {
    await mkdir(path.join(uploadRoot, folder), { recursive: true });
    await writeFile(path.join(uploadRoot, key), bytes);
  }
  return { key, mime: "image/jpeg", size: bytes.length, provider };
}
export async function getImage(key: string, provider = storageProvider()) {
  checkedKey(key);
  return provider === "s3" || provider === "r2"
    ? readObject(key, provider)
    : readFile(path.join(uploadRoot, key));
}
export async function removeImage(key: string, provider = storageProvider()) {
  checkedKey(key);
  if (provider === "s3" || provider === "r2") await deleteObject(key, provider);
  else
    await unlink(path.join(uploadRoot, key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
}
