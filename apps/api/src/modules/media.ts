import { sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { query } from "../domain.ts";
import { AppError, badRequest, conflict, notFound } from "../errors.ts";
import {
  getImage,
  putImage,
  removeImage,
  sniffImage,
  storageProvider,
} from "../services/storage.ts";
import {
  signedUpload,
  signedDownload,
  objectStorageReady,
  readObject,
  deleteObject,
} from "../services/object-storage.ts";
import { integrationSettings } from "../services/integration-settings.ts";
import { requireViewer } from "./access.ts";
import { readableMedia } from "../services/media-records.ts";
import { config } from "../config.ts";
import { mediaVariantVersion } from "@urbankind/shared";
import { imageVariantKey, originalImageKey } from "../services/image-variants.ts";
export async function mediaRoutes(app: FastifyInstance) {
  app.get("/media/options", async (_request, reply) => {
    const { settings } = await integrationSettings(app.db);
    return reply.data({
      direct:
        storageProvider() === "r2" && settings.storage.directUploads && objectStorageReady("r2"),
      maxBytes: 5_000_000,
    });
  });
  app.post("/media/uploads", async (request, reply) => {
    const user = requireViewer(request);
    const b = z
      .object({
        mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
        size: z.number().int().min(1).max(5_000_000),
      })
      .strict()
      .parse(request.body);
    const { settings } = await integrationSettings(app.db);
    if (storageProvider() !== "r2" || !settings.storage.directUploads || !objectStorageReady("r2"))
      throw new AppError(503, "not_configured", "Direct image uploads are not available.");
    const id = randomBytes(16).toString("hex"),
      ext = b.mime === "image/jpeg" ? "jpg" : b.mime === "image/png" ? "png" : "webp";
    const key = `incoming/${id}.${ext}`;
    const url = await signedUpload(key, b.mime, b.size, settings.storage.uploadUrlSeconds);
    await app.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT user_id FROM profiles WHERE user_id=${user.id} FOR UPDATE`);
      const [count] = await query<{ n: number }>(
        tx,
        sql`SELECT count(*)::int AS n FROM media_uploads WHERE owner_id=${user.id} AND expires_at>now() AND status IN ('pending','processing')`,
      );
      if (count.n >= 5)
        throw new AppError(
          429,
          "upload_limit",
          "Finish your existing uploads before starting another.",
        );
      await tx.execute(
        sql`INSERT INTO media_uploads(id,owner_id,staging_key,mime,size,expires_at) VALUES(${id},${user.id},${key},${b.mime},${b.size},${new Date(Date.now() + (settings.storage.uploadUrlSeconds + 120) * 1000).toISOString()})`,
      );
    });
    return reply.data(
      {
        id,
        url,
        method: "PUT",
        headers: { "Content-Type": b.mime },
        expiresIn: settings.storage.uploadUrlSeconds,
      },
      201,
    );
  });
  app.post("/media/uploads/:id/complete", async (request, reply) => {
    const user = requireViewer(request),
      id = z
        .string()
        .regex(/^[a-f0-9]{32}$/)
        .parse((request.params as { id: string }).id);
    const [ticket] = await query<{
      staging_key: string;
      mime: string;
      size: number;
      status: string;
      media_key: string | null;
    }>(app.db, sql`SELECT * FROM media_uploads WHERE id=${id} AND owner_id=${user.id}`);
    if (!ticket) throw notFound("Upload not found for your account.");
    if (ticket.status === "completed" && ticket.media_key)
      return reply.data({ key: ticket.media_key, url: `/media/${ticket.media_key}` });
    const claim = await query(
      app.db,
      sql`UPDATE media_uploads SET status='processing',expires_at=greatest(expires_at,now()+interval '2 minutes') WHERE id=${id} AND owner_id=${user.id} AND status='pending' AND expires_at>now() RETURNING id`,
    );
    if (!claim.length)
      throw conflict("This upload expired or is already being processed. Please upload again.");
    let final: Awaited<ReturnType<typeof putImage>> | undefined;
    try {
      const bytes = await readObject(ticket.staging_key, "r2", ticket.size);
      if (sniffImage(bytes)?.mime !== ticket.mime)
        throw badRequest("The image does not match its declared type.");
      final = await putImage(bytes, "community", "r2");
      const image = final;
      await app.db.transaction(async (tx) => {
        await tx.execute(
          sql`INSERT INTO media(key,owner_id,mime,size,provider,variant_version) VALUES(${image.key},${user.id},${image.mime},${image.size},'r2',${image.variantVersion})`,
        );
        const saved = await query(
          tx,
          sql`UPDATE media_uploads SET status='completed',media_key=${image.key} WHERE id=${id} AND status='processing' RETURNING id`,
        );
        if (!saved.length) throw conflict("Upload expired before processing finished.");
      });
    } catch (e) {
      if (final) await removeImage(final.key, "r2").catch(() => {});
      await app.db.execute(sql`UPDATE media_uploads SET status='failed' WHERE id=${id}`);
      throw e;
    } finally {
      await deleteObject(ticket.staging_key, "r2").catch(() => {});
    }
    return reply.data({ key: final.key, url: `/media/${final.key}` }, 201);
  });
  app.post("/media", async (request, reply) => {
    const user = requireViewer(request),
      file = await request.file();
    if (!file) throw badRequest("Choose an image.");
    const image = await putImage(await file.toBuffer(), "community");
    try {
      await app.db.execute(
        sql`INSERT INTO media(key,owner_id,mime,size,provider,variant_version) VALUES(${image.key},${user.id},${image.mime},${image.size},${image.provider},${image.variantVersion})`,
      );
    } catch (error) {
      await removeImage(image.key, image.provider);
      throw error;
    }
    return reply.data({ key: image.key, url: `/media/${image.key}` }, 201);
  });
  async function serveImage(request: FastifyRequest, reply: FastifyReply) {
    const key = originalImageKey((request.params as { "*": string })["*"]);
    const { size } = z
      .object({ size: z.enum(["thumb", "card", "detail"]).optional() })
      .parse(request.query);
    const image = await readableMedia(
      app.db,
      key,
      request.viewer?.id ?? "",
      !!request.viewer && config.admins.includes(request.viewer.email),
    );
    if (!image) throw notFound("That image is unavailable.");
    const useVariant = size && image.variant_version >= mediaVariantVersion;
    const servedKey = useVariant ? imageVariantKey(key, size) : key;
    if (image.provider === "r2" || image.provider === "s3") {
      const { settings } = await integrationSettings(app.db);
      reply.header("Cache-Control", "private,no-store").header("Referrer-Policy", "no-referrer");
      return reply.redirect(
        await signedDownload(servedKey, image.provider, settings.storage.downloadUrlSeconds),
      );
    }
    reply.header("Cache-Control", "private,no-store").header("X-Content-Type-Options", "nosniff");
    return reply
      .type(useVariant ? "image/webp" : image.mime)
      .send(await getImage(servedKey, image.provider));
  }
  app.get("/media/*", serveImage);
  app.get("/uploads/*", serveImage);
}
