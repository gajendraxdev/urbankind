const fs = require("node:fs/promises");
const path = require("node:path");
const releaseId = /^[a-f0-9]{40}-\d+-\d+$/;

async function pruneReleases(base, active, previous = "", now = Date.now()) {
  if (!releaseId.test(active) || (previous && !releaseId.test(previous)))
    throw new Error("Invalid retained release ID.");
  if (!path.isAbsolute(base) || (await fs.realpath(base)) !== base)
    throw new Error("Use a canonical deployment base.");
  const root = path.join(base, "releases");
  if (
    (await fs.realpath(root)) !== root ||
    (await fs.realpath(path.join(base, "current"))) !== path.join(root, active)
  )
    throw new Error("Release paths do not match the active deployment.");
  const entries = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!releaseId.test(entry.name) || !entry.isDirectory() || entry.isSymbolicLink()) continue;
    const location = path.join(root, entry.name);
    entries.push({ name: entry.name, modified: (await fs.stat(location)).mtimeMs });
  }
  entries.sort((a, b) => b.modified - a.modified || b.name.localeCompare(a.name));
  const keep = new Set([active, ...(previous ? [previous] : [])]);
  for (const entry of entries) if (keep.size < 3) keep.add(entry.name);
  let removed = 0;
  for (const entry of entries) {
    if (keep.has(entry.name)) continue;
    const target = path.join(root, entry.name);
    // Validate each resolved target immediately before recursive removal.
    if ((await fs.realpath(target)) !== target || path.dirname(target) !== root)
      throw new Error("Refusing to remove a release outside its deployment directory.");
    await fs.rm(target, { recursive: true });
    removed++;
  }
  const incoming = path.join(base, "incoming");
  if ((await fs.realpath(incoming)) !== incoming) throw new Error("Invalid incoming directory.");
  for (const entry of await fs.readdir(incoming, { withFileTypes: true })) {
    if (!/\.(?:tar\.gz|files)$/.test(entry.name)) continue;
    const name = entry.name.replace(/\.(?:tar\.gz|files)$/, "");
    if (!releaseId.test(name) || name === active || !entry.isFile()) continue;
    const target = path.join(incoming, entry.name);
    if (now - (await fs.stat(target)).mtimeMs > 7 * 86400000) await fs.unlink(target);
  }
  return removed;
}

module.exports = { pruneReleases };
if (require.main === module) {
  const [base, active, previous] = process.argv.slice(2);
  pruneReleases(base, active, previous)
    .then((count) => console.log(`Removed ${count} obsolete release directories.`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
