export type FieldConstraints = {
  value: string;
  required?: boolean;
  checked?: boolean;
  type?: string;
  minLength?: number;
  maxLength?: number;
  min?: string | number;
  max?: string | number;
  badInput?: boolean;
  typeMismatch?: boolean;
  patternMismatch?: boolean;
  stepMismatch?: boolean;
  rangeUnderflow?: boolean;
  rangeOverflow?: boolean;
  valueMissing?: boolean;
  customError?: string;
  patternMessage?: string;
};

/** String-list inputs represent their nested entries; indexed link fields stay distinct. */
export function fieldMatchesPath(field: string, path: string) {
  return (
    !!field &&
    (path === field ||
      path.startsWith(field + ".") ||
      path.endsWith("." + field) ||
      path.includes("." + field + "."))
  );
}

/** Browser-independent wording, also checking restored and controlled values. */
export function fieldValidationMessage(field: FieldConstraints): string | null {
  if (field.customError) return field.customError;
  if (field.required && field.type === "checkbox" && !field.checked)
    return "Please select this option.";
  if (field.type === "radio" && field.valueMissing) return "Choose an option.";
  if (field.badInput)
    return field.type?.includes("date")
      ? "Enter a valid date and time."
      : field.type === "time"
        ? "Enter a valid time."
        : "Enter a valid number.";
  const value = field.type === "password" ? field.value : field.value.trim();
  if (field.required && (!value || field.valueMissing))
    return field.type === "file"
      ? "Choose a file."
      : field.type === "select-one"
        ? "Choose an option."
        : "This field is required.";
  if (!value) return null;
  if (field.typeMismatch)
    return field.type === "email"
      ? "Enter a valid email address."
      : "Enter a valid URL, such as https://example.com.";
  if (field.patternMismatch) return field.patternMessage ?? "Use the requested format.";
  if (field.minLength && value.length < field.minLength)
    return `Enter at least ${field.minLength} characters.`;
  if (field.maxLength !== undefined && field.maxLength >= 0 && field.value.length > field.maxLength)
    return `Use ${field.maxLength} characters or fewer.`;
  if (field.rangeUnderflow) return `Enter a value of ${field.min} or more.`;
  if (field.rangeOverflow) return `Enter a value of ${field.max} or less.`;
  if (field.stepMismatch) return "Enter a value that matches the allowed increment.";
  return null;
}

export function fieldLengthHint(min?: number, max?: number) {
  if (min && max !== undefined && max >= min)
    return `${min} to ${max.toLocaleString("en")} characters.`;
  if (min) return `At least ${min} characters.`;
  if (max !== undefined && max >= 0) return `Up to ${max.toLocaleString("en")} characters.`;
  return undefined;
}
