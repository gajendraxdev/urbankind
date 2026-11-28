import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query, toIso } from "../domain.ts";
import { demoSettingKey } from "../services/demo-data.ts";
import { discussionTarget } from "../services/discussions.ts";

export async function demoRoutes(app: FastifyInstance) {
  app.get("/demo/status", async (_request, reply) => {
    const [setting] = await query<{ enabled: boolean }>(
      app.db,
      sql`SELECT value->'enabled'='true'::jsonb AS enabled FROM platform_settings WHERE key=${demoSettingKey}`,
    );
    return reply.data({ enabled: setting?.enabled === true });
  });
  app.get("/demo/discussions/:kind/:ref", async (request, reply) => {
    const { kind, ref } = z
      .object({ kind: z.enum(["issue", "post"]), ref: z.string().max(100) })
      .parse(request.params);
    // Compatibility for old links; new pages use the ordinary discussion UI.
    await discussionTarget(app.db, kind, ref, request.viewer);
    const comments = await query<{
      body: string;
      display_name: string;
      avatar_key: string;
      public_id: string | null;
      created_at: Date;
    }>(
      app.db,
      sql`SELECT c.body,p.display_name,p.avatar_key,CASE WHEN p.visibility='public' THEN p.public_id::text ELSE NULL END AS public_id,c.created_at FROM discussion_comments c JOIN discussion_threads t ON t.id=c.thread_id JOIN profiles p ON p.user_id=c.author_id WHERE t.kind=${kind} AND t.ref=${ref} AND c.state='visible' ORDER BY c.id LIMIT 20`,
    );
    return reply.data({
      comments: comments.map((c) => ({
        body: c.body,
        name: c.display_name,
        avatarUrl: c.avatar_key ? `/media/${c.avatar_key}` : null,
        profile: c.public_id ? `/people/${c.public_id}` : null,
        createdAt: toIso(c.created_at),
      })),
    });
  });
}
