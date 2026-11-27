import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ownedMedia } from "../services/media-records.ts";
import { requireViewer } from "./access.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(100);
export async function communityWorkflows(app: FastifyInstance) {
  app.post("/posts", async (request, reply) => {
    const user = requireViewer(request),
      b = z
        .object({
          organisation: slug,
          body: z.string().trim().min(10).max(3000),
          photo: z.string().default(""),
        })
        .parse(request.body);
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, b.organisation, user.id);
      const photo = await ownedMedia({ db: tx }, user.id, b.photo);
      await tx.execute(
        sql`INSERT INTO posts(org_id,author_id,body,photo_url,city_slug) VALUES(${org.id},${user.id},${b.body},${photo},${org.city_slug})`,
      );
    });
    return reply.data({ saved: true }, 201);
  });
}
