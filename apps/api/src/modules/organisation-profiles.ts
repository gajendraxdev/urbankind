import { organisations } from "@urbankind/db";
import { externalLinksSchema, organisationDetailsSchema } from "@urbankind/shared";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { query } from "../domain.ts";
import { badRequest, conflict } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { requireOrg, requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { assertCommunityLinks } from "../services/community-links.ts";

const paramsSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(100),
});
const patchSchema = organisationDetailsSchema
  .partial()
  .extend({ expectedRevision: z.number().int().positive() })
  .refine((body) => Object.keys(body).length > 1, "Choose a profile detail to update.");

export async function organisationProfileRoutes(app: FastifyInstance) {
  app.get("/workspace/:slug/profile", async (request, reply) => {
    const { slug } = paramsSchema.parse(request.params);
    const org = await requireOrg(app, request, slug);
    const [row] = await app.db
      .select()
      .from(organisations)
      .where(eq(organisations.id, Number(org.id)));
    reply.header("Cache-Control", "private,no-store");
    return reply.data({
      revision: row.profileRevision,
      profile: {
        name: row.name,
        kind: row.kind,
        city: row.citySlug,
        neighbourhood: row.neighbourhood,
        summary: row.summary,
        about: row.about,
        focus: row.focus,
        website: row.website ?? "",
        cover: row.coverUrl,
        logo: row.logoUrl ?? "",
        serviceAreas: row.serviceAreas,
        languages: row.languages,
        foundingYear: row.foundingYear,
        contactEmail: row.contactEmail ?? "",
        contactPhone: row.contactPhone ?? "",
        publicAddress: row.publicAddress ?? "",
        links: row.links,
      },
    });
  });

  app.patch("/organisations/:slug", async (request, reply) => {
    const { slug } = paramsSchema.parse(request.params);
    const user = requireViewer(request);
    // Preserve the access-first response for invalid private edits; the write rechecks under lock.
    await requireOrg(app, request, slug);
    const { expectedRevision, ...body } = patchSchema.parse(request.body);
    let cityName: string | undefined;
    if (body.city !== undefined) {
      const [city] = await query<{ name: string }>(
        app.db,
        sql`SELECT name FROM cities WHERE slug=${body.city}`,
      );
      if (!city) throw badRequest("Choose a location for your organisation.");
      cityName = city.name;
    }
    const reviewRequired = await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, slug, user.id);
      const [current] = await tx
        .select()
        .from(organisations)
        .where(eq(organisations.id, Number(org.id)))
        .for("update");
      if (current.profileRevision !== expectedRevision)
        throw conflict(
          "This profile changed since you opened it. Reload it before saving; your edits have not been applied.",
        );
      if (body.cover !== undefined && body.cover !== current.coverUrl)
        await ownedMedia({ db: tx }, request.viewer!.id, body.cover);
      if (body.logo !== undefined && body.logo !== (current.logoUrl ?? ""))
        await ownedMedia({ db: tx }, request.viewer!.id, body.logo);
      if (current.kind === "government" && body.kind && body.kind !== "government") {
        const active = await query(
          tx,
          sql`SELECT id FROM authority_assignments WHERE org_id=${current.id} LIMIT 1`,
        );
        if (active.length)
          throw conflict(
            "An authority with handling history must keep its authority identity. Contact a platform administrator.",
          );
      }
      const identityChanged =
        (body.name !== undefined && body.name !== current.name) ||
        (body.kind !== undefined && body.kind !== current.kind) ||
        (body.city !== undefined && body.city !== current.citySlug) ||
        (body.neighbourhood !== undefined && body.neighbourhood !== current.neighbourhood);
      const invalidated =
        identityChanged && (current.verified || current.verificationStatus === "pending");
      await assertCommunityLinks(
        tx,
        "organisation_link",
        slug,
        body.links ?? externalLinksSchema.parse(current.links),
        body.website ?? current.website,
      );
      await tx
        .update(organisations)
        .set({
          profileRevision: current.profileRevision + 1,
          reviewRevision: identityChanged ? current.reviewRevision + 1 : undefined,
          name: body.name,
          kind: body.kind,
          citySlug: body.city,
          city: cityName,
          neighbourhood: body.neighbourhood,
          summary: body.summary,
          about: body.about,
          focus: body.focus,
          website: body.website,
          coverUrl: body.cover,
          logoUrl: body.logo,
          serviceAreas: body.serviceAreas,
          languages: body.languages,
          foundingYear: body.foundingYear,
          contactEmail: body.contactEmail,
          contactPhone: body.contactPhone,
          publicAddress: body.publicAddress,
          links: body.links,
          ...(invalidated
            ? {
                verified: false,
                verificationStatus: "unverified",
                registrationNumber: null,
                verificationNote: null,
              }
            : {}),
        })
        .where(eq(organisations.id, current.id));
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${request.viewer!.id},${invalidated ? "organisation.identity_changed" : "organisation.profile_updated"},${slug},${Object.keys(body).join(", ")})`,
      );
      return invalidated;
    });
    return reply.data({ saved: true, reviewRequired, revision: expectedRevision + 1 });
  });
}
