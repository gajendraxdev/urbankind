import { externalLinksSchema } from "@urbankind/shared";

export function listFromText(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function linksFromForm(form: FormData) {
  const result = externalLinksSchema.safeParse(JSON.parse(String(form.get("links") ?? "[]")));
  if (!result.success) {
    const issue = result.error.issues[0];
    const label = typeof issue.path[0] === "number" ? `Link ${issue.path[0] + 1}: ` : "";
    throw new Error(label + issue.message);
  }
  return result.data;
}
