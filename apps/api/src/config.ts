import "@urbankind/db";
import { AppError } from "./errors.ts";

export const config = {
  production: process.env.NODE_ENV === "production",
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirect:
    process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:3000/backend/auth/google/callback",
  googleMapsKey: process.env.GOOGLE_MAPS_BROWSER_KEY ?? "",
  geocodingKey: process.env.GOOGLE_GEOCODING_API_KEY ?? "",
  openaiKey: process.env.OPENAI_API_KEY ?? "",
  openaiModel: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
  openaiBase: process.env.OPENAI_API_BASE_URL ?? "https://api.openai.com/v1",
  openaiModels: (process.env.OPENAI_ALLOWED_MODELS ?? "gpt-4.1-mini,gpt-4.1")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  emailKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "",
  devAuth: process.env.NODE_ENV !== "production" && process.env.DEV_AUTH === "true",
  admins: (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
};
export function unavailable(service: string): never {
  throw new AppError(
    503,
    "not_configured",
    `${service} is not configured yet. Please contact the platform administrator.`,
  );
}
export { safeReturnPath as safeNext } from "@urbankind/shared";
