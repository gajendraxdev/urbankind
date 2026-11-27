import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  rm,
  symlink,
  readdir,
  writeFile,
  utimes,
  realpath,
} from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
const { pruneReleases } = createRequire(import.meta.url)("../../deploy/prune-releases.cjs");

test("retention preserves the active and rollback releases and ignores unrelated paths", async () => {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), "uk-retention-")));
  try {
    const root = path.join(base, "releases");
    const incoming = path.join(base, "incoming");
    await mkdir(root);
    await mkdir(incoming);
    const ids = Array.from({ length: 6 }, (_, i) => `${"a".repeat(40)}-${i + 1}-1`);
    for (const id of ids) await mkdir(path.join(root, id));
    await mkdir(path.join(root, "unrelated"));
    await symlink(
      path.join(root, ids[0]),
      path.join(base, "current"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const oldArchive = path.join(incoming, `${ids[5]}.tar.gz`);
    await writeFile(oldArchive, "old fixture");
    await utimes(oldArchive, new Date(0), new Date(0));
    assert.equal(await pruneReleases(base, ids[0], ids[1]), 3);
    const remaining = await readdir(root);
    assert.ok(remaining.includes(ids[0]) && remaining.includes(ids[1]));
    assert.ok(remaining.includes("unrelated"));
    assert.equal(remaining.length, 4);
    assert.deepEqual(await readdir(incoming), []);
    await assert.rejects(() => pruneReleases(base, ids[2], ids[1]));
  } finally {
    assert.ok(path.basename(base).startsWith("uk-retention-"));
    assert.equal(path.dirname(base), await realpath(os.tmpdir()));
    await rm(base, { recursive: true, force: true });
  }
});
