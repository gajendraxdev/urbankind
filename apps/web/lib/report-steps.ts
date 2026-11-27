import { categories, severities, validCoordinates } from "@urbankind/shared";

export const reportSteps = ["Photo", "Location", "Details"] as const;
export type ReportStepInput = {
  photo: boolean;
  processingPhoto: boolean;
  photoError: string;
  lat: number;
  lng: number;
  address: string;
  neighbourhood: string;
  locationConfirmed: boolean;
  title: string;
  summary: string;
  category: string;
  severity: string;
};
export function reportStepError(step: number, input: ReportStepInput): string | null {
  if (step === 0) {
    if (input.processingPhoto) return "Wait for your photo to finish processing.";
    if (input.photoError) return "Choose another photo or discard the failed replacement.";
    if (!input.photo) return "Add a clear photo of the issue to continue.";
  }
  if (step === 1) {
    if (!validCoordinates(input.lat, input.lng)) return "Choose a valid location on the map.";
    if (input.neighbourhood.trim().length < 2) return "Add the neighbourhood name.";
    if (input.address.trim().length < 4)
      return "Add a street or landmark so others can find the issue.";
    if (input.address.length > 120 || input.neighbourhood.length > 60)
      return "Shorten the street or neighbourhood details before continuing.";
    if (!input.locationConfirmed) return "Confirm that the map pin shows the issue’s location.";
  }
  if (step === 2) {
    if (input.summary.trim().length < 20)
      return "Describe what you noticed in at least 20 characters.";
    if (input.title.trim().length < 8) return "Give your report a title of at least 8 characters.";
    if (input.summary.length > 600 || input.title.length > 90)
      return "Keep the title under 90 characters and the description under 600 characters.";
    if (!categories.includes(input.category as (typeof categories)[number]))
      return "Choose a report category.";
    if (!severities.includes(input.severity as (typeof severities)[number]))
      return "Choose a severity.";
  }
  return null;
}
