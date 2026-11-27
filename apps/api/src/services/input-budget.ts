import { AppError } from "../errors.ts";

// Reject collection/depth amplification before any per-field schema validation.
// Upload bytes use the multipart limit instead of walking Buffer objects.
export function enforceInputBudget(input: unknown) {
  let remaining = 2000;
  function visit(value: unknown, depth: number): void {
    if (--remaining < 0 || depth > 12)
      throw new AppError(413, "input_limit", "This request is too complex. Reduce its size.");
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      if (value.length > 100)
        throw new AppError(413, "input_limit", "Too many items in this request.");
      for (const item of value) visit(item, depth + 1);
    } else {
      const keys = Object.keys(value);
      if (keys.length > 100)
        throw new AppError(413, "input_limit", "Too many fields in this request.");
      for (const key of keys) visit((value as Record<string, unknown>)[key], depth + 1);
    }
  }
  visit(input, 0);
}
