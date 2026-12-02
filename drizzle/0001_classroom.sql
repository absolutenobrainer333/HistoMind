CREATE TABLE classrooms (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 join_code TEXT NOT NULL UNIQUE,
 archived INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE class_members (
 class_id TEXT NOT NULL REFERENCES classrooms(id),
 user_id TEXT NOT NULL,
 learner_code TEXT NOT NULL,
 joined_at TEXT NOT NULL,
 PRIMARY KEY(class_id,user_id)
);
--> statement-breakpoint
CREATE TABLE assignments (
 id TEXT PRIMARY KEY NOT NULL,
 class_id TEXT NOT NULL REFERENCES classrooms(id),
 title TEXT NOT NULL,
 instructions TEXT NOT NULL,
 character_id TEXT NOT NULL,
 due_at TEXT,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE assignment_works (
 id TEXT PRIMARY KEY NOT NULL,
 assignment_id TEXT NOT NULL REFERENCES assignments(id),
 user_id TEXT NOT NULL,
 learner_code TEXT NOT NULL,
 initial TEXT NOT NULL,
 evidence TEXT NOT NULL,
 perspectives TEXT NOT NULL,
 conclusion TEXT NOT NULL,
 submitted_at TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 scores TEXT,
 feedback TEXT,
 graded_at TEXT,
 UNIQUE(assignment_id,user_id)
);
--> statement-breakpoint
CREATE INDEX assignments_class_idx ON assignments(class_id);
--> statement-breakpoint
CREATE INDEX members_user_idx ON class_members(user_id);
--> statement-breakpoint
CREATE INDEX works_assignment_idx ON assignment_works(assignment_id);
