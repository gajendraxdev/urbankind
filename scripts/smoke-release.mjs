// Exercise the sealed artifact outside the checkout so missing dependencies
// cannot accidentally resolve from the development workspace.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { request as httpRequest } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const artifact = path.resolve(process.argv[2] || path.join(root, ".release/artifact"));
const database = new URL(process.env.ARTIFACT_TEST_DATABASE_URL || "");
assert.match(database.hostname, /^(localhost|127\.0\.0\.1|\[::1\])$/);
assert.match(
  database.pathname,
  /^\/uk_artifact_[a-z0-9_]+$/,
  "Artifact smoke tests require an explicitly named local uk_artifact_* test database.",
);
const directory = await mkdtemp(path.join(os.tmpdir(), "uk-artifact-"));
const children = [];
const environment = {
  ...process.env,
  NODE_PATH: "",
  NODE_ENV: "production",
  DEV_AUTH: "false",
  DATABASE_URL: database.toString(),
  WEB_ORIGIN: "https://artifact.example.test",
  API_URL: "http://127.0.0.1:4000",
  API_HOST: "127.0.0.1",
  HOSTNAME: "127.0.0.1",
  UPLOAD_ROOT: path.join(directory, "uploads"),
  STORAGE_PROVIDER: "local",
  NEXT_TELEMETRY_DISABLED: "1",
  OPENAI_API_KEY: "",
  SMTP_HOST: "",
  EMAIL_FROM: "",
  RESEND_API_KEY: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  GOOGLE_MAPS_BROWSER_KEY: "",
  GOOGLE_GEOCODING_API_KEY: "",
  R2_ACCESS_KEY_ID: "",
  R2_SECRET_ACCESS_KEY: "",
};

