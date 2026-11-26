import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { query, slugify } from "../domain.ts";
import { AppError, badRequest, conflict } from "../errors.ts";
import { ownedMedia } from "../services/media-records.ts";
import { requireOrg, requireViewer } from "./access.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function organisationsWorkflows(app: FastifyInstance) {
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
    const b = z
      .object({
        name: z.string().trim().min(3).max(100),
        kind: z.enum(["ngo", "trust", "collective"]),
        summary: z.string().trim().min(15).max(300),
        about: z.string().trim().min(20).max(3000),
        focus: z.string().trim().min(2).max(100),
        city: z.string().min(2),
        neighbourhood: z.string().trim().min(2).max(80),
        website: z
          .union([
            z.literal(""),
            z
              .string()
              .url()
              .regex(/^https:\/\//),
          ])
          .default(""),
        cover: z.string().default(""),
      })
      .parse(request.body);
    const [city] = await query<{ name: string }>(
      app.db,
      sql`SELECT name FROM cities WHERE slug=${b.city}`,
    );
    if (!city) throw badRequest("Choose a supported city.");
    const cover = await ownedMedia(app, user.id, b.cover);
    const orgSlug = `${slugify(b.name)}-${randomBytes(3).toString("hex")}`;
    await app.db.transaction(async (tx) => {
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
  app.patch("/organisations/:slug", async (request, reply) => {
    const org = await requireOrg(
      app,
      request,
      slug.parse((request.params as { slug: string }).slug),
    );
    const b = z
      .object({
        summary: z.string().min(15).max(300),
        about: z.string().min(20).max(3000),
        focus: z.string().min(2).max(100),
        website: z
          .union([
            z.literal(""),
            z
              .string()
              .url()
              .regex(/^https:\/\//),
          ])
          .default(""),
      })
      .parse(request.body);
    await app.db.execute(
      sql`UPDATE organisations SET summary=${b.summary},about=${b.about},focus=${b.focus},website=${b.website || null} WHERE id=${org.id}`,
    );
    return reply.data({ saved: true });
  });
  app.post("/organisations/:slug/verification", async (request, reply) => {
    const org = await requireOrg(app, request, (request.params as { slug: string }).slug);
    const b = z
      .object({
        registrationNumber: z.string().trim().min(4).max(120),
        note: z.string().trim().min(20).max(2000),
      })
      .parse(request.body);
    if (org.verified) throw conflict("Your organisation has already been verified.");
    await app.db.execute(
      sql`UPDATE organisations SET registration_number=${b.registrationNumber},verification_note=${b.note},verification_status='pending' WHERE id=${org.id}`,
    );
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
