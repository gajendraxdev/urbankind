export type ReportSuggestion = { title: string; category: string; severity: string };
export type SuggestionInput = ReportSuggestion & { summary: string };
export function suggestionChanges(
  before: SuggestionInput,
  current: SuggestionInput,
  result: ReportSuggestion,
) {
  if (before.summary !== current.summary) return null;
  return {
    ...(before.title === current.title && !current.title ? { title: result.title } : {}),
    ...(before.category === current.category ? { category: result.category } : {}),
    ...(before.severity === current.severity ? { severity: result.severity } : {}),
  };
}
export async function requestReportSuggestion(
  text: string,
  request: (text: string, signal: AbortSignal) => Promise<ReportSuggestion>,
  signal: AbortSignal,
  timeoutMs = 10000,
) {
  const controller = new AbortController();
  let rejectAbort: (reason: unknown) => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const cancel = () => {
    const error = new DOMException("Suggestion cancelled.", "AbortError");
    controller.abort(error);
    rejectAbort(error);
  };
  const timer = setTimeout(() => {
    const error = new Error("The suggestion took too long. You can keep writing or try again.");
    controller.abort(error);
    rejectAbort(error);
  }, timeoutMs);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    if (signal.aborted) cancel();
    return await Promise.race([
      signal.aborted ? aborted : request(text, controller.signal),
      aborted,
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
