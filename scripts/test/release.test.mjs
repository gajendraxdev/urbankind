import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, readdir } from "node:fs/promises";
const require = createRequire(import.meta.url);
const {
  validateManifest,
  validateEnvironment,
  compareVersions,
} = require("../../deploy/release.cjs");
const commit = "a".repeat(40);
const machine = { platform: "linux", arch: "x64", nodeMajor: 26, glibc: "2.39" };
const manifest = { format: 1, commit, ...machine, glibc: "2.35" };

test("every shipped SQL migration is registered once in the ordered production journal", async () => {
  const folder = new URL("../../packages/db/drizzle/", import.meta.url);
  const journal = JSON.parse(await readFile(new URL("meta/_journal.json", folder), "utf8"));
  const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
  assert.deepEqual(
    journal.entries.map((entry) => entry.tag + ".sql"),
    files,
  );
  for (const [index, entry] of journal.entries.entries()) {
    assert.equal(entry.idx, index);
    if (index)
      assert.ok(
        entry.when > journal.entries[index - 1].when,
        "Migration timestamps must advance the production ledger",
      );
  }
});

test("release runtime compatibility rejects unsafe native/runtime mismatches", () => {
  assert.doesNotThrow(() => validateManifest(manifest, machine, commit));
  for (const changed of [
    { arch: "arm64" },
    { platform: "win32" },
    { nodeMajor: 24 },
    { glibc: "2.40" },
    { glibc: null },
    { format: 2 },
    { commit: "b".repeat(40) },
  ])
    assert.throws(() => validateManifest({ ...manifest, ...changed }, machine, commit));
  assert.equal(compareVersions("2.9", "2.35"), -1);
  assert.equal(compareVersions("2.35.1", "2.35"), 1);
});

test("production environment validation reports all missing fields without values", () => {
  const sensitive = "secret-value-that-must-not-be-printed";
  assert.throws(
    () =>
      validateEnvironment({
        DATABASE_URL: sensitive,
        WEB_ORIGIN: sensitive,
        DEV_AUTH: "true",
        UPLOAD_ROOT: "relative/path",
      }),
    (error) => {
      for (const field of ["DATABASE_URL", "WEB_ORIGIN", "DEV_AUTH", "NODE_ENV", "UPLOAD_ROOT"])
        assert.ok(error.message.includes(field));
      return !error.message.includes(sensitive);
    },
  );
  assert.doesNotThrow(() =>
    validateEnvironment({
      DATABASE_URL: "postgres://fixture:fixture@localhost/uk_artifact_ci",
      WEB_ORIGIN: "https://artifact.example.test",
      DEV_AUTH: "false",
      NODE_ENV: "production",
    }),
  );
});

test("VM activation has no dependency install, compiler or test commands", async () => {
  const script = await readFile(new URL("../deploy.sh", import.meta.url), "utf8");
  assert.doesNotMatch(script, /^\s*(?:pnpm|npm|npx|yarn|corepack|tsc)\s/m);
  assert.doesNotMatch(script, /next\s+build|check:quick|git\s+(?:clone|pull)/);
  assert.match(script, /dist\/migrate\.js/);
  assert.match(script, /timeout/);
  assert.match(script, /flock/);
});

test("deployment stays manual and consumes a successful CI artifact", async () => {
  const workflow = await readFile(
    new URL("../../.github/workflows/deploy.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /^\s+(push|pull_request|workflow_run):/m);
  assert.match(workflow, /download-artifact@/);
  assert.match(workflow, /conclusion.*success/);
  assert.match(workflow, /head_repository/);
  assert.doesNotMatch(workflow, /git archive/);
});
