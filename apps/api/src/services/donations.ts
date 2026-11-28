import { sql, type SQL } from "drizzle-orm";
import type { Database } from "@urbankind/db";
import type { DonationOrder, DonationPage, SupportKind } from "@urbankind/shared";
import type { Executor } from "./discussions.ts";
import { query, toIso } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import { resolveSupport } from "./support-targets.ts";
import { mockPaymentResult } from "./mock-payments.ts";
import { notifyUsers } from "./notifications.ts";

type StoredOrder = {
  id: string;
  user_id: string;
  org_id: number;
  kind: SupportKind;
  target_slug: string;
  target_title: string;
  organisation_name: string;
  donor_name: string;
  amount_inr: number;
  status: DonationOrder["status"];
  created_at: unknown;
  expires_at: unknown;
  slug: string;
  expired: boolean;
  request_key: string;
};
const columns = sql`d.*,o.slug,(d.status='pending' AND d.expires_at<=now()) AS expired`;
function present(row: StoredOrder, userId: string): DonationOrder {
  return {
    id: row.id,
    kind: row.kind,
    slug: row.target_slug,
    title: row.target_title,
    organisation: { slug: row.slug, name: row.organisation_name },
    donorName: row.donor_name,
    amount: Number(row.amount_inr),
    currency: "INR",
    mode: "mock",
    status: row.expired ? "expired" : row.status,
    createdAt: toIso(row.created_at)!,
    expiresAt: toIso(row.expires_at)!,
    canManage: row.user_id === userId,
  };
}
async function readStored(db: Executor, id: string, lock = false) {
  const [row] = await query<StoredOrder>(
    db,
    sql`SELECT ${columns} FROM donation_orders d JOIN organisations o ON o.id=d.org_id WHERE d.id=${id} ${lock ? sql`FOR UPDATE OF d` : sql``}`,
  );
  if (!row) throw notFound("Support payment not found.");
  return row;
}
export async function readDonation(db: Executor, id: string, userId: string) {
  const row = await readStored(db, id);
  if (row.user_id !== userId) {
    const [member] = await query(
      db,
      sql`SELECT 1 FROM organisation_members WHERE org_id=${row.org_id} AND user_id=${userId} AND role IN ('owner','admin')`,
    );
    if (!member) throw notFound("Support payment not found.");
  }
  return present(row, userId);
}
export async function createDonation(
  db: Database,
  userId: string,
  input: { kind: SupportKind; slug: string; amount: number; requestKey: string },
) {
  return db.transaction(async (tx) => {
    // This separate advisory lock cannot invert organisation/profile row-lock ordering.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${"donations:" + userId},0))`,
    );
    const [old] = await query<StoredOrder>(
      tx,
      sql`SELECT ${columns} FROM donation_orders d JOIN organisations o ON o.id=d.org_id WHERE d.user_id=${userId} AND d.request_key=${input.requestKey}`,
    );
    if (old) {
      if (
        old.kind !== input.kind ||
        old.target_slug !== input.slug ||
        Number(old.amount_inr) !== input.amount
      )
        throw conflict(
          "This payment request was already used for different details. Start a new attempt.",
        );
      return present(old, userId);
    }
    const target = await resolveSupport(tx, input.kind, input.slug, true);
    if (!target.available) throw conflict(target.reason!);
    const [count] = await query<{ n: number }>(
      tx,
      sql`SELECT count(*)::int AS n FROM donation_orders WHERE user_id=${userId} AND status='pending' AND expires_at>now()`,
    );
    if (count.n >= 5)
      throw new AppError(
        429,
        "rate_limit",
        "Finish or cancel an existing checkout before starting another.",
      );
    const [profile] = await query<{ display_name: string }>(
      tx,
      sql`SELECT display_name FROM profiles WHERE user_id=${userId}`,
    );
    const [created] = await query<{ id: string }>(
      tx,
      sql`INSERT INTO donation_orders(user_id,org_id,mission_id,campaign_id,kind,target_slug,target_title,organisation_name,donor_name,amount_inr,request_key) VALUES(${userId},${target.orgId},${target.missionId},${target.campaignId},${target.kind},${target.slug},${target.title},${target.organisation.name},${profile?.display_name || "Supporter"},${input.amount},${input.requestKey}) RETURNING id`,
    );
    return present(await readStored(tx, created.id), userId);
  });
}
/** Only the mock provider is supported. Never accept provider IDs, recipients or success amounts from the client. */
export async function decideDonation(
  db: Database,
  id: string,
  userId: string,
  decision: "cancel" | "success" | "failure",
) {
  return db.transaction(async (tx) => {
    const locator = await readStored(tx, id);
    if (locator.user_id !== userId) throw notFound("Support payment not found.");
    // Organisation then order: consistent with settings/identity and reporting locks.
    const [org] = await query<{ owner_id: string }>(
      tx,
      sql`SELECT owner_id FROM organisations WHERE id=${locator.org_id} FOR SHARE`,
    );
    const row = await readStored(tx, id, true);
    const next = decision === "cancel" ? "cancelled" : mockPaymentResult(decision).status;
    if (row.status === next) return present(row, userId);
    if (row.status !== "pending")
      throw conflict("This checkout is already complete. Start a new attempt to try again.");
    if (row.expired) throw conflict("This checkout expired. Start a new attempt.");
    if (decision !== "cancel") {
      const target = await resolveSupport(tx, row.kind, row.target_slug, true);
      if (!target.available || target.orgId !== Number(row.org_id))
        throw conflict(target.reason || "The support recipient changed. Start a new checkout.");
    }
    await tx.execute(
      sql`UPDATE donation_orders SET status=${next},completed_at=now() WHERE id=${id}`,
    );
    const title =
      next === "succeeded"
        ? `Test support recorded for ${row.target_title}. No money was charged.`
        : next === "failed"
          ? "Your test payment failed. No money was charged."
          : "Your checkout was cancelled. No money was charged.";
    await notifyUsers(tx, [userId, ...(next === "succeeded" ? [org.owner_id] : [])], {
      title,
      href: `/checkout/${id}`,
      kind: "support_payment",
    });
    await tx.execute(
      sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${userId},${"support.mock." + next},${id},'Mock checkout result; no funds collected or transferred.')`,
    );
    return present(await readStored(tx, id), userId);
  });
}
export async function donationPage(
  db: Executor,
  userId: string,
  scope: { userId: string } | { orgId: number },
  limit: number,
  before?: string,
): Promise<DonationPage> {
  const filter = (alias: "d" | "p"): SQL =>
    "userId" in scope
      ? alias === "d"
        ? sql`d.user_id=${scope.userId}`
        : sql`p.user_id=${scope.userId}`
      : alias === "d"
        ? sql`d.org_id=${scope.orgId}`
        : sql`p.org_id=${scope.orgId}`;
  if (before) {
    const [anchor] = await query(
      db,
      sql`SELECT d.id FROM donation_orders d WHERE d.id=${before} AND ${filter("d")}`,
    );
    if (!anchor) throw conflict("This page is no longer available. Return to the first page.");
  }
  const position = before
    ? sql`AND (d.created_at,d.id)<(SELECT p.created_at,p.id FROM donation_orders p WHERE p.id=${before} AND ${filter("p")})`
    : sql``;
  const rows = await query<StoredOrder>(
    db,
    sql`SELECT ${columns} FROM donation_orders d JOIN organisations o ON o.id=d.org_id WHERE ${filter("d")} ${position} ORDER BY d.created_at DESC,d.id DESC LIMIT ${limit + 1}`,
  );
  const [count] = await query<{ n: number }>(
    db,
    sql`SELECT count(*)::int AS n FROM donation_orders d WHERE ${filter("d")}`,
  );
  return {
    items: rows.slice(0, limit).map((row) => present(row, userId)),
    total: count.n,
    nextCursor: rows.length > limit ? rows[limit - 1].id : null,
  };
}
