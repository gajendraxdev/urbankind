type WorkspaceMembership = { slug: string; role: string; kind?: string };
const sections = [
  "Overview",
  "Missions",
  "Campaigns",
  "Support",
  "Resources",
  "Updates",
  "Team",
  "Verification",
  "Profile",
];

export function workspaceSections(member?: WorkspaceMembership) {
  if (member?.role === "member")
    return member.kind === "government" ? ["Authority", "Team"] : ["Overview", "Team"];
  return member?.kind === "government"
    ? ["Authority", ...sections.filter((s) => !["Overview", "Verification"].includes(s))]
    : sections;
}

/** URL is the source of truth, including browser back/forward and notification links. */
export function workspaceSelection(memberships: WorkspaceMembership[], search: string) {
  const params = new URLSearchParams(search);
  const member = memberships.find((m) => m.slug === params.get("organisation")) ?? memberships[0];
  const options = workspaceSections(member);
  const requested = params.get("section") ?? "";
  return {
    selected: member?.slug ?? "",
    tab: options.includes(requested) ? requested : options[0],
    options,
  };
}

export function workspaceHref(organisation: string, section: string) {
  return `/workspace?${new URLSearchParams({ organisation, section })}`;
}
