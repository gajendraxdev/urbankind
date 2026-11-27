CREATE TABLE authority_profiles (
 org_id bigint PRIMARY KEY REFERENCES organisations(id) ON DELETE CASCADE,
 subtype text NOT NULL CHECK(subtype IN ('local_authority','department','public_agency','other')),
 official_website text NOT NULL, official_email text NOT NULL, phone text NOT NULL,
 services text NOT NULL, communities jsonb NOT NULL, categories jsonb NOT NULL,
 evidence_note text NOT NULL, review_note text,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 revision integer NOT NULL DEFAULT 1, identity_revision integer NOT NULL,
 reviewed_at timestamp, submitted_at timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX authority_profiles_review_idx ON authority_profiles(status,org_id);
--> statement-breakpoint
CREATE TABLE authority_assignments (
 id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
 issue_id bigint NOT NULL UNIQUE REFERENCES issues(id) ON DELETE CASCADE,
 org_id bigint NOT NULL REFERENCES authority_profiles(org_id),
 assignee_id text NOT NULL REFERENCES profiles(user_id),
 status text NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned','in_progress','resolution_submitted','closed','reopened')),
 revision integer NOT NULL DEFAULT 1, round integer NOT NULL DEFAULT 1,
 completed_by text REFERENCES profiles(user_id), created_at timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX authority_assignments_team_idx ON authority_assignments(org_id,assignee_id,id);
--> statement-breakpoint
CREATE TABLE authority_updates (
 id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
 assignment_id bigint NOT NULL REFERENCES authority_assignments(id) ON DELETE CASCADE,
 actor_id text NOT NULL REFERENCES profiles(user_id),
 kind text NOT NULL CHECK(kind IN ('assignment','progress','completion','verify','reopen')),
 body text NOT NULL, photo_key text REFERENCES media(key), created_at timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX authority_updates_assignment_idx ON authority_updates(assignment_id,id);
--> statement-breakpoint
CREATE TABLE authority_verifications (
 assignment_id bigint NOT NULL REFERENCES authority_assignments(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES profiles(user_id), round integer NOT NULL,
 note text NOT NULL, created_at timestamp NOT NULL DEFAULT now(),
 PRIMARY KEY(assignment_id,user_id,round)
);
