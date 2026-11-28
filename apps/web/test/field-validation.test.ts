import test from "node:test";
import assert from "node:assert/strict";
import {
  fieldValidationMessage as message,
  fieldLengthHint,
  fieldMatchesPath,
} from "../lib/field-validation.ts";

test("nested list errors identify the shared input without confusing indexed links", () => {
  assert.equal(fieldMatchesPath("skills", "details.skills.2"), true);
  assert.equal(fieldMatchesPath("languages", "details.languages.0"), true);
  assert.equal(fieldMatchesPath("links.1.url", "details.links.1.url"), true);
  assert.equal(fieldMatchesPath("links.1.url", "details.links.11.url"), false);
  assert.equal(fieldMatchesPath("links.1.url", "details.links.0.url"), false);
  assert.equal(fieldMatchesPath("name", "display_name"), false);
  assert.equal(fieldMatchesPath("", "details.bio"), false);
});

test("verification requirements remain visible and trimmed text must meet the minimum", () => {
  assert.equal(fieldLengthHint(10, 1000), "10 to 1,000 characters.");
  assert.equal(
    message({ value: "checked", required: true, minLength: 10 }),
    "Enter at least 10 characters.",
  );
  assert.equal(
    message({ value: "    checked    ", required: true, minLength: 10 }),
    "Enter at least 10 characters.",
  );
  assert.equal(
    message({ value: "I reviewed the after photo.", required: true, minLength: 10 }),
    null,
  );
});
test("required, optional and restored field values use the same constraints", () => {
  assert.equal(message({ value: "   ", required: true }), "This field is required.");
  assert.equal(message({ value: "", minLength: 20 }), null);
  assert.equal(message({ value: "a".repeat(601), maxLength: 600 }), "Use 600 characters or fewer.");
  assert.equal(message({ value: "", required: true, type: "file" }), "Choose a file.");
  assert.equal(message({ value: "", required: true, type: "select-one" }), "Choose an option.");
});
test("email, URL, code and numeric errors have field-specific wording", () => {
  assert.equal(
    message({ value: "bad", type: "email", typeMismatch: true }),
    "Enter a valid email address.",
  );
  assert.equal(
    message({ value: "123", patternMismatch: true, patternMessage: "Enter all six digits." }),
    "Enter all six digits.",
  );
  assert.equal(
    message({ value: "50", type: "number", min: 100, rangeUnderflow: true }),
    "Enter a value of 100 or more.",
  );
  assert.equal(
    message({ value: "301", type: "number", max: 300, rangeOverflow: true }),
    "Enter a value of 300 or less.",
  );
  assert.equal(message({ value: "abc", badInput: true }), "Enter a valid number.");
  assert.equal(
    message({ value: "1.5", stepMismatch: true }),
    "Enter a value that matches the allowed increment.",
  );
});
test("checkbox confirmations, radio groups and provider upload errors remain distinct", () => {
  assert.equal(
    message({ value: "on", type: "checkbox", required: true, checked: false }),
    "Please select this option.",
  );
  assert.equal(
    message({ value: "one", type: "radio", required: true, checked: false, valueMissing: false }),
    null,
  );
  assert.equal(message({ value: "one", type: "radio", valueMissing: true }), "Choose an option.");
  assert.equal(
    message({ value: "photo.jpg", customError: "Choose another photo." }),
    "Choose another photo.",
  );
});
