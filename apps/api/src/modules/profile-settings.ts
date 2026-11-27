import { profiles, sessions, cities } from "@urbankind/db";
import {
  profileContentFromAccount,
  profileContentSchema,
  profilePrivacySchema,
} from "@urbankind/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { badRequest, conflict, notFound } from "../errors.ts";
import { requireViewer } from "./access.ts";
import { ownedMedia } from "../services/media-records.ts";
import { personalProfile, publicProfile } from "../services/profile-records.ts";
import { assertCommunityLinks } from "../services/community-links.ts";

export async function profileSettingsRoutes(app: FastifyInstance) {
  app.patch("/me/profile/photo", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({ avatar: z.string().max(180), expectedAvatar: z.string().max(180) })
      .strict()
      .parse(request.body);
    const saved = await app.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for("update");
      if (!row) throw notFound("Account profile not found.");
      // A retried successful request must not re-upload or overwrite a newer choice.
      if (row.avatarKey !== b.expectedAvatar && row.avatarKey !== b.avatar)
        throw conflict(
          "Your photo changed elsewhere. Load the current photo before choosing another.",
        );
      await ownedMedia({ db: tx }, user.id, b.avatar);
      if (row.avatarKey === b.avatar && row.avatarSource === (b.avatar ? "manual" : "none"))
        return row;
      const [updated] = await tx
        .update(profiles)
        .set({
          avatarKey: b.avatar,
          avatarSource: b.avatar ? "manual" : "none",
          revision: row.revision + 1,
        })
        .where(eq(profiles.userId, user.id))
        .returning();
      return updated;
    });
    return reply.data({ saved: true, profile: personalProfile(saved) });
  });
  app.patch("/me/profile/details", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({ details: profileContentSchema, expected: profileContentSchema })
      .strict()
      .parse(request.body);
    const result = await app.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for("update");
      if (!row) throw notFound("Account profile not found.");
      const current = profileContentFromAccount({
        name: row.displayName,
        city: row.citySlug,
        neighbourhood: row.neighbourhood,
        interests: row.interests,
        role: row.role,
        profile: personalProfile(row),
      });
      if (!isDeepStrictEqual(current, b.expected))
        throw conflict(
          "Your profile details changed elsewhere. Reload the latest details before saving.",
        );
      const [city] = await tx
        .select({ slug: cities.slug })
        .from(cities)
        .where(eq(cities.slug, b.details.city));
      if (!city) throw badRequest("Choose a location for your profile.");
      await assertCommunityLinks(tx, "profile_link", row.publicId, b.details.links);
      const d = b.details;
      const [updated] = await tx
        .update(profiles)
        .set({
          displayName: d.name,
          citySlug: d.city,
          neighbourhood: d.neighbourhood,
          interests: d.interests,
          role: d.role,
          bio: d.bio,
          skills: d.skills,
          languages: d.languages,
          availability: d.availability,
          links: d.links,
          revision: row.revision + 1,
        })
        .where(eq(profiles.userId, user.id))
        .returning();
      await tx.update(sessions).set({ name: d.name }).where(eq(sessions.userId, user.id));
      return { saved: true, details: d, profile: personalProfile(updated) };
    });
    return reply.data(result);
  });
  app.patch("/me/profile/privacy", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({ privacy: profilePrivacySchema, expected: profilePrivacySchema })
      .strict()
      .parse(request.body);
    const saved = await app.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for("update");
      if (!row) throw notFound("Account profile not found.");
      if (
        !isDeepStrictEqual(
          { visibility: row.visibility, showCommunity: row.showCommunity },
          b.expected,
        )
      )
        throw conflict("Your privacy settings changed elsewhere. Reload them before saving.");
      const [updated] = await tx
        .update(profiles)
        .set({ ...b.privacy, revision: row.revision + 1 })
        .where(eq(profiles.userId, user.id))
        .returning();
      return updated;
    });
    return reply.data({ saved: true, privacy: b.privacy, profile: personalProfile(saved) });
  });
  app.get("/me/profile/preview", async (request, reply) => {
    const user = requireViewer(request);
    const [row] = await app.db.select().from(profiles).where(eq(profiles.userId, user.id));
    if (!row) throw notFound("Account profile not found.");
    const [city] = await app.db
      .select({ name: cities.name, region: cities.region, country: cities.country })
      .from(cities)
      .where(eq(cities.slug, row.citySlug));
    reply.header("Cache-Control", "private,no-store");
    return reply.data({ profile: publicProfile(row, city ?? null) });
  });
}
