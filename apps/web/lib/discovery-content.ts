export type DiscoveryKind =
  "reports" | "community" | "organisations" | "missions" | "requests" | "updates";

export function isUpcomingMission(
  mission: { startsAt: string | null; status: string },
  now = Date.now(),
) {
  return mission.status === "open" && !!mission.startsAt && Date.parse(mission.startsAt) > now;
}

export function missionAvailability(
  mission: {
    status: string;
    startsAt: string | null;
    goal: number;
    volunteers: number;
    demo: boolean;
    demoInteractive?: boolean;
  },
  now = Date.now(),
) {
  if (mission.demo && !mission.demoInteractive)
    return { open: false, label: "Registration closed" };
  if (mission.status === "completed") return { open: false, label: "Completed" };
  if (mission.status === "cancelled") return { open: false, label: "Cancelled" };
  if (mission.status !== "open") return { open: false, label: "Registration closed" };
  if (!mission.startsAt || !Number.isFinite(Date.parse(mission.startsAt)))
    return { open: false, label: "Date to be confirmed" };
  if (Date.parse(mission.startsAt) <= now) return { open: false, label: "Registration closed" };
  const remaining = Math.max(0, mission.goal - mission.volunteers);
  return remaining
    ? { open: true, label: `${remaining} ${remaining === 1 ? "spot" : "spots"} left` }
    : { open: false, label: "Fully booked" };
}

export function canManageOrganisation(
  user: { organisations: { role: string }[] } | null | undefined,
) {
  return !!user?.organisations.some((org) => org.role === "owner" || org.role === "admin");
}
export function discoveryEmptyContent(kind: DiscoveryKind, local: boolean, canManage: boolean) {
  const workspace = { href: "/workspace", label: "Organisation workspace" };
  switch (kind) {
    case "organisations":
      return {
        icon: "building" as const,
        title: "No organisations in this view yet.",
        description: "Add your organisation or try another location.",
        primary: { href: "/organisations/new", label: "Create organisation" },
      };
    case "missions":
      return {
        icon: "flag" as const,
        title: "No missions in this view yet.",
        description: local
          ? "Try another location for volunteer opportunities."
          : "Missions will appear here when organisations publish them.",
        primary: canManage
          ? { ...workspace, label: "Organise a mission" }
          : local
            ? null
            : { href: "/organisations", label: "Explore organisations" },
      };
    case "requests":
      return {
        icon: "volunteer" as const,
        title: "No requests in this view yet.",
        description: local
          ? "Try another location for material and skill requests."
          : "Requests for materials and skills will appear here when published.",
        primary: canManage
          ? { ...workspace, label: "Publish a request" }
          : local
            ? null
            : { href: "/missions", label: "Find volunteer missions" },
      };
    case "updates":
      return {
        icon: "community" as const,
        title: "No updates in this view yet.",
        description: "Organisation news and community progress will appear here.",
        primary: canManage
          ? { ...workspace, label: "Share an update" }
          : local
            ? null
            : { href: "/organisations", label: "Explore organisations" },
      };
    case "community":
      return {
        icon: "community" as const,
        title: "No activity in this view yet.",
        description: "Published reports, missions and organisations will appear here.",
        primary: { href: "/report", label: "Report an issue" },
      };
    case "reports":
      return {
        icon: "report" as const,
        title: "No reports in this view yet.",
        description: "Share an issue you have noticed, or try another location.",
        primary: { href: "/report", label: "Report an issue" },
      };
  }
}
