import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { organisationDetailsSchema } from "@urbankind/shared";
import { query, slugify } from "../domain.ts";
import { AppError, badRequest, conflict } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { requireOrg, requireViewer } from "./access.ts";
import { organisationProfileRoutes } from "./organisation-profiles.ts";

const registrationSchema = organisationDetailsSchema
  .pick({
    name: true,
    kind: true,
    summary: true,
    about: true,
    focus: true,
    city: true,
    neighbourhood: true,
    website: true,
    cover: true,
  })
  .extend({
    website: organisationDetailsSchema.shape.website.default(""),
    cover: organisationDetailsSchema.shape.cover.default(""),
  });
export async function organisationsWorkflows(app: FastifyInstance) {
  await organisationProfileRoutes(app);
  app.get("/workspace/:slug/team", async (request, reply) => {
    const org = await requireOrg(app, request, (request.params as { slug: string }).slug);
    return reply.data({
      members: await query(
        app.db,
        sql`SELECT p.display_name,m.role FROM organisation_members m JOIN profiles p ON p.user_id=m.user_id WHERE m.org_id=${org.id}`,
      ),
      volunteers: await query(
        app.db,
        sql`SELECT s.display_name,m.title FROM mission_signups s JOIN missions m ON m.id=s.mission_id WHERE m.org_id=${org.id} ORDER BY m.starts_at`,
      ),
    });
  });
  app.post("/organisations", async (request, reply) => {
    const user = requireViewer(request);
    const b = registrationSchema.parse(request.body);
    const [city] = await query<{ name: string }>(
      app.db,
      sql`SELECT name FROM cities WHERE slug=${b.city}`,
    );
    if (!city) throw badRequest("Choose a supported city.");
    const orgSlug = `${slugify(b.name)}-${randomBytes(3).toString("hex")}`;
    await app.db.transaction(async (tx) => {
      const cover = await ownedMedia({ db: tx }, user.id, b.cover);
      const [org] = await query<{ id: number }>(
        tx,
        sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,website,owner_id) VALUES(${orgSlug},${b.name},${b.kind},${b.summary},${b.about},${b.focus},${b.neighbourhood},${city.name},${b.city},${cover ?? ""},${b.website || null},${user.id}) RETURNING id`,
      );
      await tx.execute(
        sql`INSERT INTO organisation_members(org_id,user_id,role) VALUES(${org.id},${user.id},'owner')`,
      );
    });
    return reply.data({ slug: orgSlug }, 201);
  });
  app.post("/organisations/:slug/verification", async (request, reply) => {
    const org = await requireOrg(app, request, (request.params as { slug: string }).slug);
    if (org.kind === "government")
      throw conflict(
        "Submit your authority identity and service scope from the Authority section.",
      );
    const b = z
      .object({
        registrationNumber: z.string().trim().min(4).max(120),
        note: z.string().trim().min(20).max(2000),
      })
      .parse(request.body);
    const changed = await query(
      app.db,
      sql`UPDATE organisations SET registration_number=${b.registrationNumber},verification_note=${b.note},verification_status='pending',review_revision=review_revision+1 WHERE id=${org.id} AND NOT verified RETURNING id`,
    );
    if (!changed.length) throw conflict("Your organisation has already been verified.");
    return reply.data({ saved: true });
  });
  app.post("/organisations/:slug/members", async (request, reply) => {
    const org = await requireOrg(app, request, (request.params as { slug: string }).slug);
    if (org.owner_id !== request.viewer!.id)
      throw new AppError(403, "forbidden", "Only the owner can manage the team.");
    const b = z
      .object({
        email: z
          .string()
          .email()
          .transform((v) => v.toLowerCase()),
        role: z.enum(["admin", "member"]),
      })
      .parse(request.body);
    const [profile] = await query(
      app.db,
      sql`SELECT user_id FROM profiles WHERE user_id=${b.email}`,
    );
    if (!profile) throw badRequest("This person needs to create an account first.");
    if (b.email === org.owner_id) throw conflict("The owner's role cannot be changed here.");
    await app.db.execute(
      sql`INSERT INTO organisation_members(org_id,user_id,role) VALUES(${org.id},${b.email},${b.role}) ON CONFLICT(org_id,user_id) DO UPDATE SET role=excluded.role`,
    );
    await app.db.execute(
      sql`INSERT INTO notifications(user_id,title,href) VALUES(${b.email},'You were added to an organisation team.','/workspace')`,
    );
    return reply.data({ saved: true });
  });
}
