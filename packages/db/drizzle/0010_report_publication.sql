ALTER TABLE "issues" ADD COLUMN "publication_status" text NOT NULL DEFAULT 'published';
--> statement-breakpoint
ALTER TABLE "issues" ALTER COLUMN "publication_status" SET DEFAULT 'pending';
--> statement-breakpoint
ALTER TABLE "issues" ADD CONSTRAINT "issues_publication_status_check" CHECK (publication_status IN ('pending','review','published','rejected'));
--> statement-breakpoint
UPDATE "issues" SET publication_status='rejected' WHERE status='rejected';
--> statement-breakpoint
UPDATE "issues" SET publication_status='review' WHERE publication_status='published' AND NOT demo AND (analysis->>'relevant'='false' OR analysis->>'containsPersonalData'='true');