function start(command, args, cwd, extra = {}) {
  const child = spawn(command, args, { cwd, env: { ...environment, ...extra }, stdio: "inherit" });
  children.push(child);
  return child;
}
function complete(child) {
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`Artifact process exited ${code}.`)),
    );
  });
}
async function healthy(url, child) {
  const until = Date.now() + 45_000;
  while (Date.now() < until) {
    if (child.exitCode !== null)
      throw new Error(`Artifact server exited before ${url} became healthy.`);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return response;
    } catch {
      /* Wait for startup. */
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Artifact did not become healthy: ${url}`);
}
try {
  const expectedHash = (await readFile(path.join(artifact, "release.tar.gz.sha256"), "utf8")).split(
    /\s/,
  )[0];
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path.join(artifact, "release.tar.gz")))
    hash.update(chunk);
  assert.equal(hash.digest("hex"), expectedHash);
  await complete(
    start("tar", ["-xzf", path.join(artifact, "release.tar.gz"), "-C", directory], root),
  );
  const api = path.join(directory, "api");
  const web = path.join(directory, "web/apps/web");
  const manifest = JSON.parse(await readFile(path.join(directory, "release.json"), "utf8"));
  assert.equal(manifest.nodeMajor, Number(process.versions.node.split(".")[0]));
  await complete(start(process.execPath, ["dist/migrate.js"], api));
  await complete(start(process.execPath, ["dist/migrate.js"], api)); // Ledger idempotency.
  const apiProcess = start(process.execPath, ["dist/index.js"], api, { PORT: "4000" });
  await healthy("http://127.0.0.1:4000/cities", apiProcess);
  await healthy("http://127.0.0.1:4000/ready", apiProcess);
  const worker = start(process.execPath, ["dist/worker.js"], api);
  const webProcess = start(process.execPath, ["server.js"], web, { PORT: "3000" });
  const page = await healthy("http://127.0.0.1:3000/", webProcess);
  const html = await page.text();
  assert.match(html, /UrbanKind/);
  assert.equal(
    (await (await fetch("http://127.0.0.1:4000/health")).json()).data.commit,
    manifest.commit,
  );
  assert.equal(
    (await (await fetch("http://127.0.0.1:3000/_urbankind/release.json")).json()).commit,
    manifest.commit,
  );
  assert.equal((await fetch("http://127.0.0.1:3000/privacy")).status, 200);
  assert.equal((await fetch("http://127.0.0.1:3000/terms")).status, 200);
  assert.equal(
    (await (await fetch("http://127.0.0.1:3000/google927257f3e90e0261.html")).text()).trim(),
    "google-site-verification: google927257f3e90e0261.html",
  );
  assert.equal((await fetch("http://127.0.0.1:3000/backend/health")).status, 200);
  assert.equal((await fetch("http://127.0.0.1:3000/backend/cities")).status, 200);
  // Reproduce Nginx's public Host/HTTPS headers against the internal port.
  for (const requestedPath of ["/organisations/new", "/settings", "/admin", "/workspace"]) {
    // Fetch normalises Host; use HTTP directly to reproduce the reverse proxy.
    const response = await new Promise((resolve, reject) => {
      const request = httpRequest(
        `http://127.0.0.1:3000${requestedPath}`,
        { headers: { host: "artifact.example.test", "x-forwarded-proto": "https" } },
        (response) => {
          response.resume();
          resolve(response);
        },
      );
      request.setTimeout(10_000, () => request.destroy(new Error("Proxy redirect timed out.")));
      request.once("error", reject);
      request.end();
    });
    assert.equal(response.statusCode, 307);
    const redirect = new URL(response.headers.location);
    assert.equal(redirect.origin, "https://artifact.example.test");
    assert.equal(redirect.pathname, "/login");
    assert.equal(redirect.searchParams.get("next"), requestedPath);
  }
  assert.equal((await fetch("http://127.0.0.1:3000/logo.svg")).status, 200);
  const script = html.match(/src="([^"\s]*\/_next\/static\/[^"\s]+\.js[^"\s]*)"/);
  assert.ok(script, "Standalone HTML must reference a built client asset.");
  assert.equal(
    (await fetch(new URL(script[1].replaceAll("&amp;", "&"), "http://127.0.0.1:3000"))).status,
    200,
  );
  assert.equal(worker.exitCode, null, "Compiled worker must remain running.");
  // Exercise the explicit production command from the sealed runtime artifact.
  const demoEnv = path.join(directory, "demo.env");
  await writeFile(demoEnv, `DATABASE_URL=${JSON.stringify(database.toString())}\n`, {
    mode: 0o600,
  });
  const demoCommand = path.join(api, "dist/seed-demo.js");
  const demoArgs = [demoCommand, demoEnv, "--confirm-demo", `--expect-commit=${manifest.commit}`];
  await complete(
    start(
      process.execPath,
      [...demoArgs, "--action=seed", "--email=demo-operator@example.test"],
      api,
    ),
  );
  await complete(
    start(
      process.execPath,
      [...demoArgs, "--action=seed", "--email=demo-operator@example.test"],
      api,
    ),
  );
  const demoDirectory = await (
    await fetch("http://127.0.0.1:4000/organisations?scope=everywhere")
  ).json();
  assert.equal(demoDirectory.data.organisations.filter((org) => org.demo).length, 6);
  for (const city of ["pune", "mumbai", "bengaluru", "delhi", "hyderabad", "chennai"]) {
    const local = await (await fetch(`http://127.0.0.1:4000/issues?city=${city}`)).json();
    const examples = local.data.issues.filter((issue) => issue.demo);
    assert.equal(examples.length, 2, `${city} must have its own seeded reports.`);
    assert.ok(examples.every((issue) => issue.city === city));
    const home = await (await fetch(`http://127.0.0.1:4000/home?city=${city}`)).json();
    assert.equal(home.data.featured.city, city);
    assert.equal(home.data.stats.issues, local.data.total);
  }
  await complete(
    start(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
    const {reportImage}=await import('./dist/services/report-image.js');
    const image=await reportImage({key:null,mime:null,provider:null,photo_url:'/media/park.jpg'});
    if(image.mime!=='image/jpeg'||!image.bytes.length)throw new Error('Bundled worker image is unavailable.');
  `,
      ],
      api,
    ),
  );
  await complete(start(process.execPath, [...demoArgs, "--action=hide"], api));
  assert.equal(
    (await (await fetch("http://127.0.0.1:4000/demo/status")).json()).data.enabled,
    false,
  );
  assert.equal(
    (await (await fetch("http://127.0.0.1:4000/issues?city=pune")).json()).data.total,
    2,
  );
  // The larger batch is explicit, idempotent, and runs only from the sealed runtime.
  const showcaseArgs = [
    ...demoArgs,
    "--action=seed",
    "--batch=showcase",
    "--email=demo-operator@example.test",
  ];
  await complete(start(process.execPath, showcaseArgs, api));
  await complete(start(process.execPath, showcaseArgs, api));
  const showcaseHome = (await (await fetch("http://127.0.0.1:4000/home?scope=everywhere")).json())
    .data;
  assert.deepEqual(showcaseHome.stats, {
    issues: 192,
    resolved: 30,
    volunteers: 186,
    organisations: 16,
  });
  const showcases = (
    await (await fetch("http://127.0.0.1:4000/organisations?scope=everywhere&limit=50")).json()
  ).data.organisations;
  assert.equal(showcases.length, 16);
  for (const org of showcases.filter((org) => org.slug.startsWith("uk-demo-v3-"))) {
    assert.match(org.logo, /^\/media\/demo-v3\/logo-\d{3}\.svg$/);
    const logo = await fetch("http://127.0.0.1:3000" + org.logo);
    assert.equal(logo.status, 200, "The organisation logo URL must load from the web runtime.");
    assert.match(logo.headers.get("content-type"), /image\/svg\+xml/);
  }
  await complete(
    start(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
    const {createDb}=await import('@urbankind/db');
    const {sql}=await import('drizzle-orm');
    const db=createDb(process.env.DATABASE_URL);
    try {
      const [person]=await db.execute(sql.raw("SELECT public_id FROM profiles WHERE user_id='demo-operator+user-demo-1001@example.test'"));
      const profile=await fetch('http://127.0.0.1:4000/people/'+person.public_id);
      if(profile.status!==200)throw new Error('Showcase public profile is unavailable.');
      const photo=(await profile.json()).data.profile.avatarUrl;
      if(!photo || (await fetch('http://127.0.0.1:4000'+photo)).status!==200)throw new Error('Owned showcase portrait is unavailable.');
      const [org]=await db.execute(sql.raw("SELECT id,slug FROM organisations WHERE slug='uk-demo-v3-organisation-01'"));
      const hasSupport=async()=>{
        const page=await fetch('http://127.0.0.1:3000/organisations/'+org.slug);
        if(page.status!==200)throw new Error('Organisation page failed to load.');
        return (await page.text()).includes('class="support-button"');
      };
      if(await hasSupport())throw new Error('An unverified organisation must not display a Support button.');
      await db.execute(sql.raw('UPDATE organisations SET verified=true WHERE id='+org.id));
      if(await hasSupport())throw new Error('Disabled direct support must not display a Support button.');
      await db.execute(sql.raw("INSERT INTO organisation_support_settings(org_id,enabled,updated_by) VALUES("+org.id+",true,'artifact-support-check') ON CONFLICT(org_id) DO UPDATE SET enabled=true"));
      if(!await hasSupport())throw new Error('Enabled eligible support must display a Support button.');
      await db.execute(sql.raw('UPDATE organisation_support_settings SET enabled=false WHERE org_id='+org.id));
      if(await hasSupport())throw new Error('Turning direct support off must hide the Support button.');
    } finally {await db.$client.end();}
  `,
      ],
      api,
    ),
  );
  assert.equal((await fetch("http://127.0.0.1:3000/media/demo-v3/sources.json")).status, 200);
  const variants = await (await fetch("http://127.0.0.1:3000/media/image-variants.json")).json();
  const thumbnail = variants.images["/media/park.jpg"].variants.thumb;
  const thumbnailResponse = await fetch("http://127.0.0.1:3000" + thumbnail.src);
  assert.equal(thumbnailResponse.status, 200);
  assert.match(thumbnailResponse.headers.get("content-type"), /image\/webp/);
  assert.match(thumbnailResponse.headers.get("cache-control"), /immutable/);
  assert.equal((await thumbnailResponse.arrayBuffer()).byteLength, thumbnail.bytes);
  const publicIssues = (await (await fetch("http://127.0.0.1:4000/issues?scope=everywhere")).json())
    .data;
  assert.equal(publicIssues.issues.length, 12);
  assert.equal(publicIssues.limit, 12);
  const map = (await (await fetch("http://127.0.0.1:4000/issues/map?scope=everywhere")).json())
    .data;
  assert.equal(map.limit, 200);
  assert.equal(map.total, showcaseHome.stats.issues);
  assert.ok(map.issues.some((issue) => issue.status === "verified_resolved"));
  assert.ok(map.issues.every((issue) => !("summary" in issue) && !("analysis" in issue)));
  await complete(
    start(
      process.execPath,
      [
        path.join(api, "dist/backfill-media-variants.js"),
        demoEnv,
        "--confirm-variants",
        "--limit=2",
        `--expect-commit=${manifest.commit}`,
      ],
      api,
    ),
  );
  assert.equal(worker.exitCode, null, "Demo seeding must not disturb the worker.");
  console.log(
    "Sealed runtime artifact passed: migrations, API, worker, web, proxy and static assets.",
  );
} finally {
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
  await Promise.all(
    children
      .filter((child) => child.exitCode === null)
      .map(
        (child) =>
          new Promise((resolve) => {
            child.once("close", resolve);
            const timer = setTimeout(() => {
              child.kill("SIGKILL");
              resolve();
            }, 5000);
            timer.unref();
          }),
      ),
  );
  if (!directory.startsWith(path.join(os.tmpdir(), "uk-artifact-")))
    throw new Error("Unexpected artifact test directory.");
  await rm(directory, { recursive: true, force: true });
}
