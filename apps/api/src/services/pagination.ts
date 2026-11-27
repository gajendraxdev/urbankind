import { z } from "zod";
export const discoveryPage = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});
