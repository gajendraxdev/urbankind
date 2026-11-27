import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  readlink,
  realpath,
  rename,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const { runtime, validateManifest, validateLayout } = require("../deploy/release.cjs");
if (process.platform !== "linux")
  throw new Error("Build deployment artifacts on a Linux CI runner, never on the VM or Windows.");
const commit = process.env.GITHUB_SHA || process.env.RELEASE_COMMIT;
if (!/^[a-f0-9]{40}$/.test(commit || ""))
  throw new Error("Provide the tested RELEASE_COMMIT/GITHUB_SHA.");
const output = path.join(root, ".release/artifact");
await mkdir(output, { recursive: true });
const stage = await mkdtemp(path.join(root, ".release/stage-"));

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: "inherit" });
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`Packaging failed (${code}).`)),
    );
  });
}
async function copy(source, destination) {
  await cp(source, destination, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (file) => !/^\.env(?:\.|$)/.test(path.basename(file)),
  });
  // Next.js traces can contain absolute links into the standalone tree. Rebase
  // those links onto the copied tree so the archive survives leaving CI.
  async function rebase(directory) {
    for (const name of await readdir(directory)) {
      const file = path.join(directory, name);
      const info = await lstat(file);
      if (info.isSymbolicLink()) {
        const target = await readlink(file);
        if (!path.isAbsolute(target)) continue;
        const relative = path.relative(source, target);
        if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative))
          throw new Error(
            `Copied dependency points outside its source tree: ${path.relative(destination, file)}`,
          );
        const relocated = path.relative(path.dirname(file), path.join(destination, relative));
        await unlink(file);
        await symlink(relocated, file);
      } else if (info.isDirectory()) await rebase(file);
    }
  }
  await rebase(destination);
}

async function checkTree(directory) {
  for (const name of await readdir(directory)) {
    const file = path.join(directory, name);
    const info = await lstat(file);
    if (/^\.env(?:\.|$)/.test(name) || [".git", ".checks", ".test-uploads"].includes(name))
      throw new Error(`Forbidden release entry: ${name}`);
    if (info.isSymbolicLink()) {
      const target = await readlink(file);
      const resolved = await realpath(file);
      if (path.isAbsolute(target) || !resolved.startsWith(stage + path.sep))
        throw new Error(
          `Release dependency symlink escapes the artifact: ${path.relative(stage, file)} -> ${target}`,
        );
    } else if (info.isDirectory()) await checkTree(file);
  }
}

try {
  // pnpm creates a self-contained production dependency tree. No install runs
  // on the VM. Workspace exports are rewritten only in the staged copy.
  await run("pnpm", [
    "--filter",
    "@urbankind/api",
    "deploy",
    "--prod",
    "--legacy",
    path.join(stage, "api"),
  ]);
  // Legacy deploy retains a hoisted self-reference to the source workspace.
  // Point that package identity at the compiled release instead.
  const selfLink = path.join(stage, "api/node_modules/.pnpm/node_modules/@urbankind/api");
  if ((await lstat(selfLink).catch(() => null))?.isSymbolicLink()) {
    if ((await realpath(selfLink)) !== (await realpath(path.join(root, "apps/api"))))
      throw new Error("Unexpected API workspace self-reference.");
    await unlink(selfLink);
    await symlink(path.relative(path.dirname(selfLink), path.join(stage, "api")), selfLink);
  }
  const apiMetadataFile = path.join(stage, "api/package.json");
  const apiMetadata = JSON.parse(await readFile(apiMetadataFile, "utf8"));
  apiMetadata.scripts = {
    start: "node dist/index.js",
    worker: "node dist/worker.js",
    migrate: "node dist/migrate.js",
  };
  delete apiMetadata.devDependencies;
  await writeFile(apiMetadataFile + ".release", JSON.stringify(apiMetadata, null, 2) + "\n");
  await rename(apiMetadataFile + ".release", apiMetadataFile);
  for (const name of ["db", "shared"]) {
    const directory = await realpath(path.join(stage, `api/node_modules/@urbankind/${name}`));
    const file = path.join(directory, "package.json");
    const metadata = JSON.parse(await readFile(file, "utf8"));
    metadata.exports = { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } };
    metadata.types = "./dist/index.d.ts";
    // Atomic replace also avoids modifying a source/store file if hardlinked.
    await writeFile(file + ".release", JSON.stringify(metadata, null, 2) + "\n");
    await rename(file + ".release", file);
  }
  const migrations = path.join(stage, "api/migrations");
  await mkdir(path.join(migrations, "meta"), { recursive: true });
  const migrationSource = path.join(root, "packages/db/drizzle");
  for (const file of (await readdir(migrationSource)).filter((file) => file.endsWith(".sql")))
    await cp(path.join(migrationSource, file), path.join(migrations, file));
  await cp(
    path.join(migrationSource, "meta/_journal.json"),
    path.join(migrations, "meta/_journal.json"),
  );

  const nextBuild = path.join(root, "apps/web/.next-build");
  await copy(path.join(nextBuild, "standalone"), path.join(stage, "web"));
  await copy(path.join(nextBuild, "static"), path.join(stage, "web/apps/web/.next-build/static"));
  await copy(path.join(root, "apps/web/public"), path.join(stage, "web/apps/web/public"));
  await copy(path.join(root, "deploy"), path.join(stage, "deploy"));
  const manifest = { format: 1, commit, ...runtime(), builtAt: new Date().toISOString() };
  await mkdir(path.join(stage, "web/apps/web/public/_urbankind"), { recursive: true });
  await writeFile(
    path.join(stage, "web/apps/web/public/_urbankind/release.json"),
    JSON.stringify({ commit }) + "\n",
  );
  validateManifest(manifest, runtime(), commit);
  validateLayout(stage);
  await writeFile(path.join(stage, "release.json"), JSON.stringify(manifest, null, 2) + "\n");
  await checkTree(stage);
  // Development tooling must not be a first-class runtime dependency.
  for (const name of ["typescript", "drizzle-kit", "prettier", "turbo"])
    if (await lstat(path.join(stage, "api/node_modules", name)).catch(() => null))
      throw new Error(`Development dependency in API runtime: ${name}`);
  const archive = path.join(output, "release.tar.gz");
  await run("tar", ["-czf", archive, "-C", stage, "."]);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(archive)) hash.update(chunk);
  await writeFile(
    path.join(output, "release.tar.gz.sha256"),
    `${hash.digest("hex")}  release.tar.gz\n`,
  );
  await cp(path.join(stage, "release.json"), path.join(output, "release.json"));
  console.log(
    `Packaged tested commit ${commit} for ${manifest.platform}/${manifest.arch}, Node ${manifest.nodeMajor}.`,
  );
} finally {
  if (!stage.startsWith(path.join(root, ".release") + path.sep))
    throw new Error("Unexpected staging path.");
  await rm(stage, { recursive: true, force: true });
}
