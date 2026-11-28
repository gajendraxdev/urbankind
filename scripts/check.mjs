import { spawn, spawnSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { chmod, mkdir, open, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const reportDir = path.join(root, ".checks");
const quick = process.argv.includes("--quick");
const children = new Set();
const gates = [];
const mockRequests = new Map();
const startedAt = new Date().toISOString();
const environment = {
  ...process.env,
  CI: "true",
  NEXT_TELEMETRY_DISABLED: "1",
  STORAGE_PROVIDER: "local",
  DEV_AUTH: "true",
};
for (const key of [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_MAPS_BROWSER_KEY",
  "GOOGLE_GEOCODING_API_KEY",
  "OPENAI_API_KEY",
  "OPENAI_API_BASE_URL",
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
  "EMAIL_FROM",
  "RESEND_API_KEY",
  "R2_ACCOUNT_ID",
  "R2_ENDPOINT",
  "R2_BUCKET",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "S3_ENDPOINT",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "POSTMAN_API_KEY",
])
  environment[key] = "";
if (process.env.CHECK_DATABASE_URL) environment.DATABASE_URL = process.env.CHECK_DATABASE_URL;

function launch(command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: root,
    env: environment,
    stdio: "inherit",
    windowsHide: true,
    detached: process.platform !== "win32",
    ...options,
  });
  children.add(child);
  child.once("close", () => children.delete(child));
  return child;
}

function stop(child) {
  if (!child?.pid || !children.has(child)) return;
  if (process.platform === "win32") {
    // Only the process tree started by this runner; never match global names.
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      windowsHide: true,
      stdio: "ignore",
    });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      /* Already exited. */
    }
  }
}

async function gate(name, action) {
  console.log(`\n[check] ${name}`);
  const begin = Date.now();
  const result = { name, status: "passed", milliseconds: 0 };
  gates.push(result);
  try {
    await action();
  } catch (error) {
    result.status = "failed";
    throw error;
  } finally {
    result.milliseconds = Date.now() - begin;
  }
}

function runNode(args, cwd = root, extraEnvironment = {}) {
  return new Promise((resolve, reject) => {
    const child = launch(process.execPath, args, {
      cwd,
      env: { ...environment, ...extraEnvironment },
    });
    child.once("error", () =>
      reject(new Error("Could not start a check. Install workspace dependencies first.")),
    );
    child.once("close", (code, signal) =>
      code === 0
        ? resolve()
        : reject(new Error(`Check failed (${signal ?? code}). See the output above.`)),
    );
  });
}

async function startSimulation() {
  const log = createWriteStream(path.join(reportDir, "provider-simulation.ndjson"));
  const child = launch(
    "postman",
    [
      "simulation",
      "run",
      "postman/simulations/vision.sim.yaml",
      "--port",
      "auto",
      "--no-history",
      "--output",
      "ndjson",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  child.stdout.pipe(log);
  child.stderr.pipe(process.stderr);
  const lines = createInterface({ input: child.stdout });
  let ready = false;
  let port;
  child.once("error", () => log.end());
  lines.on("line", (line) => {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      return;
    }
    if (event.event === "listening" && Number.isInteger(event.port)) {
      ready = true;
      port = event.port;
    }
    if (event.event === "request") {
      const mock = event.mock ?? event.routeKey ?? event.member ?? "request";
      mockRequests.set(mock, (mockRequests.get(mock) ?? 0) + 1);
    }
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => finish(new Error("Provider simulation did not start within 60 seconds.")),
      60_000,
    );
    const poll = setInterval(() => {
      if (ready) finish();
    }, 100);
    const onError = () =>
      finish(
        new Error(
          "Postman CLI is required for full checks. Install it, or use check:quick for formatting/types only.",
        ),
      );
    const onExit = () =>
      finish(new Error("Provider simulation exited before becoming ready. Check the CLI output."));
    function finish(error) {
      clearTimeout(timeout);
      clearInterval(poll);
      child.removeListener("error", onError);
      child.removeListener("close", onExit);
      if (error) reject(error);
      else resolve();
    }
    child.once("error", onError);
    child.once("close", onExit);
  });
  return { child, url: `http://127.0.0.1:${port}` };
}

