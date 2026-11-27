ALTER TABLE "media" ADD COLUMN "retained" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "media" m SET "retained"=true WHERE EXISTS (SELECT 1 FROM "issues" i WHERE i.photo_url IN (m.key, '/uploads/' || m.key) OR i.after_photo_url IN (m.key, '/uploads/' || m.key));
