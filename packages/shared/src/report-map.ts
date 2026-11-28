/** Public pin/preview data. Full report evidence is loaded only on its detail page. */
export type ReportMapPoint = {
  slug: string;
  title: string;
  category: string;
  categoryLabel: string;
  severity: string;
  status: string;
  statusLabel: string;
  neighbourhood: string;
  lat: number;
  lng: number;
  photo: string | null;
  city: string;
  publicationStatus: "pending" | "review" | "published" | "rejected";
};

export type ReportMapBounds = { south: number; west: number; north: number; east: number };
export type ReportMapPage = {
  issues: ReportMapPoint[];
  total: number;
  limit: number;
  truncated: boolean;
  bounds: ReportMapBounds | null;
};
