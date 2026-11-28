CREATE INDEX "issues_org_discovery_idx" ON "issues" (
  "org_id", ("status" NOT IN ('verified_resolved','duplicate','rejected')) DESC,
  "created_at" DESC, "id" DESC
) WHERE "publication_status"='published';
--> statement-breakpoint
CREATE INDEX "missions_org_starts_idx" ON "missions" ("org_id", "starts_at", "id");
