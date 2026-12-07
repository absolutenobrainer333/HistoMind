CREATE TABLE IF NOT EXISTS review_attempts (
 id TEXT PRIMARY KEY NOT NULL,
 user_id TEXT NOT NULL,
 learner_code TEXT NOT NULL,
 character_id TEXT NOT NULL,
 bank_version TEXT NOT NULL,
 answers_json TEXT NOT NULL,
 results_json TEXT NOT NULL,
 correct INTEGER NOT NULL,
 total INTEGER NOT NULL,
 score10 REAL NOT NULL,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS review_attempts_user_idx ON review_attempts(user_id, character_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS review_attempts_character_idx ON review_attempts(character_id, bank_version);
