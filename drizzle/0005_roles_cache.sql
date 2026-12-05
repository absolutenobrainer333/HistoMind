ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS answer_cache (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 character_id TEXT NOT NULL,
 stage_id TEXT NOT NULL,
 revision TEXT NOT NULL,
 question TEXT NOT NULL,
 tokens TEXT NOT NULL,
 answer_json TEXT NOT NULL,
 hits INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS answer_cache_scope_idx ON answer_cache(character_id, stage_id, revision, id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tts_cache (
 key TEXT PRIMARY KEY NOT NULL,
 audio BLOB NOT NULL,
 created_at TEXT NOT NULL,
 used_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tts_cache_used_idx ON tts_cache(used_at);
