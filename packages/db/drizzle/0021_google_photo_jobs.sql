CREATE TABLE "google_photo_jobs" (
  "user_id" text PRIMARY KEY REFERENCES "profiles"("user_id") ON DELETE CASCADE,
  "picture_url" text NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "lease" uuid,
  "locked_at" timestamptz,
  "available_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "google_photo_jobs_claim_idx" ON "google_photo_jobs" ("status", "available_at");
