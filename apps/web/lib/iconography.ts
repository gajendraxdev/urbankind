import type { Category } from "@urbankind/shared";
import type { IconName } from "@/components/icons";

export const categoryIcons = {
  roads: "roads",
  waste: "waste",
  water: "water",
  flooding: "flooding",
  lighting: "lighting",
  access: "access",
  pollution: "pollution",
  parks: "parks",
  traffic: "traffic",
  sanitation: "sanitation",
  safety: "safety",
  noise: "noise",
  other: "other",
} as const satisfies Record<Category, IconName>;

export const civicModules = {
  report: {
    name: "CityReport",
    icon: "city-report",
    href: "/report",
    description: "Share what needs attention",
  },
  pulse: {
    name: "CityPulse",
    icon: "city-pulse",
    href: "/intelligence",
    description: "Understand local patterns",
  },
  together: {
    name: "FixTogether",
    icon: "fix-together",
    href: "/missions",
    description: "Join community action",
  },
  connect: {
    name: "CityConnect",
    icon: "city-connect",
    href: "/organisations",
    description: "Find people with purpose",
  },
  give: {
    name: "CityGive",
    icon: "city-give",
    href: "/support",
    description: "Give time, skills or resources",
  },
  impact: {
    name: "CityImpact",
    icon: "city-impact",
    href: "/intelligence#verified-impact",
    description: "Follow verified change",
  },
} as const satisfies Record<
  string,
  { name: string; icon: IconName; href: string; description: string }
>;

export type CivicModule = keyof typeof civicModules;

export const mainNavigation = [
  ["/city", "Home", "home"],
  ["/explore", "Issues", "explore"],
  ["/report", "Report an issue", "report"],
  ["/feed", "Community", "community"],
  ["/missions", "Volunteer missions", "mission"],
  ["/organisations", "Organisations", "building"],
  ["/support", "Support a cause", "heart"],
  ["/intelligence", "City insights", "intelligence"],
] as const satisfies readonly (readonly [string, string, IconName])[];

export const navigationGroups = [
  {
    label: "Discover",
    items: mainNavigation.filter(([href]) => ["/city", "/explore", "/feed"].includes(href)),
  },
  {
    label: "Get involved",
    items: mainNavigation.filter(([href]) =>
      ["/missions", "/organisations", "/support"].includes(href),
    ),
  },
  { label: "Progress", items: mainNavigation.filter(([href]) => href === "/intelligence") },
] as const;

export const mobileTabs = [
  ["/city", "Home", "home"],
  ["/explore", "Issues", "explore"],
  ["/report", "Report", "report"],
  ["/feed", "Community", "community"],
  ["/you", "You", "user"],
] as const satisfies readonly (readonly [string, string, IconName])[];
