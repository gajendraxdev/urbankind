export type SupportKind = "organisation" | "mission" | "campaign";
export type SupportTarget = {
  kind: SupportKind;
  slug: string;
  title: string;
  summary: string;
  organisation: { slug: string; name: string; verified: boolean };
  available: boolean;
  reason: string | null;
  mode: "mock";
  budget: { label: string; estimate: number }[];
  target: number | null;
  mockTotal: number;
  realTotal: number;
};
export type DonationStatus = "pending" | "succeeded" | "failed" | "cancelled" | "expired";
export type DonationOrder = {
  id: string;
  kind: SupportKind;
  slug: string;
  title: string;
  organisation: { slug: string; name: string };
  amount: number;
  currency: "INR";
  status: DonationStatus;
  mode: "mock";
  createdAt: string;
  expiresAt: string;
  donorName: string;
  canManage: boolean;
};
export type DonationPage = { items: DonationOrder[]; total: number; nextCursor: string | null };
export type SupportWorkspace = {
  settings: { enabled: boolean; message: string; revision: number };
  verified: boolean;
  canManageSettings: boolean;
  totals: { mockAmount: number; mockCount: number; realAmount: number };
  orders: DonationPage;
};
export type OrganisationVerification = {
  status: string;
  verified: boolean;
  revision: number;
  registrationNumber: string;
  evidenceNote: string;
  reviewNote: string;
};