let lock;
let ownsLock = false;
let passed = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const child of children) stop(child);
    process.exitCode = 130;
  });

try {
  if (process.argv.slice(2).some((arg) => arg !== "--quick"))
    throw new Error("Usage: node scripts/check.mjs [--quick]");
  if (Number(process.versions.node.split(".")[0]) < 24)
    throw new Error("Node 24 or newer is required.");
  await mkdir(reportDir, { recursive: true });
  try {
    lock = await open(path.join(reportDir, "running.lock"), "wx");
  } catch (error) {
    if (error.code === "EEXIST")
      throw new Error(
        "Another check is running, or an interrupted check left .checks/running.lock. Remove that file only after confirming no check is running.",
      );
    throw error;
  }
  ownsLock = true;
  await lock.writeFile(String(process.pid));
  if (process.platform !== "win32") await chmod(path.join(root, ".githooks/pre-push"), 0o755);
  await gate("Formatting", () =>
    runNode([
      path.join(root, "node_modules/prettier/bin/prettier.cjs"),
      "--check",
      "apps/**/*.{ts,tsx,css}",
      "packages/*/src/**/*.ts",
      "docs/**/*.md",
      "scripts/**/*.mjs",
      "deploy/**/*.cjs",
      ".github/workflows/*.yml",
      "README.md",
      "package.json",
    ]),
  );
  await gate("Prepared image variants", () =>
    runNode([path.join(root, "scripts/verify-image-variants.mjs")]),
  );
  for (const project of ["packages/shared", "packages/db", "apps/api", "apps/web"]) {
    await gate(`Types: ${project}`, () =>
      runNode([
        path.join(root, "node_modules/typescript/bin/tsc"),
        "--noEmit",
        "--project",
        project,
      ]),
    );
  }
  if (!quick) {
    const web = path.join(root, "apps/web");
    const webTests = (await readdir(path.join(web, "test")))
      .filter((name) => name.endsWith(".test.ts"))
      .sort()
      .map((name) => `test/${name}`);
    await gate("Web map, publication and public-session regressions", () =>
      runNode(["--test", ...webTests], web),
    );
    let simulation;
    await gate("Start local OpenAI/R2 simulation", async () => {
      simulation = await startSimulation();
    });
    try {
      const api = path.join(root, "apps/api");
      const files = (await readdir(path.join(api, "test")))
        .filter((name) => name.endsWith(".test.ts"))
        .sort()
        .map((name) => `test/${name}`);
      await gate("Database, SMTP, storage and provider tests", () =>
        runNode(["--test", ...files], api, { NODE_ENV: "test", SIMULATION_URL: simulation.url }),
      );
      if (simulation.child.exitCode !== null)
        throw new Error("Provider simulation exited during the tests.");
      if (!mockRequests.size)
        throw new Error(
          "No provider simulation request events were recorded; full checks are incomplete.",
        );
      console.log(
        `[check] Recorded ${[...mockRequests.values()].reduce((a, b) => a + b, 0)} local provider requests.`,
      );
    } finally {
      stop(simulation.child);
    }
    await gate("Production build", () =>
      runNode(
        [path.join(root, "apps/web/node_modules/next/dist/bin/next"), "build"],
        path.join(root, "apps/web"),
        { NODE_ENV: "production", NEXT_BUILD_DIR: ".next-build" },
      ),
    );
  }
  passed = true;
  console.log(
    quick
      ? "\nQuick checks passed. Database, provider and production-build gates were not run."
      : "\nAll local checks passed. No hosted CI runner was used.",
  );
} catch (error) {
  console.error(`\n[check] ${error.message}`);
  process.exitCode = process.exitCode || 1;
} finally {
  for (const child of children) stop(child);
  if (ownsLock) {
    await writeFile(
      path.join(reportDir, "latest.json"),
      JSON.stringify(
        {
          startedAt,
          finishedAt: new Date().toISOString(),
          mode: quick ? "quick" : "full",
          passed,
          gates,
          providerRequests: Object.fromEntries(mockRequests),
        },
        null,
        2,
      ) + "\n",
    );
    await lock.close();
    await unlink(path.join(reportDir, "running.lock"));
  }
}
