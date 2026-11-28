CREATE TABLE organisation_support_settings (
  org_id bigint PRIMARY KEY REFERENCES organisations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  message text NOT NULL DEFAULT '',
  revision integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE donation_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES profiles(user_id),
  org_id bigint NOT NULL REFERENCES organisations(id),
  mission_id bigint REFERENCES missions(id),
  campaign_id bigint REFERENCES campaigns(id),
  kind text NOT NULL CHECK(kind IN ('organisation','mission','campaign')),
  target_slug text NOT NULL,
  target_title text NOT NULL,
  organisation_name text NOT NULL,
  donor_name text NOT NULL,
  amount_inr integer NOT NULL CHECK(amount_inr BETWEEN 100 AND 50000),
  currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'),
  mode text NOT NULL DEFAULT 'mock' CHECK(mode='mock'),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','succeeded','failed','cancelled')),
  request_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
  completed_at timestamptz,
  CHECK((kind='organisation' AND mission_id IS NULL AND campaign_id IS NULL) OR (kind='mission' AND mission_id IS NOT NULL AND campaign_id IS NULL) OR (kind='campaign' AND mission_id IS NOT NULL AND campaign_id IS NOT NULL)),
  UNIQUE(user_id,request_key)
);
--> statement-breakpoint
CREATE INDEX donation_orders_user_recent_idx ON donation_orders(user_id,created_at DESC,id DESC);
--> statement-breakpoint
CREATE INDEX donation_orders_org_recent_idx ON donation_orders(org_id,created_at DESC,id DESC);
--> statement-breakpoint
CREATE INDEX donation_orders_campaign_success_idx ON donation_orders(campaign_id) WHERE status='succeeded';
