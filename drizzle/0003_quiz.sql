ALTER TABLE assignments ADD COLUMN quiz_json TEXT;
--> statement-breakpoint
CREATE TABLE quiz_attempts (
 id TEXT PRIMARY KEY NOT NULL,
 assignment_id TEXT NOT NULL REFERENCES assignments(id),
 user_id TEXT NOT NULL,
 learner_code TEXT NOT NULL,
 answers_json TEXT NOT NULL,
 score INTEGER NOT NULL,
 total INTEGER NOT NULL,
 late INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'submitted',
 revision INTEGER NOT NULL DEFAULT 1,
 submitted_at TEXT NOT NULL,
 UNIQUE(assignment_id,user_id)
);
--> statement-breakpoint
CREATE INDEX quiz_attempts_assignment_idx ON quiz_attempts(assignment_id);
