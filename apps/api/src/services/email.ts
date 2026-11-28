import nodemailer from "nodemailer";
import type { IntegrationSettings } from "@urbankind/shared";
import { config, unavailable } from "../config.ts";
import { AppError } from "../errors.ts";
import { emailReady, smtpIsLocal } from "./integration-settings.ts";

export async function sendSignInCode(to: string, code: string, settings: IntegrationSettings) {
  return sendEmail(
    to,
    {
      subject: "Your UrbanKind sign-in code",
      text: `Your UrbanKind code is ${code}. It expires in 10 minutes. If you did not request it, ignore this message.`,
    },
    settings,
  );
}

export async function sendEmail(
  to: string,
  content: { subject: string; text: string },
  settings: IntegrationSettings,
  delivery?: { messageId: string; idempotencyKey: string },
) {
  if (!emailReady(settings)) unavailable("Email");
  const message = {
    from: config.emailFrom,
    to,
    ...content,
  };
  try {
    if (settings.email.provider === "smtp") {
      const transport = nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: config.smtpSecure,
        requireTLS: config.production || !smtpIsLocal(),
        auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPass } : undefined,
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 15000,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      try {
        const result = await transport.sendMail({
          ...message,
          ...(delivery ? { messageId: delivery.messageId } : {}),
          signal: AbortSignal.timeout(30000),
        });
        if (!result.accepted.includes(to) || result.rejected.length)
          throw new Error("Recipient rejected");
      } finally {
        transport.close();
      }
    } else {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: `Bearer ${config.emailKey}`,
          "Content-Type": "application/json",
          ...(delivery ? { "Idempotency-Key": delivery.idempotencyKey } : {}),
        },
        body: JSON.stringify({ ...message, to: [to] }),
      });
      if (!response.ok) throw new Error("Email delivery failed");
    }
  } catch {
    throw new AppError(
      502,
      "email_failed",
      "We could not send the email. Please try again shortly.",
    );
  }
}
