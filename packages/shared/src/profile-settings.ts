import { z } from "zod";
import { personalDetailsSchema, type PersonalDetails } from "./profiles.ts";

export const profileBasicsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  city: z.string().min(2).max(80),
  neighbourhood: z.string().trim().max(80).default(""),
  interests: z.string().trim().max(200).default(""),
  role: z.enum(["citizen", "volunteer", "organisation"]).default("citizen"),
});
export const profileContentSchema = profileBasicsSchema
  .extend(
    personalDetailsSchema.pick({
      bio: true,
      skills: true,
      languages: true,
      availability: true,
      links: true,
    }).shape,
  )
  .strict();
export const profilePrivacySchema = personalDetailsSchema
  .pick({ visibility: true, showCommunity: true })
  .strict();
export type ProfileContent = z.infer<typeof profileContentSchema>;
export type ProfilePrivacy = z.infer<typeof profilePrivacySchema>;

/** Explicit editable scope, excluding photo, visibility, identity and permissions. */
export function profileContentFromAccount(account: {
  name: string;
  city: string;
  neighbourhood?: string | null;
  interests: string;
  role: string;
  profile: Pick<PersonalDetails, "bio" | "skills" | "languages" | "availability" | "links">;
}): ProfileContent {
  return profileContentSchema.parse({
    name: account.name,
    city: account.city,
    neighbourhood: account.neighbourhood ?? "",
    interests: account.interests,
    role: account.role,
    bio: account.profile.bio,
    skills: account.profile.skills,
    languages: account.profile.languages,
    availability: account.profile.availability,
    links: account.profile.links,
  });
}
