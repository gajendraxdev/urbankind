import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const { activate, staleProcesses } = require("../../deploy/activate.cjs");
const names = ["urbankind-api", "urbankind-web", "urbankind-worker"];

test("activation replaces old release paths without touching other PM2 applications", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "uk-activation-"));
  try {
    const config = path.join(root, "ecosystem.cjs");
    const expected = names.map((name) => ({
      name,
      script: path.join(root, "current", name + ".js"),
      cwd: path.join(root, "current"),
    }));
    await writeFile(config, `module.exports=${JSON.stringify({ apps: expected })};`);
    const unrelated = {
      pm_id: 99,
      name: "another-application",
      pm2_env: { pm_exec_path: "unrelated.js", pm_cwd: root, status: "online" },
    };
    let running = [
      unrelated,
      ...expected.map((app, index) => ({
        pm_id: index,
        name: app.name,
        pm2_env: {
          pm_exec_path: path.join(root, "old", app.name + ".js"),
          pm_cwd: path.join(root, "old"),
          status: "online",
        },
      })),
    ];
    const deleted = [];
    const run = (args) => {
      if (args[0] === "jlist") return JSON.stringify(running);
      if (args[0] === "delete") {
        deleted.push(Number(args[1]));
        running = running.filter((app) => app.pm_id !== Number(args[1]));
        return "";
      }
      assert.deepEqual(args, ["startOrReload", config, "--update-env"]);
      running = [
        unrelated,
        ...expected.map((app, index) => ({
          pm_id: index,
          name: app.name,
          pm2_env: { pm_exec_path: app.script, pm_cwd: app.cwd, status: "online" },
        })),
      ];
      return "";
    };
    activate(config, run);
    assert.deepEqual(deleted, [0, 1, 2]);
    assert.ok(running.includes(unrelated));
    assert.deepEqual(staleProcesses(running, expected), []);
    activate(config, run);
    assert.deepEqual(
      deleted,
      [0, 1, 2],
      "A matching stable configuration should reload without deletion.",
    );
  } finally {
    assert.ok(root.startsWith(path.join(os.tmpdir(), "uk-activation-")));
    await rm(root, { recursive: true, force: true });
  }
});

test("activation refuses unexpected service sets and detects stale working directories", () => {
  const expected = names.map((name) => ({
    name,
    script: path.resolve(name + ".js"),
    cwd: path.resolve("current"),
  }));
  assert.throws(() => staleProcesses([], expected.slice(1)));
  assert.throws(() => staleProcesses([], [...expected.slice(1), expected[1]]));
  const stale = {
    pm_id: 0,
    name: expected[0].name,
    pm2_env: { pm_exec_path: expected[0].script, pm_cwd: path.resolve("old") },
  };
  assert.deepEqual(staleProcesses([stale], expected), [stale]);
});
