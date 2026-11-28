import { createHash } from "node:crypto";
import { type Database, platformSettings } from "@urbankind/db";
import { starterCities } from "@urbankind/shared";
import { eq, sql } from "drizzle-orm";
import { demoEmail } from "./demo-seed.ts";
import { demoNamespace, demoSettingKey } from "./demo-data.ts";
import { showcaseGroups, showcaseNamespace, showcaseSettingKey } from "./showcase-plan.ts";

export const demoSupportSettingKey = "demo_support_activation_v1";
const approvalNote =
  "Demo workflow approval requested by the platform owner. This fictional organisation has no real-world identity certification; support remains simulated.";

/** Explicit maintenance only. Existing content, memberships, events and money records are untouched. */
export async function activateDemoSupport(db: Database, email: string) {
  demoEmail(email, "org", 1);
  const operator = email.toLowerCase();
  const operatorHash = createHash("sha256").update(operator).digest("hex");
  const expected = new Map<string, string>([
    ...starterCities
      .slice(0, 6)
      .map(
        (city, i) =>
          [`${demoNamespace}${city.slug}-organisation`, demoEmail(operator, "org", i + 1)] as const,
      ),
    ...showcaseGroups.map(
      (_, i) =>
        [
          `${showcaseNamespace}organisation-${String(i + 1).padStart(2, "0")}`,
          demoEmail(operator, "user", 1001 + i),
        ] as const,
    ),
  ]);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout='5s'`);
    await tx.execute(sql`SET LOCAL statement_timeout='20s'`);
    for (const version of [1, 2, 3])
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`urbankind-demo-v${version}`}))`,
      );
    const [previous] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, demoSupportSettingKey));
    if (previous) {
      const value = previous.value as { version?: number; operatorHash?: string; counts?: unknown };
      if (value.version !== 1 || value.operatorHash !== operatorHash)
        throw new Error("Unexpected support activation marker.");
      return { applied: false, counts: value.counts };
    }
    for (const [key, version] of [
      [demoSettingKey, 1],
      [showcaseSettingKey, 3],
    ] as const) {
      const [marker] = await tx
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, key));
      if (!marker || (marker.value as { version?: number }).version !== version)
        throw new Error("The original and showcase batches must already exist.");
    }
    const orgs = await tx.execute<{
      id: number;
      slug: string;
      name: string;
      owner_id: string;
      demo: boolean;
      verified: boolean;
      verification_status: string;
      verification_note: string | null;
      review_revision: number;
    }>(sql`SELECT id,slug,name,owner_id,demo,verified,verification_status,verification_note,review_revision
      FROM organisations WHERE slug IN (${sql.join(
        [...expected.keys()].map((s) => sql`${s}`),
        sql`,`,
      )})
      OR (owner_id=${operator} AND verified=true AND demo=false) ORDER BY id FOR UPDATE`);
    const samples = orgs.filter((org) => expected.has(org.slug));
    if (
      samples.length !== expected.size ||
      samples.some(
        (org) =>
          !org.demo || org.owner_id !== expected.get(org.slug) || !org.name.endsWith("(Demo)"),
      )
    )
      throw new Error("Seed organisation identities do not match the expected batch.");
    const beforeSupport: unknown[] = [];
    for (const org of orgs) {
      const [settings] = await tx.execute(
        sql`SELECT * FROM organisation_support_settings WHERE org_id=${org.id} FOR UPDATE`,
      );
      beforeSupport.push({ orgId: Number(org.id), settings: settings ?? null });
    }
    const counts = { demoOrganisations: samples.length, supportOrganisations: orgs.length };
    // Keep the before-state in the same transaction as the update for an audited recovery.
    await tx.insert(platformSettings).values({
      key: demoSupportSettingKey,
      value: {
        version: 1,
        operatorHash,
        counts,
        beforeVerification: Array.from(samples),
        beforeSupport,
      },
      updatedBy: operator,
    });
    for (const org of samples) {
      await tx.execute(sql`UPDATE organisations SET verified=true,verification_status='verified',
        verification_note=${[org.verification_note, approvalNote].filter(Boolean).join("\n")},
        review_revision=review_revision+1 WHERE id=${org.id}`);
      await tx.execute(sql`INSERT INTO audit_logs(actor_id,action,target,detail)
        VALUES(${operator},'demo.support_identity_approval',${org.slug},${approvalNote})`);
    }
    for (const org of orgs) {
      await tx.execute(sql`INSERT INTO organisation_support_settings(org_id,enabled,message,updated_by)
        VALUES(${org.id},true,'',${operator}) ON CONFLICT(org_id) DO UPDATE
        SET enabled=true,revision=organisation_support_settings.revision+1,
        updated_by=excluded.updated_by,updated_at=now() WHERE NOT organisation_support_settings.enabled`);
      await tx.execute(sql`INSERT INTO audit_logs(actor_id,action,target,detail)
        VALUES(${operator},'organisation.support_settings',${org.slug},'Owner-requested mock support activation; existing content and event statuses preserved.')`);
    }
    return { applied: true, counts };
  });
}

/** A separately confirmed settings update for one already-verified organisation. Never approves identity. */
export async function activateVerifiedOrganisationSupport(
  db: Database,
  email: string,
  slug: string,
) {
  demoEmail(email, "org", 1);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100)
    throw new Error("An explicit organisation slug is required.");
  const operator = email.toLowerCase();
  const key = `verified_support_activation_${slug}`;
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout='5s'`);
    await tx.execute(sql`SET LOCAL statement_timeout='20s'`);
    const [org] = await tx.execute<{ id: number; verified: boolean }>(
      sql`SELECT id,verified FROM organisations WHERE slug=${slug} FOR UPDATE`,
    );
    if (!org?.verified) throw new Error("The named organisation must already be verified.");
    const [previous] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, key));
    if (previous) return { applied: false, organisations: 1 };
    const [settings] = await tx.execute(
      sql`SELECT * FROM organisation_support_settings WHERE org_id=${org.id} FOR UPDATE`,
    );
    await tx.insert(platformSettings).values({
      key,
      value: { version: 1, slug, beforeSupport: settings ?? null },
      updatedBy: operator,
    });
    await tx.execute(sql`INSERT INTO organisation_support_settings(org_id,enabled,message,updated_by)
      VALUES(${org.id},true,'',${operator}) ON CONFLICT(org_id) DO UPDATE SET enabled=true,
      revision=organisation_support_settings.revision+1,updated_by=excluded.updated_by,updated_at=now()
      WHERE NOT organisation_support_settings.enabled`);
    await tx.execute(sql`INSERT INTO audit_logs(actor_id,action,target,detail)
      VALUES(${operator},'organisation.support_settings',${slug},'Explicit operator-authorised mock support activation. Existing identity verification and content preserved.')`);
    return { applied: true, organisations: 1 };
  });
}
