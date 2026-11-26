import { z } from "zod";

export const integrationSettingsSchema = z
  .object({
    ai: z
      .object({
        enabled: z.boolean(),
        model: z
          .string()
          .min(1)
          .max(100)
          .regex(/^[a-zA-Z0-9._:-]+$/),
        detail: z.enum(["auto", "low", "high"]),
        maxOutputTokens: z.number().int().min(400).max(3000),
      })
      .strict(),
    email: z.object({ provider: z.enum(["smtp", "resend", "disabled"]) }).strict(),
    storage: z
      .object({
        directUploads: z.boolean(),
        uploadUrlSeconds: z.number().int().min(60).max(300),
        downloadUrlSeconds: z.number().int().min(60).max(900),
      })
      .strict(),
  })
  .strict();
export type IntegrationSettings = z.infer<typeof integrationSettingsSchema>;
