import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { query, toIso } from "../domain.ts";
import { notFound } from "../errors.ts";
import { demoNamespace, demoSettingKey, preventDemoMutation } from "../services/demo-data.ts";

export async function demoRoutes(app: FastifyInstance) {
  app.addHook("preHandler", async (request) => preventDemoMutation(request));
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
    const [enabled] = await query(
      app.db,
      sql`SELECT 1 FROM platform_settings WHERE key=${demoSettingKey} AND value->'enabled'='true'::jsonb`,
    );
    if (!enabled) throw notFound("Demo examples are unavailable.");
    const parent =
      kind === "issue"
        ? sql`SELECT 1 FROM issues WHERE slug=${ref} AND demo AND slug LIKE ${demoNamespace + "%"} AND publication_status='published'`
        : sql`SELECT 1 FROM posts p JOIN organisations o ON o.id=p.org_id WHERE p.id::text=${ref} AND o.demo AND o.slug LIKE ${demoNamespace + "%"}`;
    if (!(await query(app.db, parent)).length) throw notFound("Demo discussion not found.");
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
