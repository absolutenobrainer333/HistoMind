CREATE TABLE content_packages (
 character_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL DEFAULT 1,
 draft_json TEXT NOT NULL,
 published_json TEXT,
 published_revision INTEGER,
 actor_id TEXT NOT NULL,
 action TEXT NOT NULL,
 review_note TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL
);
CREATE TABLE content_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 character_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 draft_json TEXT NOT NULL,
 published_revision INTEGER,
 actor_id TEXT NOT NULL,
 action TEXT NOT NULL,
 review_note TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX content_history_character ON content_history(character_id,id);
CREATE TRIGGER content_created AFTER INSERT ON content_packages BEGIN
 INSERT INTO content_history(character_id,revision,draft_json,published_revision,actor_id,action,review_note,created_at)
 VALUES(NEW.character_id,NEW.revision,NEW.draft_json,NEW.published_revision,NEW.actor_id,NEW.action,NEW.review_note,NEW.updated_at);
END;
CREATE TRIGGER content_changed AFTER UPDATE ON content_packages BEGIN
 INSERT INTO content_history(character_id,revision,draft_json,published_revision,actor_id,action,review_note,created_at)
 VALUES(NEW.character_id,NEW.revision,NEW.draft_json,NEW.published_revision,NEW.actor_id,NEW.action,NEW.review_note,NEW.updated_at);
END;
