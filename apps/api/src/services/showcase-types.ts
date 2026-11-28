import type { Database } from "@urbankind/db";
import type { Category, Status } from "@urbankind/shared";

export type ShowcaseTx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type ShowcasePerson = {
  userId: string;
  displayName: string;
  citySlug: string;
  createdAt?: Date;
};
export type ShowcaseCity = {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  areas: string[];
};
export type ShowcaseOrg = {
  id: number;
  slug: string;
  name: string;
  ownerId: string;
  kind: string;
  citySlug: string;
  cityName: string;
  lat: number;
  lng: number;
  createdAt?: Date;
};
export type ShowcaseAssets = {
  issues: Partial<Record<Category, string[]>>;
  outcomes: string[];
  missions: string[];
  covers: string[];
  posts: string[];
  avatars: string[];
  logos: string[];
};
export type ShowcaseContext = {
  namespace: string;
  now: Date;
  people: ShowcasePerson[];
  orgs: ShowcaseOrg[];
  cities: ShowcaseCity[];
  assets: ShowcaseAssets;
};
export type ShowcaseIssue = {
  id: number;
  slug: string;
  status: Status;
  category: Category;
  citySlug: string;
  orgId: number | null;
  reporterId: string;
  completedBy: string | null;
  createdAt: Date;
  lat: number;
  lng: number;
  neighbourhood: string;
};
