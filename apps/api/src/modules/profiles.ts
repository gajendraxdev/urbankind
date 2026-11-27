import { profiles, cities, sessions } from "@urbankind/db";
import { personalDetailsSchema } from "@urbankind/shared";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.ts";
import { query } from "../domain.ts";
import { badRequest, notFound } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { personalProfile, publicProfile } from "../services/profile-records.ts";
import { requireViewer } from "./access.ts";

const basicProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  city: z.string().min(2).max(80),
  neighbourhood: z.string().trim().max(80).default(""),
  interests: z.string().trim().max(200).default(""),
  role: z.enum(["citizen", "volunteer", "organisation"]).default("citizen"),
});

export async function profileRoutes(app: FastifyInstance) {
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
      sql`SELECT o.slug,o.name,m.role FROM organisation_members m JOIN organisations o ON o.id=m.org_id WHERE m.user_id=${request.viewer.id}`,
    );
    return reply.data({
      user: {
        id: request.viewer.id,
        email: request.viewer.email,
        name: profile.displayName,
        neighbourhood: profile.neighbourhood,
        city: profile.citySlug,
        role: profile.role,
        interests: profile.interests,
        onboarded: profile.onboarded,
        admin: config.admins.includes(request.viewer.email),
        organisations,
        profile: personalProfile(profile),
      },
    });
  });

  app.patch("/me", async (request, reply) => {
    const user = requireViewer(request);
    const body = basicProfileSchema.parse(request.body);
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
    const body = personalDetailsSchema.parse(request.body);
    await app.db.transaction(async (tx) => {
      await ownedMedia({ db: tx }, user.id, body.avatar);
      await tx
        .update(profiles)
        .set({
          bio: body.bio,
          avatarKey: body.avatar,
          skills: body.skills,
          languages: body.languages,
          availability: body.availability,
          visibility: body.visibility,
          showCommunity: body.showCommunity,
          links: body.links,
        })
        .where(eq(profiles.userId, user.id));
    });
    return reply.data({ saved: true });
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
