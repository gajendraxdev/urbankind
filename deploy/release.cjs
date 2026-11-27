const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

function compareVersions(a, b) {
  const left = String(a).split(".").map(Number);
  const right = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}

function runtime() {
  return {
    platform: process.platform,
    arch: process.arch,
    nodeMajor: Number(process.versions.node.split(".")[0]),
    glibc: process.report.getReport().header.glibcVersionRuntime || null,
  };
}

function validateManifest(manifest, current, expectedCommit) {
  const errors = [];
  if (manifest.format !== 1) errors.push("Unsupported release format.");
  if (!/^[a-f0-9]{40}$/.test(manifest.commit || "")) errors.push("Invalid release commit.");
  if (expectedCommit && manifest.commit !== expectedCommit)
    errors.push("Release does not match the tested commit.");
  if (manifest.platform !== "linux" || manifest.platform !== current.platform)
    errors.push("Release requires Linux.");
  if (!["x64", "arm64"].includes(manifest.arch) || manifest.arch !== current.arch)
    errors.push("Release CPU architecture does not match this server.");
  if (
    !Number.isInteger(manifest.nodeMajor) ||
    manifest.nodeMajor < 24 ||
    manifest.nodeMajor !== current.nodeMajor
  )
    errors.push("Release and server must use the same Node major version (24 or newer).");
  if (
    !/^\d+\.\d+(\.\d+)?$/.test(manifest.glibc || "") ||
    !current.glibc ||
    compareVersions(current.glibc, manifest.glibc) < 0
  )
    errors.push("Server glibc is older than the release build environment, or is unavailable.");
  if (errors.length) throw new Error(errors.join("\n"));
}

function validateEnvironment(settings) {
  const errors = [];
  if (!/^postgres(ql)?:\/\//.test(settings.DATABASE_URL || ""))
    errors.push("Set a PostgreSQL DATABASE_URL.");
  let origin;
  try {
    origin = new URL(settings.WEB_ORIGIN);
  } catch {
    /* Report the field, never the value. */
  }
  if (
    !origin ||
    origin.protocol !== "https:" ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash ||
    origin.username ||
    origin.password
  )
    errors.push("Set WEB_ORIGIN to the HTTPS origin without a path.");
  if (settings.DEV_AUTH !== "false") errors.push("Set DEV_AUTH=false.");
  if (settings.NODE_ENV !== "production") errors.push("Set NODE_ENV=production.");
  if (settings.UPLOAD_ROOT && !path.isAbsolute(settings.UPLOAD_ROOT))
    errors.push("UPLOAD_ROOT must be absolute.");
  if (errors.length) throw new Error(errors.join("\n"));
}

function validateLayout(directory) {
  for (const file of [
    "api/dist/index.js",
    "api/dist/worker.js",
    "api/dist/migrate.js",
    "api/migrations/meta/_journal.json",
    "api/node_modules/@urbankind/db/dist/index.js",
    "api/node_modules/@urbankind/shared/dist/index.js",
    "web/apps/web/server.js",
    "web/apps/web/public/logo.svg",
    "web/apps/web/public/_urbankind/release.json",
    "deploy/activate.cjs",
    "deploy/ecosystem.config.cjs",
    "deploy/prune-releases.cjs",
  ])
    if (!fs.statSync(path.join(directory, file), { throwIfNoEntry: false })?.isFile())
      throw new Error(`Incomplete runtime artifact: ${file}`);
  if (
    !fs
      .statSync(path.join(directory, "web/apps/web/.next-build/static"), { throwIfNoEntry: false })
      ?.isDirectory()
  )
    throw new Error("Standalone static assets are missing.");
  for (const directoryName of [
    "api/src",
    "api/test",
    "web/apps/web/app",
    "web/apps/web/components",
  ])
    if (fs.existsSync(path.join(directory, directoryName)))
      throw new Error("Application source/test directories must not be deployed.");
}

module.exports = {
  compareVersions,
  runtime,
  validateManifest,
  validateEnvironment,
  validateLayout,
};

if (require.main === module) {
  try {
    const [directory, envFile, expectedCommit] = process.argv.slice(2);
    if (!directory || !envFile)
      throw new Error("Expected a runtime release and shared environment path.");
    validateManifest(
      JSON.parse(fs.readFileSync(path.join(directory, "release.json"), "utf8")),
      runtime(),
      expectedCommit,
    );
    validateLayout(directory);
    validateEnvironment(parseEnv(fs.readFileSync(envFile, "utf8")));
    console.log("Release layout, runtime compatibility and production environment verified.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
