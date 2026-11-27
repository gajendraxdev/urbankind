import { draftPhoto } from "./draft-store";

export type ReportDraft = {
  lat: number;
  lng: number;
  title: string;
  summary: string;
  category: string;
  severity: string;
  neighbourhood: string;
  address: string;
};
export async function saveReportDraft(draft: ReportDraft, photo: Blob) {
  await draftPhoto("report", photo);
  sessionStorage.setItem("uk-report-draft", JSON.stringify(draft));
}
