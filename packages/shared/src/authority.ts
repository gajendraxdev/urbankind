import { z } from "zod";
import { httpsUrl } from "./profiles.ts";
import { moderationNoteSchema } from "./community.ts";
export const authorityTypes = {
  local_authority: "Local authority",
  department: "Government department",
  public_agency: "Public agency",
  other: "Other public body",
} as const;
export const authorityApplicationSchema = z
  .object({
    expectedRevision: z.number().int().nonnegative(),
    subtype: z.enum(["local_authority", "department", "public_agency", "other"]),
    officialWebsite: httpsUrl,
    officialEmail: z.string().trim().email().max(254),
    phone: z.string().trim().min(5).max(40),
    services: z.string().trim().min(20).max(2000),
    communities: z
      .array(
        z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(100),
      )
      .min(1)
      .max(30)
      .transform((a) => [...new Set(a)]),
    categories: z
      .array(z.string().min(1).max(30))
      .min(1)
      .max(13)
      .transform((a) => [...new Set(a)]),
    evidenceNote: z.string().trim().min(30).max(4000),
  })
  .strict();
export const authorityActionSchema = z
  .object({
    action: z.enum(["progress", "completion", "verify", "reopen"]),
    expectedRevision: z.number().int().positive(),
    note: moderationNoteSchema,
    photo: z.string().max(200).optional(),
  })
  .strict();
export type AuthorityApplication = z.infer<typeof authorityApplicationSchema>;
