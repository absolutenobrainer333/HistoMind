CREATE TABLE submissions (
  user_id TEXT NOT NULL,
  character_id TEXT NOT NULL,
  learner_code TEXT NOT NULL,
  initial TEXT NOT NULL,
  evidence TEXT NOT NULL,
  perspectives TEXT NOT NULL,
  conclusion TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, character_id)
);
--> statement-breakpoint
CREATE TABLE usage_limits (
  user_id TEXT NOT NULL,
  bucket TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, bucket)
);
