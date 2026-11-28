import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { showcasePortraits } from "../src/services/showcase-media.ts";

test("failed portrait preparation cannot delete a concurrent retry's files", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "uk-showcase-media-"));
  try {
    const folder = path.join(directory, "media/demo-v3");
    await mkdir(folder, { recursive: true });
    const bytes = await sharp({
      create: { width: 40, height: 40, channels: 3, background: "#318c79" },
    })
      .jpeg()
      .toBuffer();
    await writeFile(path.join(folder, "avatar-001.jpg"), bytes);
    const options = { assetRoot: directory, uploadRoot: path.join(directory, "uploads") };
    const first = await showcasePortraits(
      ["/media/demo-v3/avatar-001.jpg"],
      ["fixture@example.test"],
      options,
    );
    const retry = await showcasePortraits(
      ["/media/demo-v3/avatar-001.jpg"],
      ["fixture@example.test"],
      options,
    );
    assert.notEqual(first.portraits[0].key, retry.portraits[0].key);
    await first.cleanup();
    assert.deepEqual(await readFile(path.join(options.uploadRoot, retry.portraits[0].key)), bytes);
    await retry.cleanup();
    await assert.rejects(
      () =>
        showcasePortraits(["/media/demo-v3/../../outside.jpg"], ["fixture@example.test"], options),
      /Invalid portrait/,
    );
  } finally {
    assert.ok(path.basename(directory).startsWith("uk-showcase-media-"));
    const parent = await realpath(path.dirname(directory));
    const temporary = await realpath(os.tmpdir());
    assert.equal(
      process.platform === "win32" ? parent.toLowerCase() : parent,
      process.platform === "win32" ? temporary.toLowerCase() : temporary,
    );
    await rm(directory, { recursive: true, force: true });
  }
});
