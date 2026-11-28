import type { ReportMapPage } from "@urbankind/shared";

/** A pending or failed refresh retains the last successful pins, including a valid empty result. */
export function mapResults(
  bootstrap: ReportMapPage,
  request: string | null,
  result: { request: string; data: ReportMapPage } | null,
) {
  return {
    data: result?.data ?? bootstrap,
    refreshing: request !== null && result?.request !== request,
  };
}
