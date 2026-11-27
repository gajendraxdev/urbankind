import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { createDb, databaseUrl, sessions, type Database } from "@urbankind/db";
import { and, eq, gt } from "drizzle-orm";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { mkdirSync } from "node:fs";
import { ZodError } from "zod";
import { config } from "./config.ts";
import { AppError, zodDetails } from "./errors.ts";
import { hashCode } from "./modules/auth.ts";
import { uploadRoot } from "./paths.ts";
import { registerRoutes } from "./routes.ts";
import { enforceInputBudget } from "./services/input-budget.ts";

export type Viewer = { id: string; email: string; name: string };

declare module "fastify" {
  interface FastifyInstance {
    db: Database;
  }
  interface FastifyRequest {
    viewer: Viewer | null;
  }
  interface FastifyReply {
    data(payload: unknown, status?: number): FastifyReply;
  }
}

export function buildApp(options: { database?: Database; logger?: boolean } = {}) {
  mkdirSync(uploadRoot, { recursive: true });

  const app = Fastify({
    // Nginx/Next connect over loopback. Trust only those hops so rate limits
    // use the actual client without accepting forwarded headers from strangers.
    trustProxy: ["127.0.0.1", "::1"],
    logger:
      options.logger === false
        ? false
        : { redact: ["req.headers.cookie", "req.headers.authorization"] },
    bodyLimit: 6_000_000,
  });
  const db = options.database ?? createDb(databaseUrl());
  app.decorate("db", db);
  app.decorateRequest("viewer", null);
  app.decorateReply("data", function (this: FastifyReply, payload: unknown, status = 200) {
    this.status(status);
    return this.send({ ok: true, data: payload });
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: "validation",
          message: "Check the fields and try again.",
          details: zodDetails(error),
        },
      });
    }
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      });
    }
    const status =
      error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 500;
    if (status >= 400 && status < 500) {
      return reply.status(status).send({
        ok: false,
        error: {
          code: "request_error",
          message:
            status === 413
              ? "Choose an image smaller than 5 MB."
              : "The request could not be accepted.",
        },
      });
    }
    request.log.error(error);
    return reply.status(500).send({
      ok: false,
      error: { code: "internal", message: "Something went wrong. Try again." },
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      ok: false,
      error: { code: "not_found", message: "That route is not part of UrbanKind." },
    });
  });

  return { app, ready: wire(app) };
}

async function wire(app: ReturnType<typeof Fastify>) {
  await app.register(cors, {
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 5_000_000, files: 1 } });
  app.addHook("preValidation", async (request: FastifyRequest) => {
    if (!request.isMultipart()) enforceInputBudget(request.body);
  });

  const windows = new Map<string, { count: number; until: number }>();
  app.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      if (request.headers.origin && request.headers.origin !== config.webOrigin) {
        return reply.status(403).send({
          ok: false,
          error: { code: "origin", message: "This request came from an untrusted origin." },
        });
      }
      const auth =
        request.url.startsWith("/auth/request") || request.url.startsWith("/auth/verify");
      const key = `${request.ip}:${auth ? "auth" : "write"}`;
      const now = Date.now();
      if (windows.size > 10000)
        for (const [key, value] of windows) if (value.until < now) windows.delete(key);
      const window = windows.get(key);
      if (!window || window.until < now) windows.set(key, { count: 1, until: now + 60000 });
      else if (++window.count > (auth ? 10 : 60))
        return reply
          .status(429)
          .header("Retry-After", "60")
          .send({
            ok: false,
            error: {
              code: "rate_limit",
              message: "Too many requests. Please try again in a minute.",
            },
          });
    }
    const token = request.cookies.uk_session;
    request.viewer = null;
    if (!token) return;
    const found = await app.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.token, hashCode(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);
    const row = found[0];
    if (!row) return;
    request.viewer = { id: row.userId, email: row.email, name: row.name };
  });

  await registerRoutes(app);
  return app;
}
