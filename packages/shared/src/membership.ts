export type MembershipInvitation = {
  id: string;
  email: string;
  role: "member" | "admin";
  status: "pending" | "accepted" | "declined" | "revoked" | "expired";
  createdAt: string;
  expiresAt: string;
  slug: string;
  organisation: string;
};
export type MembershipRequest = {
  id: string;
  message: string;
  status: "pending" | "approved" | "declined" | "withdrawn";
  createdAt: string;
  slug: string;
  organisation: string;
  name?: string;
};
export type MembershipInbox = {
  invitations: MembershipInvitation[];
  requests: MembershipRequest[];
};
export type MembershipPage<T> = { items: T[]; total: number; nextCursor: string | null };
export type MembershipTeam = {
  revision: number;
  role: string;
  members: { id: string; display_name: string; role: string }[];
  volunteers: { display_name: string; title: string }[];
  membership: MembershipInbox | null;
};
export type OrganisationMembership = {
  member: { role: string } | null;
  invitation: { id: string; role: string } | null;
  request: { id: string } | null;
};
export const membershipRoleLabel = (role: string) =>
  role === "admin" ? "Manager" : role === "owner" ? "Owner" : "Member";
