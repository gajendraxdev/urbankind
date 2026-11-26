import type { Database } from "@urbankind/db";
import { integrationSettingsSchema, type IntegrationSettings } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import { config } from "../config.ts";
import { query } from "../domain.ts";

export function defaultIntegrationSettings(): IntegrationSettings {
  return {
    ai: { enabled: true, model: config.openaiModel, detail: "auto", maxOutputTokens: 1200 },
    email: {
      provider:
        process.env.EMAIL_PROVIDER === "resend"
          ? "resend"
          : process.env.EMAIL_PROVIDER === "disabled"
            ? "disabled"
            : "smtp",
    },
    storage: { directUploads: true, uploadUrlSeconds: 120, downloadUrlSeconds: 300 },
  };
}
export async function integrationSettings(db: Database) {
  const [row] = await query<{ value: unknown; revision: number }>(
    db,
    sql`SELECT value,revision FROM platform_settings WHERE key='integrations'`,
  );
  return {
    settings: integrationSettingsSchema.parse(row?.value ?? defaultIntegrationSettings()),
    revision: row?.revision ?? 0,
  };
}
export function aiReady(settings: IntegrationSettings) {
  return (
    settings.ai.enabled && !!config.openaiKey && config.openaiModels.includes(settings.ai.model)
  );
}
export function smtpIsLocal() {
  return ["localhost", "127.0.0.1", "::1"].includes(config.smtpHost);
}
export function smtpReady() {
  return (
    !!config.smtpHost &&
    Number.isInteger(config.smtpPort) &&
    config.smtpPort > 0 &&
    config.smtpPort <= 65535 &&
    !!config.emailFrom &&
    ((!!config.smtpUser && !!config.smtpPass) || (!config.production && smtpIsLocal()))
  );
}
export function emailReady(settings: IntegrationSettings) {
  return settings.email.provider === "smtp"
    ? smtpReady()
    : settings.email.provider === "resend" && !!(config.emailKey && config.emailFrom);
}
