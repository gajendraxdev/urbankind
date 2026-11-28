ALTER TABLE "profiles" ADD COLUMN "notification_emails" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "kind" text DEFAULT 'activity' NOT NULL;
--> statement-breakpoint
CREATE INDEX "notifications_unread_owner_idx" ON "notifications" ("user_id","id") WHERE NOT "read";
--> statement-breakpoint
CREATE INDEX "notifications_owner_recent_idx" ON "notifications" ("user_id","created_at" DESC,"id" DESC);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
  "notification_id" bigint PRIMARY KEY REFERENCES "notifications"("id") ON DELETE CASCADE,
  "status" text DEFAULT 'pending' NOT NULL CHECK ("status" IN ('pending','processing','sent','failed','skipped')),
  "attempts" integer DEFAULT 0 NOT NULL,
  "available_at" timestamp with time zone DEFAULT now() NOT NULL,
  "lease" uuid,
  "locked_at" timestamp with time zone,
  "sent_at" timestamp with time zone,
  "error" text
);
--> statement-breakpoint
CREATE INDEX "notification_deliveries_claim_idx" ON "notification_deliveries" ("status","available_at");
--> statement-breakpoint
CREATE FUNCTION queue_notification_email() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind <> 'discussion' AND EXISTS (
    SELECT 1 FROM profiles WHERE user_id=NEW.user_id AND notification_emails
  ) THEN
    INSERT INTO notification_deliveries(notification_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER notifications_email_insert AFTER INSERT ON "notifications"
FOR EACH ROW EXECUTE FUNCTION queue_notification_email();
