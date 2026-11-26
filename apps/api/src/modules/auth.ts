import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import {
  createHash,
  createPublicKey,
  randomBytes,
  randomInt,
  timingSafeEqual,
  verify,
} from "node:crypto";
import { z } from "zod";
import { postSignInDestination } from "@urbankind/shared";
import { config, safeNext, unavailable } from "../config.ts";
import { query } from "../domain.ts";
import { AppError, badRequest, unauthorized } from "../errors.ts";
import { sendSignInCode } from "../services/email.ts";
import { integrationSettings, emailReady } from "../services/integration-settings.ts";
import { requireViewer } from "./access.ts";

const emailSchema = z
  .string()
  .trim()
  .email()
  .max(160)
  .transform((v) => v.toLowerCase());
export const hashCode = (value: string) => createHash("sha256").update(value).digest("hex");
const cookieOptions = () => ({
  httpOnly: true,
  secure: config.production,
  sameSite: "lax" as const,
  path: "/",
});
async function session(app: FastifyInstance, reply: FastifyReply, email: string, name?: string) {
  const token = randomBytes(32).toString("hex");
  const user = await app.db.transaction(async (tx) => {
    await tx.execute(
      sql`INSERT INTO profiles(user_id,display_name) VALUES(${email},${name || email.split("@")[0]}) ON CONFLICT DO NOTHING`,
    );
    const [profile] = await query<{ display_name: string; onboarded: boolean }>(
      tx,
      sql`SELECT * FROM profiles WHERE user_id=${email}`,
    );
    await tx.execute(
      sql`INSERT INTO sessions(token,user_id,email,name,expires_at) VALUES(${hashCode(token)},${email},${email},${profile.display_name},${new Date(Date.now() + 14 * 86400000).toISOString()})`,
    );
    return profile;
  });
  reply.setCookie("uk_session", token, { ...cookieOptions(), maxAge: 14 * 86400 });
  return {
    name: user.display_name,
    onboarded: user.onboarded,
    admin: config.admins.includes(email),
  };
}
export async function authRoutes(app: FastifyInstance) {
  app.get("/auth/options", async (_req, reply) =>
    reply.data({
      google: Boolean(config.googleClientId && config.googleSecret),
      email: emailReady((await integrationSettings(app.db)).settings),
      development: config.devAuth,
    }),
  );
  app.post("/auth/request", async (request, reply) => {
    const { email } = z.object({ email: emailSchema }).parse(request.body);
    const { settings } = await integrationSettings(app.db);
    const deliver = emailReady(settings);
    if (!deliver && !config.devAuth) unavailable("Email sign-in");
    const code = String(randomInt(0, 1000000)).padStart(6, "0");
    const digest = hashCode(`${email}:${code}`);
    const requested = await query(
      app.db,
      sql`INSERT INTO login_codes(email,code,expires_at,attempts) VALUES(${email},${digest},${new Date(Date.now() + 600000).toISOString()},0)
      ON CONFLICT(email) DO UPDATE SET code=excluded.code,expires_at=excluded.expires_at,attempts=0 WHERE login_codes.expires_at < now()+interval '9 minutes' RETURNING email`,
    );
    if (!requested.length)
      throw new AppError(
        429,
        "code_cooldown",
        "Please wait a minute before requesting another code.",
      );
    if (deliver) {
      try {
        await sendSignInCode(email, code, settings);
      } catch (error) {
        await app.db.execute(sql`DELETE FROM login_codes WHERE email=${email} AND code=${digest}`);
        throw error;
      }
    }
    return reply.data({
      sent: true,
      development: !deliver && config.devAuth,
      devCode: !deliver && config.devAuth ? code : undefined,
    });
  });
  app.post("/auth/verify", async (request, reply) => {
    const { email, code, next } = z
      .object({
        email: emailSchema,
        code: z.string().regex(/^\d{6}$/),
        next: z.string().max(2048).optional(),
      })
      .parse(request.body);
    // Increment before comparing. A single conditional DELETE consumes a successful code once.
    const [row] = await query<{ code: string }>(
      app.db,
      sql`UPDATE login_codes SET attempts=attempts+1 WHERE email=${email} AND expires_at>now() AND attempts<5 RETURNING code`,
    );
    const digest = hashCode(`${email}:${code}`);
    if (
      !row ||
      row.code.length !== digest.length ||
      !timingSafeEqual(Buffer.from(row.code), Buffer.from(digest))
    )
      throw unauthorized("Incorrect or expired code. Request a new one after five attempts.");
    const consumed = await query(
      app.db,
      sql`DELETE FROM login_codes WHERE email=${email} AND code=${digest} RETURNING email`,
    );
    if (!consumed.length) throw unauthorized("That code has already been used.");
    const user = await session(app, reply, email);
    return reply.data({ user, redirectTo: postSignInDestination(user, next) });
  });
  app.post("/auth/sign-out", async (request, reply) => {
    if (request.cookies.uk_session)
      await app.db.execute(
        sql`DELETE FROM sessions WHERE token=${hashCode(request.cookies.uk_session)}`,
      );
    reply.clearCookie("uk_session", cookieOptions());
    return reply.data({ signedOut: true });
  });
  app.get("/me", async (request, reply) => {
    if (!request.viewer) return reply.data({ user: null });
    const [p] = await query(app.db, sql`SELECT * FROM profiles WHERE user_id=${request.viewer.id}`);
    const orgs = await query(
      app.db,
      sql`SELECT o.slug,o.name,m.role FROM organisation_members m JOIN organisations o ON o.id=m.org_id WHERE m.user_id=${request.viewer.id}`,
    );
    return reply.data({
      user: {
        id: request.viewer.id,
        email: request.viewer.email,
        name: p?.display_name ?? request.viewer.name,
        neighbourhood: p?.neighbourhood,
        city: p?.city_slug ?? "pune",
        role: p?.role ?? "citizen",
        interests: p?.interests ?? "",
        onboarded: p?.onboarded ?? false,
        admin: config.admins.includes(request.viewer.email),
        organisations: orgs,
      },
    });
  });
  app.patch("/me", async (request, reply) => {
    const user = requireViewer(request);
    const body = z
      .object({
        name: z.string().trim().min(2).max(80),
        city: z.string().min(2).max(80),
        neighbourhood: z.string().trim().max(80).default(""),
        interests: z.string().max(200).default(""),
        role: z.enum(["citizen", "volunteer", "organisation"]).default("citizen"),
      })
      .parse(request.body);
    const [city] = await query(app.db, sql`SELECT slug FROM cities WHERE slug=${body.city}`);
    if (!city) throw badRequest("Choose a location for your profile.");
    await app.db.execute(
      sql`UPDATE profiles SET display_name=${body.name},city_slug=${body.city},neighbourhood=${body.neighbourhood},interests=${body.interests},role=${body.role},onboarded=true WHERE user_id=${user.id}`,
    );
    await app.db.execute(sql`UPDATE sessions SET name=${body.name} WHERE user_id=${user.id}`);
    return reply.data({ saved: true });
  });
  app.get("/auth/google", async (request, reply) => {
    if (!config.googleClientId || !config.googleSecret) unavailable("Google sign-in");
    const state = randomBytes(24).toString("hex"),
      nonce = randomBytes(24).toString("hex"),
      verifier = randomBytes(32).toString("base64url");
    const next = safeNext((request.query as { next?: string }).next, "");
    reply.setCookie("uk_oauth", JSON.stringify({ state, nonce, verifier, next }), {
      ...cookieOptions(),
      maxAge: 600,
    });
    const params = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: config.googleRedirect,
      response_type: "code",
      scope: "openid email profile",
      state,
      nonce,
      code_challenge: Buffer.from(createHash("sha256").update(verifier).digest()).toString(
        "base64url",
      ),
      code_challenge_method: "S256",
    });
    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  });
  app.get("/auth/google/callback", async (request, reply) => {
    try {
      const q = z.object({ code: z.string(), state: z.string() }).parse(request.query);
      const saved = z
        .object({ state: z.string(), nonce: z.string(), verifier: z.string(), next: z.string() })
        .parse(JSON.parse(request.cookies.uk_oauth ?? "{}"));
      reply.clearCookie("uk_oauth", cookieOptions());
      if (q.state !== saved.state) throw unauthorized("Invalid sign-in state.");
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        body: new URLSearchParams({
          code: q.code,
          client_id: config.googleClientId,
          client_secret: config.googleSecret,
          redirect_uri: config.googleRedirect,
          grant_type: "authorization_code",
          code_verifier: saved.verifier,
        }),
      });
      if (!tokenResponse.ok) throw unauthorized();
      const tokens = (await tokenResponse.json()) as { id_token: string };
      const [header, payload, signature] = tokens.id_token.split(".");
      const h = JSON.parse(Buffer.from(header, "base64url").toString());
      const keyResponse = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
        signal: AbortSignal.timeout(10000),
      });
      if (!keyResponse.ok) throw unauthorized();
      const keys = (await keyResponse.json()) as {
        keys: ({ kid: string } & import("node:crypto").JsonWebKey)[];
      };
      const jwk = keys.keys.find((k) => k.kid === h.kid);
      if (!jwk || h.alg !== "RS256") throw unauthorized();
      if (
        !verify(
          "RSA-SHA256",
          Buffer.from(`${header}.${payload}`),
          createPublicKey({ key: jwk, format: "jwk" }),
          Buffer.from(signature, "base64url"),
        )
      )
        throw unauthorized();
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
      if (
        !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) ||
        claims.aud !== config.googleClientId ||
        claims.exp <= Date.now() / 1000 ||
        claims.nonce !== saved.nonce ||
        claims.email_verified !== true
      )
        throw unauthorized();
      const email = emailSchema.parse(claims.email);
      const user = await session(
        app,
        reply,
        email,
        typeof claims.name === "string" ? claims.name.slice(0, 80) : undefined,
      );
      return reply.redirect(`${config.webOrigin}${postSignInDestination(user, saved.next)}`);
    } catch {
      reply.clearCookie("uk_oauth", cookieOptions());
      return reply.redirect(`${config.webOrigin}/login?error=google`);
    }
  });
}
