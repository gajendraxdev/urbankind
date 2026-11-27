ALTER TABLE profiles ADD COLUMN discussion_notifications boolean NOT NULL DEFAULT true;
--> statement-breakpoint
CREATE TABLE discussion_threads (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('issue','post','mission')),
  ref text NOT NULL,
  issue_id bigint REFERENCES issues(id) ON DELETE CASCADE,
  post_id bigint REFERENCES posts(id) ON DELETE CASCADE,
  mission_id bigint REFERENCES missions(id) ON DELETE CASCADE,
  locked boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  UNIQUE(kind,ref),
  CHECK ((kind='issue' AND issue_id IS NOT NULL AND post_id IS NULL AND mission_id IS NULL) OR (kind='post' AND post_id IS NOT NULL AND issue_id IS NULL AND mission_id IS NULL) OR (kind='mission' AND mission_id IS NOT NULL AND issue_id IS NULL AND post_id IS NULL))
);
--> statement-breakpoint
CREATE TABLE discussion_comments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  thread_id bigint NOT NULL REFERENCES discussion_threads(id) ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES profiles(user_id),
  parent_id bigint,
  body text NOT NULL CHECK (length(body) BETWEEN 2 AND 2000),
  state text NOT NULL DEFAULT 'visible' CHECK (state IN ('visible','removed','hidden')),
  pinned boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  UNIQUE(id,thread_id),
  FOREIGN KEY(parent_id,thread_id) REFERENCES discussion_comments(id,thread_id),
  CHECK (parent_id IS NULL OR parent_id<>id),
  CHECK (NOT pinned OR parent_id IS NULL)
);
--> statement-breakpoint
CREATE INDEX discussion_comments_page_idx ON discussion_comments(thread_id,parent_id,id);
--> statement-breakpoint
CREATE INDEX discussion_comments_rate_idx ON discussion_comments(author_id,created_at);
--> statement-breakpoint
CREATE TABLE community_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES profiles(user_id),
  target_kind text NOT NULL CHECK(target_kind IN ('comment','profile_link','organisation_link')),
  target_ref text NOT NULL,
  comment_id bigint REFERENCES discussion_comments(id),
  link_id uuid,
  snapshot text NOT NULL,
  dedup_key text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),
  revision integer NOT NULL DEFAULT 1,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(reporter_id,target_kind,target_ref,dedup_key)
);
--> statement-breakpoint
CREATE INDEX community_reports_queue_idx ON community_reports(status,id);
--> statement-breakpoint
CREATE INDEX community_reports_rate_idx ON community_reports(reporter_id,created_at);
--> statement-breakpoint
CREATE TABLE blocked_community_links (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target_kind text NOT NULL CHECK(target_kind IN ('profile_link','organisation_link')),
  target_ref text NOT NULL,
  url text NOT NULL,
  url_hash text NOT NULL,
  reason text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(target_kind,target_ref,url_hash)
);
