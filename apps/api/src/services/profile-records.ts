import { profiles } from "@urbankind/db";
import {
  personalDetailsSchema,
  visibleLinks,
  type PersonalProfile,
  type PublicProfile,
} from "@urbankind/shared";

type ProfileRow = typeof profiles.$inferSelect;
const avatarUrl = (key: string) => (key ? `/media/${key}` : null);

export function personalProfile(row: ProfileRow): PersonalProfile {
  return {
    ...personalDetailsSchema.parse({
      bio: row.bio,
      avatar: row.avatarKey,
      skills: row.skills,
      languages: row.languages,
      availability: row.availability,
      visibility: row.visibility,
      showCommunity: row.showCommunity,
      links: row.links,
    }),
    publicId: row.publicId,
    revision: row.revision,
    avatarUrl: avatarUrl(row.avatarKey),
  };
}

// Public responses use an explicit allowlist, never a spread of an account row.
export function publicProfile(
  row: ProfileRow,
  community: PublicProfile["community"],
): PublicProfile {
  const details = personalProfile(row);
  return {
    publicId: row.publicId,
    name: row.displayName,
    bio: details.bio,
    avatarUrl: details.avatarUrl,
    interests: row.interests,
    skills: details.skills,
    languages: details.languages,
    availability: details.availability,
    community: row.showCommunity ? community : null,
    links: visibleLinks(row.links),
  };
}
