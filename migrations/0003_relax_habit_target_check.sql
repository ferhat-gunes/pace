-- Relax habits.target CHECK constraint from > 0 to >= 0 to support at_most 0-target habits.
-- Cascade-safe inside D1 transaction-wrapped migrations where PRAGMA foreign_keys = OFF is ignored.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE habits_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) >= 1 AND length(name) <= 60),
  tracking TEXT NOT NULL CHECK (tracking IN ('check', 'quantity')),
  direction TEXT NOT NULL DEFAULT 'at_least' CHECK (direction IN ('at_least', 'at_most')),
  unit TEXT NOT NULL DEFAULT '' CHECK (length(unit) <= 20),
  target REAL NOT NULL DEFAULT 1 CHECK (target >= 0 AND target <= 1000000),
  schedule_type TEXT NOT NULL DEFAULT 'daily' CHECK (schedule_type IN ('daily', 'weekdays', 'weekly_quota')),
  schedule_days TEXT NOT NULL DEFAULT '[]',
  times_per_week INTEGER,
  reminder_time TEXT,
  start_date TEXT NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
  archived_at TEXT,
  progression_json TEXT,
  biriken_enabled INTEGER NOT NULL DEFAULT 0,
  biriken_cap_mult REAL NOT NULL DEFAULT 2,
  biriken_reset_at TEXT,
  template_habit_id TEXT,
  joined_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO habits_new (
  id, user_id, group_id, name, tracking, direction, unit, target,
  schedule_type, schedule_days, times_per_week, reminder_time, start_date,
  paused, archived_at, progression_json, biriken_enabled, biriken_cap_mult,
  biriken_reset_at, template_habit_id, joined_date, created_at, updated_at
)
SELECT
  id, user_id, group_id, name, tracking, direction, unit, target,
  schedule_type, schedule_days, times_per_week, reminder_time, start_date,
  paused, archived_at, progression_json, biriken_enabled, biriken_cap_mult,
  biriken_reset_at, template_habit_id, joined_date, created_at, updated_at
FROM habits;

CREATE TABLE habit_versions_backup AS SELECT * FROM habit_versions;
CREATE TABLE checkins_backup AS SELECT * FROM checkins;

DROP TABLE habits;
ALTER TABLE habits_new RENAME TO habits;

INSERT OR IGNORE INTO habit_versions SELECT * FROM habit_versions_backup;
INSERT OR IGNORE INTO checkins SELECT * FROM checkins_backup;

DROP TABLE habit_versions_backup;
DROP TABLE checkins_backup;

CREATE INDEX IF NOT EXISTS habits_user_active_idx ON habits(user_id, archived_at, created_at);
CREATE INDEX IF NOT EXISTS habits_group_idx ON habits(group_id, archived_at);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx ON users(username COLLATE NOCASE) WHERE username IS NOT NULL;
