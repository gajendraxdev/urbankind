import { z } from "zod";

export const linkPlatforms = {
  website: "Website / portfolio",
  whatsapp: "WhatsApp",
  discord: "Discord",
  telegram: "Telegram",
  instagram: "Instagram",
  linkedin: "LinkedIn",
} as const;

const platformHosts: Record<string, readonly string[]> = {
  whatsapp: ["chat.whatsapp.com", "whatsapp.com", "www.whatsapp.com"],
  discord: ["discord.gg", "discord.com", "www.discord.com"],
  telegram: ["t.me"],
  instagram: ["instagram.com", "www.instagram.com"],
  linkedin: ["linkedin.com", "www.linkedin.com"],
};

export const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        (!url.port || url.port === "443")
      );
    } catch {
      return false;
    }
  }, "Use an HTTPS URL without credentials or a custom port.");

export const externalLinkSchema = z
  .object({
    id: z.string().uuid(),
    platform: z.enum(["website", "whatsapp", "discord", "telegram", "instagram", "linkedin"]),
    label: z.string().trim().min(2).max(60),
    url: httpsUrl,
    published: z.boolean().default(false),
    audience: z.enum(["public", "members"]).optional(),
  })
  .strict()
  .superRefine((link, context) => {
    const hosts = platformHosts[link.platform];
    try {
      if (hosts && !hosts.includes(new URL(link.url).hostname))
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["url"],
          message: `Use an official ${linkPlatforms[link.platform]} URL.`,
        });
    } catch {
      // The URL field already supplies its validation error.
    }
  });
export const externalLinksSchema = z
  .array(externalLinkSchema)
  .max(8)
  .superRefine((links, context) => {
    if (new Set(links.map((link) => link.id)).size !== links.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Each link must have a unique ID.",
      });
  });
export type ExternalLink = z.infer<typeof externalLinkSchema>;
export function visibleLinks(value: unknown, includeMembers = false): ExternalLink[] {
  const result = externalLinksSchema.safeParse(value);
  return result.success
    ? result.data.filter(
        (link) => link.published && (includeMembers || link.audience !== "members"),
      )
    : [];
}

export function canonicalCommunityUrl(value: string) {
  const url = new URL(value);
  url.hash = "";
  url.searchParams.sort();
  return url.href;
}

export const availabilityLabels = {
  not_specified: "Prefer not to say",
  weekends: "Weekends",
  weekdays: "Weekdays",
  evenings: "Evenings",
  flexible: "Flexible / occasional",
} as const;
const textList = z
  .array(z.string().trim().min(1).max(60))
  .max(12)
  .transform((values) => [...new Set(values)]);
export const personalDetailsSchema = z
  .object({
    bio: z.string().trim().max(600),
    avatar: z.string().max(180),
    skills: textList,
    languages: textList,
    availability: z.enum(["not_specified", "weekends", "weekdays", "evenings", "flexible"]),
    visibility: z.enum(["private", "public"]),
    showCommunity: z.boolean(),
    links: externalLinksSchema.refine(
      (links) => links.every((link) => link.audience !== "members"),
      "Member-only links belong to organisation profiles.",
    ),
  })
  .strict();
export type PersonalDetails = z.infer<typeof personalDetailsSchema>;
export type PersonalProfile = PersonalDetails & {
  publicId: string;
  avatarUrl: string | null;
  revision: number;
};
export type PublicProfile = {
  publicId: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  interests: string;
  skills: string[];
  languages: string[];
  availability: PersonalDetails["availability"];
  community: { name: string; region: string; country: string } | null;
  links: ExternalLink[];
};

export const organisationDetailsSchema = z
  .object({
    name: z.string().trim().min(3).max(100),
    kind: z.enum(["ngo", "trust", "collective", "government"]),
    city: z.string().min(2).max(80),
    neighbourhood: z.string().trim().min(2).max(80),
    summary: z.string().trim().min(15).max(300),
    about: z.string().trim().min(20).max(3000),
    focus: z.string().trim().min(2).max(100),
    website: z.union([z.literal(""), httpsUrl]),
    cover: z.string().max(180),
    logo: z.string().max(180),
    serviceAreas: z.array(z.string().trim().min(2).max(100)).max(12),
    languages: textList,
    foundingYear: z.number().int().min(1800).max(new Date().getUTCFullYear()).nullable(),
    contactEmail: z.union([z.literal(""), z.string().trim().email().max(160)]),
    contactPhone: z
      .string()
      .trim()
      .max(40)
      .regex(/^[+\d\s().-]*$/, "Use a phone number, including its country code."),
    publicAddress: z.string().trim().max(300),
    links: externalLinksSchema,
  })
  .strict();
export type OrganisationDetails = z.infer<typeof organisationDetailsSchema>;
