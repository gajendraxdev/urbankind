import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { query } from "../domain.ts";
import { badRequest } from "../errors.ts";
export async function ownedMedia(app: FastifyInstance, userId: string, key: string) {
  if (!key) return null;
  const [found] = await query(
    app.db,
    sql`SELECT key FROM media WHERE key=${key} AND owner_id=${userId}`,
  );
  if (!found) throw badRequest("Upload an image from your account first.");
  return key;
}
