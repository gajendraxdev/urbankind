import { z } from "zod";
import { discoveryPageSize } from "@urbankind/shared";
export const discoveryLimit = z.coerce
  .number()
  .int()
  .min(1)
  .max(discoveryPageSize.max)
  .default(discoveryPageSize.default);
export const discoveryPage = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: discoveryLimit,
});
