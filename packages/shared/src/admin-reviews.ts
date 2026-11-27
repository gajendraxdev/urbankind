export type OrganisationReview = {
  id: number;
  slug: string;
  name: string;
  city: string;
  verification_status: string;
  registration_number: string;
  website: string | null;
  verification_note: string;
  review_revision: number;
};

export type OrganisationReviewPage = {
  organisations: OrganisationReview[];
  total: number;
  nextCursor: number | null;
};
