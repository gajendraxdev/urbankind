import test from "node:test";
import assert from "node:assert/strict";
import { reportStepError, type ReportStepInput } from "../lib/report-steps.ts";
const complete: ReportStepInput = {
  photo: true,
  processingPhoto: false,
  photoError: "",
  lat: 12.97,
  lng: 77.59,
  address: "Community park entrance",
  neighbourhood: "Central",
  locationConfirmed: true,
  title: "Litter blocking the park entrance",
  summary: "Bags of litter are making the park entrance difficult to use.",
  category: "waste",
  severity: "medium",
};
test("all completed reporting steps are valid", () => {
  for (const step of [0, 1, 2]) assert.equal(reportStepError(step, complete), null);
});
test("photo processing and failed replacements cannot be bypassed", () => {
  for (const change of [
    { photo: false },
    { processingPhoto: true },
    { photoError: "Invalid image" },
  ])
    assert.ok(reportStepError(0, { ...complete, ...change }));
});
test("restored locations must be checked again and invalid geography cannot advance", () => {
  for (const change of [
    { locationConfirmed: false },
    { lat: NaN },
    { lat: 91 },
    { lng: 181 },
    { address: "x" },
    { neighbourhood: "" },
    { address: "x".repeat(121) },
  ])
    assert.ok(reportStepError(1, { ...complete, ...change }));
});
test("hidden details cannot bypass validation at final submission", () => {
  for (const change of [
    { title: "Short" },
    { summary: "Too short" },
    { category: "unknown" },
    { severity: "unknown" },
    { summary: "x".repeat(601) },
  ])
    assert.ok(reportStepError(2, { ...complete, ...change }));
});
