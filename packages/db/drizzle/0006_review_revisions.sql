
ALTER TABLE "resolution_verifications" ADD COLUMN "round" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "resolution_verifications" DROP CONSTRAINT "resolution_verifications_issue_id_user_id_pk";--> statement-breakpoint

ALTER TABLE "resolution_verifications" ADD CONSTRAINT "resolution_verifications_issue_id_user_id_round_pk" PRIMARY KEY("issue_id","user_id","round");--> statement-breakpoint

ALTER TABLE "issues" ADD COLUMN "resolution_round" integer DEFAULT 1 NOT NULL;--> statement-breakpoint

ALTER TABLE "organisations" ADD COLUMN "profile_revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint

ALTER TABLE "organisations" ADD COLUMN "review_revision" integer DEFAULT 0 NOT NULL;