ALTER TABLE media ADD COLUMN variant_version integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX media_variant_backfill_idx ON media (key) WHERE variant_version = 0 AND NOT deleting;
