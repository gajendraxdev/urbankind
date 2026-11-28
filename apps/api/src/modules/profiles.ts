import { profiles, cities, sessions } from "@urbankind/db";
import { personalDetailsSchema, profileBasicsSchema } from "@urbankind/shared";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.ts";
import { query } from "../domain.ts";
import { badRequest, conflict, notFound } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { personalProfile, publicProfile } from "../services/profile-records.ts";
import { requireViewer } from "./access.ts";
import { assertCommunityLinks } from "../services/community-links.ts";
import { profileSettingsRoutes } from "./profile-settings.ts";

export async function profileRoutes(app: FastifyInstance) {
  await profileSettingsRoutes(app);
  app.get("/me", async (request, reply) => {
    reply.header("Cache-Control", "private,no-store");
    if (!request.viewer) return reply.data({ user: null });
    const [profile] = await app.db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, request.viewer.id));
    if (!profile) throw notFound("Account profile not found.");
    const organisations = await query(
      app.db,
      sql`SELECT o.slug,o.name,o.kind,m.role FROM organisation_members m JOIN organisations o ON o.id=m.org_id WHERE m.user_id=${request.viewer.id}`,
    );
    const [photoJob] =
      !profile.avatarKey && !profile.avatarSource
        ? await query<{ pending: boolean }>(
            app.db,
            sql`SELECT true AS pending FROM google_photo_jobs WHERE user_id=${request.viewer.id} AND status IN ('pending','processing')`,
          )
        : [];
    return reply.data({
      user: {
        id: request.viewer.id,
        email: request.viewer.email,
        name: profile.displayName,
        photoPending: !!photoJob?.pending,
        neighbourhood: profile.neighbourhood,
        city: profile.citySlug,
        role: profile.role,
        interests: profile.interests,
        discussionNotifications: profile.discussionNotifications,
        notificationEmails: profile.notificationEmails,
        onboarded: profile.onboarded,
        admin: config.admins.includes(request.viewer.email),
        organisations,
        profile: personalProfile(profile),
      },
    });
  });

  app.patch("/me", async (request, reply) => {
    const user = requireViewer(request);
    const body = profileBasicsSchema.parse(request.body);
    const [city] = await app.db
      .select({ slug: cities.slug })
      .from(cities)
      .where(eq(cities.slug, body.city));
    if (!city) throw badRequest("Choose a location for your profile.");
    await app.db.transaction(async (tx) => {
      await tx
        .update(profiles)
        .set({
          displayName: body.name,
          citySlug: body.city,
          neighbourhood: body.neighbourhood,
          interests: body.interests,
          role: body.role,
          onboarded: true,
        })
        .where(eq(profiles.userId, user.id));
      await tx.update(sessions).set({ name: body.name }).where(eq(sessions.userId, user.id));
    });
    return reply.data({ saved: true });
  });

  app.patch("/me/profile", async (request, reply) => {
    const user = requireViewer(request);
    const body = personalDetailsSchema
      .extend({ expectedRevision: z.number().int().positive() })
      .parse(request.body);
    const updated = await app.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for("update");
      if (!current) throw notFound("Account profile not found.");
      if (current.revision !== body.expectedRevision)
        throw conflict(
          "Your profile changed since you opened this form. Reload the latest profile before saving; your changes have not been applied.",
        );
      await ownedMedia({ db: tx }, user.id, body.avatar);
      await assertCommunityLinks(tx, "profile_link", current.publicId, body.links);
      const [saved] = await tx
        .update(profiles)
        .set({
          revision: current.revision + 1,
          bio: body.bio,
          avatarKey: body.avatar,
          avatarSource:
            body.avatar === current.avatarKey
              ? current.avatarSource
              : body.avatar
                ? "manual"
                : "none",
          skills: body.skills,
          languages: body.languages,
          availability: body.availability,
          visibility: body.visibility,
          showCommunity: body.showCommunity,
          links: body.links,
        })
        .where(eq(profiles.userId, user.id))
        .returning();
      return saved;
    });
    return reply.data({ saved: true, profile: personalProfile(updated) });
  });

  app.get("/people/:publicId", async (request, reply) => {
    reply.header("Cache-Control", "private,no-store");
    const { publicId } = z.object({ publicId: z.string().uuid() }).parse(request.params);
    const [row] = await app.db.select().from(profiles).where(eq(profiles.publicId, publicId));
    if (!row || row.visibility !== "public") throw notFound("This profile is not public.");
    const [community] = await app.db
      .select({ name: cities.name, region: cities.region, country: cities.country })
      .from(cities)
      .where(eq(cities.slug, row.citySlug));
    return reply.data({ profile: publicProfile(row, community ?? null) });
  });
}
