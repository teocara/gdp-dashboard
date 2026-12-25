CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tz TEXT NOT NULL DEFAULT 'Europe/Rome',
  goal INTEGER NOT NULL DEFAULT 4,
  hour INTEGER NOT NULL DEFAULT 10,
  levels TEXT NOT NULL DEFAULT '{}',
  excluded TEXT NOT NULL DEFAULT '[]'
);
-- Invite codes and session tokens are stored only as SHA-256 hashes.
CREATE TABLE invites (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  used_at INTEGER
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE days (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  minutes INTEGER,
  PRIMARY KEY (user_id, date)
);
CREATE TABLE feelings (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  mood TEXT NOT NULL,
  entries TEXT NOT NULL,
  note TEXT NOT NULL,
  PRIMARY KEY (user_id, date)
);
CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL
);
CREATE INDEX push_subs_user ON push_subs(user_id);
CREATE TABLE reminders (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0,
  snooze_min INTEGER,
  snooze_sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);
