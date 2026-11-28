// The deployed runtime runs this explicitly; normal startup and migrations never seed data.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createDb, platformSettings, auditLogs } from "@urbankind/db";
import { eq } from "drizzle-orm";
import { seedDemoData } from "./services/demo-seed.ts";
import { seedDemoExpansion } from "./services/demo-expansion.ts";
import { seedDemoShowcase } from "./services/demo-showcase.ts";
import { showcaseSettingKey } from "./services/showcase-plan.ts";
import path from "node:path";
import { demoSettingKey, interactiveDemoSettingKey } from "./services/demo-data.ts";
import {
  activateDemoSupport,
  activateVerifiedOrganisationSupport,
} from "./services/demo-support.ts";

const args = process.argv.slice(2);
if (!args.includes("--confirm-demo")) throw new Error("Explicit --confirm-demo is required.");
const envFile = args.find((arg) => !arg.startsWith("--"));
if (!envFile) throw new Error("Pass the server environment file path.");
const settings = parseEnv(readFileSync(envFile, "utf8"));
if (!settings.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const expected = args.find((arg) => arg.startsWith("--expect-commit="))?.split("=")[1];
if (expected) {
  const manifest = JSON.parse(readFileSync(new URL("../../release.json", import.meta.url), "utf8"));
  if (!/^[a-f0-9]{40}$/.test(expected) || manifest.commit !== expected)
    throw new Error("Deploy the tested commit before seeding demo data.");
}
const action = args.find((arg) => arg.startsWith("--action="))?.slice(9) ?? "seed";
const batch = args.find((arg) => arg.startsWith("--batch="))?.slice(8) ?? "original";
if (!["original", "expansion", "showcase"].includes(batch)) throw new Error("Unknown demo batch.");
const settingKey =
  batch === "showcase"
    ? showcaseSettingKey
    : batch === "expansion"
      ? interactiveDemoSettingKey
      : demoSettingKey;
const email = args.find((arg) => arg.startsWith("--email="))?.slice(8) ?? "";
const db = createDb(settings.DATABASE_URL);
try {
  if (action === "enable-support") {
    if (batch !== "showcase" || !args.includes("--confirm-mock-verification"))
      throw new Error("Support activation requires the showcase batch and explicit mock approval.");
    console.log(JSON.stringify(await activateDemoSupport(db, email)));
  } else if (action === "enable-verified-support") {
    const slug = args.find((arg) => arg.startsWith("--organisation="))?.slice(15) ?? "";
    console.log(JSON.stringify(await activateVerifiedOrganisationSupport(db, email, slug)));
  } else if (action === "seed")
    console.log(
      JSON.stringify(
        batch === "showcase"
          ? await seedDemoShowcase(db, email, {
              uploadRoot: path.resolve(
                settings.UPLOAD_ROOT ??
                  process.env.UPLOAD_ROOT ??
                  path.join(path.dirname(path.resolve(envFile)), "uploads"),
              ),
            })
          : await (batch === "expansion" ? seedDemoExpansion : seedDemoData)(db, email),
      ),
    );
  else if (["show", "hide"].includes(action)) {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, settingKey))
        .for("update");
      if (!row) throw new Error("Seed the demo dataset first.");
      await tx
        .update(platformSettings)
        .set({
          value: { ...(row.value as object), enabled: action === "show" },
          revision: row.revision + 1,
          updatedBy: "demo-seed",
          updatedAt: new Date(),
        })
        .where(eq(platformSettings.key, settingKey));
      await tx.insert(auditLogs).values({
        actorId: "demo-seed",
        action: `demo.${action}`,
        target: batch === "expansion" ? "demo-v2" : "demo-v1",
      });
    });
    console.log(`Demo discovery ${action === "show" ? "enabled" : "disabled"}.`);
  } else throw new Error("Unknown demo action.");
} catch {
  console.error(
    "Demo operation failed; no credentials are logged. Check the dataset and database configuration.",
  );
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
