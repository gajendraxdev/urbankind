import { readFileSync } from "node:fs";

export const runtimeCommit: string | null = (() => {
  try {
    // Packaged API lives at release/api/dist/services; local source has no manifest.
    const manifest = JSON.parse(
      readFileSync(new URL("../../../release.json", import.meta.url), "utf8"),
    );
    return /^[0-9a-f]{40}$/.test(manifest.commit) ? manifest.commit : null;
  } catch {
    return null;
  }
})();
