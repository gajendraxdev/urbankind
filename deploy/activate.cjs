const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const names = ["urbankind-api", "urbankind-web", "urbankind-worker"];

function sameTarget(actual, expected) {
  if (!actual || !expected) return false;
  if (path.resolve(actual) === path.resolve(expected)) return true;
  try {
    return fs.realpathSync(actual) === fs.realpathSync(expected);
  } catch {
    return false;
  }
}

function staleProcesses(actual, expected) {
  if (
    expected.length !== names.length ||
    names.some((name) => expected.filter((app) => app.name === name).length !== 1)
  )
    throw new Error("Unexpected UrbanKind process configuration.");
  return actual.filter((app) => {
    const wanted = expected.find((item) => item.name === app.name);
    return (
      wanted &&
      (!sameTarget(app.pm2_env?.pm_exec_path, wanted.script) ||
        !sameTarget(app.pm2_env?.pm_cwd, wanted.cwd))
    );
  });
}

function activate(
  ecosystem,
  run = (args) => {
    try {
      return execFileSync("pm2", args, {
        encoding: "utf8",
        timeout: 45000,
        maxBuffer: 8 * 1024 * 1024,
      });
    } catch {
      throw new Error(`PM2 ${args[0]} failed. Check the service logs.`);
    }
  },
) {
  const expected = require(path.resolve(ecosystem)).apps;
  const actual = JSON.parse(run(["jlist"]));
  for (const app of staleProcesses(actual, expected)) {
    if (!Number.isInteger(app.pm_id) || app.pm_id < 0)
      throw new Error("Invalid PM2 process identifier.");
    console.log(
      `[deploy] Rebinding ${app.name} from ${app.pm2_env?.pm_exec_path} to the active release.`,
    );
    run(["delete", String(app.pm_id)]);
  }
  process.stdout.write(run(["startOrReload", ecosystem, "--update-env"]));
  const started = JSON.parse(run(["jlist"]));
  if (
    staleProcesses(started, expected).length ||
    names.some(
      (name) =>
        started.filter((app) => app.name === name && app.pm2_env?.status === "online").length !== 1,
    )
  )
    throw new Error(
      "PM2 has not activated exactly one current runtime for each UrbanKind service.",
    );
  console.log("[deploy] PM2 execution paths match the active release.");
}

module.exports = { activate, staleProcesses };
if (require.main === module) {
  try {
    activate(process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
