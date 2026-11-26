CREATE TABLE "audit_logs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_id" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"detail" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cities" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"region" text NOT NULL,
	"country" text DEFAULT 'IN' NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "image_jobs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "image_jobs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"issue_id" bigint NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp DEFAULT now() NOT NULL,
	"locked_at" timestamp,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media" (
	"key" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"provider" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "notifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"href" text NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organisation_members" (
	"org_id" bigint NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	CONSTRAINT "organisation_members_org_id_user_id_pk" PRIMARY KEY("org_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "posts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"org_id" bigint NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"photo_url" text,
	"city_slug" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resolution_verifications" (
	"issue_id" bigint NOT NULL,
	"user_id" text NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "resolution_verifications_issue_id_user_id_pk" PRIMARY KEY("issue_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "city_slug" text DEFAULT 'pune' NOT NULL;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "analysis_status" text DEFAULT 'not_requested' NOT NULL;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "analysis" jsonb;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "completion_note" text;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "completed_by" text;--> statement-breakpoint
ALTER TABLE "login_codes" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "missions" ADD COLUMN "city_slug" text DEFAULT 'pune' NOT NULL;--> statement-breakpoint
ALTER TABLE "missions" ADD COLUMN "status" text DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "missions" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "city_slug" text DEFAULT 'pune' NOT NULL;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "owner_id" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "verification_status" text DEFAULT 'unverified' NOT NULL;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "registration_number" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "verification_note" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "city_slug" text DEFAULT 'pune' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "role" text DEFAULT 'citizen' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "interests" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "onboarded" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "image_jobs" ADD CONSTRAINT "image_jobs_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_members" ADD CONSTRAINT "organisation_members_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolution_verifications" ADD CONSTRAINT "resolution_verifications_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "image_jobs_claim_idx" ON "image_jobs" USING btree ("status","available_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contributions_user_campaign_unique" ON "contributions" USING btree ("user_id","campaign_id");
--> statement-breakpoint
INSERT INTO cities(slug,name,region,country,lat,lng,timezone) VALUES
('pune','Pune','Maharashtra','IN',18.5204,73.8567,'Asia/Kolkata'),
('mumbai','Mumbai','Maharashtra','IN',19.076,72.8777,'Asia/Kolkata'),
('bengaluru','Bengaluru','Karnataka','IN',12.9716,77.5946,'Asia/Kolkata'),
('delhi','Delhi','Delhi','IN',28.6139,77.209,'Asia/Kolkata'),
('hyderabad','Hyderabad','Telangana','IN',17.385,78.4867,'Asia/Kolkata'),
('chennai','Chennai','Tamil Nadu','IN',13.0827,80.2707,'Asia/Kolkata'),
('kolkata','Kolkata','West Bengal','IN',22.5726,88.3639,'Asia/Kolkata'),
('ahmedabad','Ahmedabad','Gujarat','IN',23.0225,72.5714,'Asia/Kolkata') ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE organisations SET demo=true,verified=false,verification_status='demo' WHERE slug IN ('greenpath-trust','access-pune','jal-seva') AND owner_id IS NULL;
--> statement-breakpoint
UPDATE issues SET demo=true WHERE slug IN ('saras-baug-litter','fc-road-pothole','hadapsar-water','paud-road-dark','shivaji-ramp','camp-market-waste') AND reporter_id IS NULL;
--> statement-breakpoint
UPDATE missions SET demo=true WHERE slug IN ('saras-baug-restoration','shivaji-access-walk');
--> statement-breakpoint
INSERT INTO media(key,owner_id,mime,size,provider) SELECT photo_url,reporter_id,CASE WHEN photo_url LIKE '%.png' THEN 'image/png' WHEN photo_url LIKE '%.webp' THEN 'image/webp' ELSE 'image/jpeg' END,0,'local' FROM issues WHERE reporter_id IS NOT NULL AND photo_url NOT LIKE '/%' ON CONFLICT DO NOTHING;
