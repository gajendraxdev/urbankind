import type { IconName } from "@/components/icons";

export const causeGroups = [
  {
    label: "Places & planet",
    options: [
      { label: "Environment", icon: "impact" },
      { label: "Cleanliness", icon: "waste" },
      { label: "Water conservation", icon: "water" },
      { label: "Public spaces", icon: "parks" },
    ],
  },
  {
    label: "People & inclusion",
    options: [
      { label: "Accessibility", icon: "access" },
      { label: "Education", icon: "education" },
      { label: "Health & wellbeing", icon: "health" },
      { label: "Animal welfare", icon: "animals" },
    ],
  },
  {
    label: "Safer communities",
    options: [
      { label: "Road safety", icon: "traffic" },
      { label: "Community welfare", icon: "community" },
      { label: "Women's safety", icon: "safety" },
      { label: "Disaster relief", icon: "shield" },
    ],
  },
] as const satisfies readonly {
  label: string;
  options: readonly { label: string; icon: IconName }[];
}[];

type CauseOption = (typeof causeGroups)[number]["options"][number];
export const causeOptions = causeGroups.flatMap<CauseOption>((group) => group.options);

export function parseCauses(value: string) {
  const selected: string[] = [];
  const additional: string[] = [];
  for (const entry of value
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter(Boolean)) {
    const match = causeOptions.find((option) => option.label.toLowerCase() === entry.toLowerCase());
    if (match) {
      if (!selected.includes(match.label)) selected.push(match.label);
    } else additional.push(entry);
  }
  return { selected, additional: selected.length ? additional.join(", ") : value.trim() };
}

export function serializeCauses(selected: readonly string[], additional: string) {
  return [
    ...causeOptions
      .filter((option) => selected.includes(option.label))
      .map((option) => option.label),
    additional.trim(),
  ]
    .filter(Boolean)
    .join(", ");
}
