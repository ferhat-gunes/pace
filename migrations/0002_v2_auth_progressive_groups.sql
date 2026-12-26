-- PACE v2: Email OTP, 1-time username lock, progressive habits, Biriken pool, and shared group templates
PRAGMA foreign_keys = ON;

ALTER TABLE users ADD COLUMN username_changed_at TEXT;
ALTER TABLE users ADD COLUMN has_password INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS auth_otps (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('login', 'delete_account')),
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_otps_email_purpose_idx ON auth_otps(email, purpose, created_at DESC);

ALTER TABLE habits ADD COLUMN progression_json TEXT;
ALTER TABLE habits ADD COLUMN biriken_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE habits ADD COLUMN biriken_cap_mult REAL NOT NULL DEFAULT 2;
ALTER TABLE habits ADD COLUMN biriken_reset_at TEXT;
ALTER TABLE habits ADD COLUMN template_habit_id TEXT;
ALTER TABLE habits ADD COLUMN joined_date TEXT;
