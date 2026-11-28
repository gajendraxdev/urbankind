import { sql } from "drizzle-orm";
import type { Database } from "@urbankind/db";
import type { MembershipInvitation } from "@urbankind/shared";
import { query } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import { notifyUsers } from "./notifications.ts";
import type { Executor } from "./discussions.ts";

export const membershipInbox = "/you/memberships";
export const teamHref = (slug: string) =>
  `/workspace?organisation=${encodeURIComponent(slug)}&section=Team`;

async function membershipName(db: Executor, userId: string) {
  const [profile] = await query<{ display_name: string }>(
    db,
    sql`SELECT display_name FROM profiles WHERE user_id=${userId}`,
  );
  return profile?.display_name || "An account";
}

export async function lockMembershipOrganisation(db: Executor, slug: string) {
  const [org] = await query<{ id: number; slug: string; name: string; owner_id: string }>(
    db,
    sql`SELECT id,slug,name,owner_id FROM organisations WHERE slug=${slug} FOR UPDATE`,
  );
  if (!org) throw notFound("Organisation not found.");
  return org;
}

export function requireMembershipOwner(org: { owner_id: string }, actor: string) {
  if (org.owner_id !== actor)
    throw new AppError(
      403,
      "forbidden",
      "Only the organisation owner can manage invitations and requests.",
    );
}

async function assertNonMember(db: Executor, orgId: number, userId: string) {
  const [member] = await query(
    db,
    sql`SELECT 1 FROM organisation_members WHERE org_id=${orgId} AND user_id=${userId}`,
  );
  if (member) throw conflict("This account is already on the organisation team.");
}

/** Both paths share the organisation lock and never overwrite an existing role. */
async function grantMembership(
  db: Executor,
  orgId: number,
  userId: string,
  role: MembershipInvitation["role"],
  actor: string,
) {
  const added = await query(
    db,
    sql`INSERT INTO organisation_members(org_id,user_id,role) VALUES(${orgId},${userId},${role}) ON CONFLICT DO NOTHING RETURNING org_id`,
  );
  if (added.length)
    await db.execute(sql`UPDATE organisations SET team_revision=team_revision+1 WHERE id=${orgId}`);
  // Close the other path too, without creating a second membership or changing its role.
  await db.execute(
    sql`UPDATE organisation_invitations SET status='revoked',decided_at=now() WHERE org_id=${orgId} AND email=${userId} AND status='pending'`,
  );
  await db.execute(
    sql`UPDATE organisation_join_requests SET status='approved',decided_at=now(),decided_by=${actor} WHERE org_id=${orgId} AND user_id=${userId} AND status='pending'`,
  );
}

