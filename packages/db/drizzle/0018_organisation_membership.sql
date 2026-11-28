CREATE TABLE organisation_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id bigint NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email=lower(email)),
  role text NOT NULL CHECK (role IN ('admin','member')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','revoked','expired')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
  decided_at timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX organisation_invitation_pending_idx ON organisation_invitations(org_id,email) WHERE status='pending';
--> statement-breakpoint
CREATE INDEX organisation_invitations_recipient_idx ON organisation_invitations(email,created_at DESC);
--> statement-breakpoint
CREATE INDEX organisation_invitations_org_recent_idx ON organisation_invitations(org_id,created_at DESC);
--> statement-breakpoint
CREATE TABLE organisation_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id bigint NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES profiles(user_id),
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by text
);
--> statement-breakpoint
CREATE UNIQUE INDEX organisation_join_request_pending_idx ON organisation_join_requests(org_id,user_id) WHERE status='pending';
--> statement-breakpoint
CREATE INDEX organisation_join_requests_applicant_idx ON organisation_join_requests(user_id,created_at DESC);
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN invitation_id uuid REFERENCES organisation_invitations(id) ON DELETE CASCADE;
