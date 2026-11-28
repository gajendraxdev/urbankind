import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile, realpath, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Seed portraits use the normal owned-media path; the VM only copies prepared JPEG bytes. */
export async function showcasePortraits(
  assets: string[],
  userIds: string[],
  options: { uploadRoot: string; assetRoot?: string },
) {
  let assetRoot = options.assetRoot;
  if (!assetRoot) {
    for (const candidate of [
      new URL("../../../web/public/", import.meta.url),
      new URL("../../../web/apps/web/public/", import.meta.url),
    ]) {
      try {
        assetRoot = await realpath(fileURLToPath(candidate));
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  }
  if (!assetRoot || assets.length < userIds.length) throw new Error("Portrait assets are missing.");
  const root = await realpath(assetRoot);
  const destination = path.resolve(options.uploadRoot, "avatars");
  // A failed transaction releases its DB lock before file cleanup. Another
  // attempt must never reuse files that this attempt may still remove.
  const attempt = randomBytes(16);
  const created: string[] = [];
  const portraits: {
    key: string;
    ownerId: string;
    mime: string;
    size: number;
    provider: string;
  }[] = [];
  try {
    await mkdir(destination, { recursive: true });
    for (const [index, userId] of userIds.entries()) {
      const asset = assets[index];
      if (!/^\/media\/demo-v3\/[a-zA-Z0-9_-]+\.jpg$/.test(asset))
        throw new Error("Invalid portrait asset.");
      const file = await realpath(path.join(root, asset.slice(1)));
      const relative = path.relative(root, file);
      if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
        throw new Error("Invalid asset path.");
      const info = await stat(file);
      if (!info.isFile() || info.size > 500_000) throw new Error("Invalid portrait size.");
      const bytes = await readFile(file);
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
        throw new Error("Portrait must be JPEG.");
      const key = `avatars/${createHash("sha256").update(attempt).update(userId).update(bytes).digest("hex")}.jpg`;
      const target = path.join(destination, path.basename(key));
      try {
        const file = await open(target, "wx");
        created.push(target);
        try {
          await file.writeFile(bytes);
        } finally {
          await file.close();
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        if (!(await readFile(target)).equals(bytes)) throw new Error("Portrait file collision.");
      }
      portraits.push({
        key,
        ownerId: userId,
        mime: "image/jpeg",
        size: bytes.length,
        provider: "local",
      });
    }
  } catch (error) {
    await Promise.all(created.map((file) => unlink(file)));
    throw error;
  }
  return { portraits, cleanup: () => Promise.all(created.map((file) => unlink(file))) };
}