export async function auditMembership(
  db: Executor,
  actor: string,
  action: string,
  slug: string,
  detail = "Organisation membership decision recorded.",
) {
  await db.execute(
    sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${actor},${`organisation.membership.${action}`},${slug},${detail})`,
  );
}

export async function createInvitation(
  db: Database,
  slug: string,
  actor: string,
  email: string,
  role: MembershipInvitation["role"],
) {
  return db.transaction(async (tx) => {
    const org = await lockMembershipOrganisation(tx, slug);
    requireMembershipOwner(org, actor);
    await assertNonMember(tx, org.id, email);
    // Retain history, but release the unique pending slot after expiration.
    await tx.execute(
      sql`UPDATE organisation_invitations SET status='expired',decided_at=now() WHERE org_id=${org.id} AND status='pending' AND expires_at<=now()`,
    );
    const [duplicate] = await query(
      tx,
      sql`SELECT 1 FROM organisation_invitations WHERE org_id=${org.id} AND email=${email} AND status='pending'`,
    );
    if (duplicate) throw conflict("An invitation is already pending for this email.");
    const [count] = await query<{ pending: number; recent: number }>(
      tx,
      sql`SELECT count(*) FILTER(WHERE status='pending')::int AS pending,count(*) FILTER(WHERE created_at>now()-interval '1 day')::int AS recent FROM organisation_invitations WHERE org_id=${org.id}`,
    );
    if (count.pending >= 100 || count.recent >= 30)
      throw new AppError(429, "rate_limit", "Invitation limit reached. Try again tomorrow.");
    const [invite] = await query<{ id: string }>(
      tx,
      sql`INSERT INTO organisation_invitations(org_id,email,role,created_by) VALUES(${org.id},${email},${role},${actor}) RETURNING id`,
    );
    const [notice] = await query<{ id: number }>(
      tx,
      sql`INSERT INTO notifications(user_id,title,href,kind) VALUES(${email},${`You are invited to join ${org.name}.`},${membershipInbox},'organisation_invitation') RETURNING id`,
    );
    // Invitations can reach people before signup. Existing accounts retain email preferences.
    await tx.execute(
      sql`INSERT INTO notification_deliveries(notification_id,invitation_id) SELECT ${notice.id},${invite.id} WHERE NOT EXISTS(SELECT 1 FROM profiles WHERE user_id=${email} AND NOT notification_emails) ON CONFLICT(notification_id) DO UPDATE SET invitation_id=excluded.invitation_id`,
    );
    await auditMembership(
      tx,
      actor,
      "invite",
      slug,
      `Invitation ${invite.id} created with ${role} access, pending acceptance.`,
    );
    return invite;
  });
}

export async function respondInvitation(
  db: Database,
  id: string,
  actor: string,
  action: "accept" | "decline",
) {
  return db.transaction(async (tx) => {
    // Locator lookup precedes the shared lock; permissions and state are re-read under it.
    const [locator] = await query<{ slug: string }>(
      tx,
      sql`SELECT o.slug FROM organisation_invitations i JOIN organisations o ON o.id=i.org_id WHERE i.id=${id} AND i.email=${actor}`,
    );
    if (!locator)
      throw notFound("Invitation not found for this account. Sign in with the invited email.");
    const org = await lockMembershipOrganisation(tx, locator.slug);
    const [invite] = await query<{
      role: MembershipInvitation["role"];
      status: string;
      expired: boolean;
    }>(
      tx,
      sql`SELECT role,status,expires_at<=now() AS expired FROM organisation_invitations WHERE id=${id} AND email=${actor} FOR UPDATE`,
    );
    const status = action === "accept" ? "accepted" : "declined";
    if (invite.status === status) return { saved: true };
    if (invite.status !== "pending" || invite.expired)
      throw conflict("This invitation is no longer available. Ask the owner for a new invitation.");
    await tx.execute(
      sql`UPDATE organisation_invitations SET status=${status},decided_at=now() WHERE id=${id}`,
    );
    if (action === "accept") await grantMembership(tx, org.id, actor, invite.role, actor);
    await notifyUsers(tx, [org.owner_id], {
      title: `${await membershipName(tx, actor)} ${status} an invitation to ${org.name}.`,
      href: teamHref(org.slug),
      kind: "organisation_membership",
    });
    await auditMembership(
      tx,
      actor,
      `invitation.${action}`,
      org.slug,
      `Invitation ${id} ${status}.`,
    );
    return { saved: true };
  });
}

export async function revokeInvitation(db: Database, slug: string, id: string, actor: string) {
  return db.transaction(async (tx) => {
    const org = await lockMembershipOrganisation(tx, slug);
    requireMembershipOwner(org, actor);
    const [invite] = await query<{ email: string; status: string }>(
      tx,
      sql`SELECT email,status FROM organisation_invitations WHERE id=${id} AND org_id=${org.id} FOR UPDATE`,
    );
    if (!invite) throw notFound("Invitation not found.");
    if (invite.status === "revoked") return { saved: true };
    if (invite.status !== "pending") throw conflict("This invitation has already been answered.");
    await tx.execute(
      sql`UPDATE organisation_invitations SET status='revoked',decided_at=now() WHERE id=${id}`,
    );
    await notifyUsers(tx, [invite.email], {
      title: `Your invitation to ${org.name} was cancelled.`,
      href: membershipInbox,
      kind: "organisation_membership",
    });
    await auditMembership(tx, actor, "invitation.revoke", slug, `Invitation ${id} cancelled.`);
    return { saved: true };
  });
}

export async function createJoinRequest(
  db: Database,
  slug: string,
  actor: string,
  message: string,
) {
  return db.transaction(async (tx) => {
    const org = await lockMembershipOrganisation(tx, slug);
    await assertNonMember(tx, org.id, actor);
    // Per-account lock also serialises the daily limit across different organisations.
    await tx.execute(sql`SELECT user_id FROM profiles WHERE user_id=${actor} FOR UPDATE`);
    const [pending] = await query(
      tx,
      sql`SELECT 1 FROM organisation_join_requests WHERE org_id=${org.id} AND user_id=${actor} AND status='pending'`,
    );
    if (pending) throw conflict("Your request is already awaiting a decision.");
    const [invite] = await query(
      tx,
      sql`SELECT 1 FROM organisation_invitations WHERE org_id=${org.id} AND email=${actor} AND status='pending' AND expires_at>now()`,
    );
    if (invite)
      throw conflict("You already have an invitation. Respond from Invitations & requests.");
    const [count] = await query<{ count: number }>(
      tx,
      sql`SELECT count(*)::int AS count FROM organisation_join_requests WHERE user_id=${actor} AND created_at>now()-interval '1 day'`,
    );
    if (count.count >= 10)
      throw new AppError(429, "rate_limit", "Request limit reached. Try again tomorrow.");
    const [request] = await query<{ id: string }>(
      tx,
      sql`INSERT INTO organisation_join_requests(org_id,user_id,message) VALUES(${org.id},${actor},${message}) RETURNING id`,
    );
    await notifyUsers(tx, [org.owner_id], {
      title: `${await membershipName(tx, actor)} requested to join ${org.name}.`,
      href: teamHref(slug),
      kind: "organisation_membership",
    });
    await auditMembership(tx, actor, "request", slug, `Join request ${request.id} created.`);
    return request;
  });
}

export async function respondJoinRequest(
  db: Database,
  slug: string,
  id: string,
  actor: string,
  action: "approve" | "decline" | "withdraw",
) {
  return db.transaction(async (tx) => {
    const org = await lockMembershipOrganisation(tx, slug);
    if (action !== "withdraw") requireMembershipOwner(org, actor);
    const [request] = await query<{ user_id: string; status: string }>(
      tx,
      sql`SELECT user_id,status FROM organisation_join_requests WHERE id=${id} AND org_id=${org.id} FOR UPDATE`,
    );
    if (!request || (action === "withdraw" && request.user_id !== actor))
      throw notFound("Join request not found.");
    const status = { approve: "approved", decline: "declined", withdraw: "withdrawn" }[action];
    if (request.status === status) return { saved: true };
    if (request.status !== "pending")
      throw conflict("This request has already been answered. Reload to see its status.");
    await tx.execute(
      sql`UPDATE organisation_join_requests SET status=${status},decided_at=now(),decided_by=${actor} WHERE id=${id}`,
    );
    if (action === "approve") await grantMembership(tx, org.id, request.user_id, "member", actor);
    await notifyUsers(tx, [action === "withdraw" ? org.owner_id : request.user_id], {
      title:
        action === "withdraw"
          ? `${await membershipName(tx, actor)} withdrew a request to join ${org.name}.`
          : `Your request to join ${org.name} was ${status}.`,
      href: action === "withdraw" ? teamHref(slug) : membershipInbox,
      kind: "organisation_membership",
    });
    await auditMembership(tx, actor, `request.${action}`, slug, `Join request ${id} ${status}.`);
    return { saved: true };
  });
}
