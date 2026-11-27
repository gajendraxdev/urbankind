export const settingsSections = ["Edit profile", "Privacy", "Notifications", "About"] as const;
export function settingsSection(value: string | null) {
  if (value === "Profile" || value === "Public profile") return "Edit profile";
  return settingsSections.find((section) => section === value) ?? "Edit profile";
}
