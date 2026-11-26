import type { FastifyInstance } from "fastify";
import { integrationSettingsSchema } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { config } from "../config.ts";
import { query } from "../domain.ts";
import { badRequest, conflict } from "../errors.ts";
import { requireAdmin } from "./access.ts";
import {
  integrationSettings,
  aiReady,
  emailReady,
  smtpReady,
} from "../services/integration-settings.ts";
import { objectStorageReady } from "../services/object-storage.ts";
import { storageProvider } from "../services/storage.ts";

export async function integrationRoutes(app: FastifyInstance) {
  app.get("/admin/integrations", async (request, reply) => {
    requireAdmin(request);
    const value = await integrationSettings(app.db);
    return reply.data({
      ...value,
      models: config.openaiModels,
      credentials: {
        openai: !!config.openaiKey,
        smtp: smtpReady(),
        resend: !!(config.emailKey && config.emailFrom),
        r2: objectStorageReady("r2"),
        storageProvider: storageProvider(),
        emailFrom: config.emailFrom,
      },
      available: { ai: aiReady(value.settings), email: emailReady(value.settings) },
    });
  });
  app.put("/admin/integrations", async (request, reply) => {
    const user = requireAdmin(request);
    const body = z
      .object({ settings: integrationSettingsSchema, revision: z.number().int().min(0) })
      .strict()
      .parse(request.body);
    if (!config.openaiModels.includes(body.settings.ai.model))
      throw badRequest("Choose a model allowed by the server configuration.");
    const [row] = await app.db.transaction(async (tx) => {
      const rows = await query<{ revision: number }>(
        tx,
        sql`
        INSERT INTO platform_settings(key,value,revision,updated_by) SELECT 'integrations',${JSON.stringify(body.settings)}::jsonb,1,${user.id} WHERE ${body.revision}=0
        ON CONFLICT(key) DO NOTHING RETURNING revision`,
      );
      if (!rows.length && body.revision > 0)
        rows.push(
          ...(await query<{ revision: number }>(
            tx,
            sql`
        UPDATE platform_settings SET value=${JSON.stringify(body.settings)}::jsonb,revision=revision+1,updated_by=${user.id},updated_at=now()
        WHERE key='integrations' AND revision=${body.revision} RETURNING revision`,
          )),
        );
      if (!rows.length)
        throw conflict("Settings changed in another session. Reload before saving.");
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'integrations.update','platform',${JSON.stringify(body.settings)})`,
      );
      return rows;
    });
    return reply.data({ saved: true, revision: row.revision });
  });
}
