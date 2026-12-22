CREATE TABLE IF NOT EXISTS task (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,   -- without AUTOINCREMENT, SQLite can reuse a deleted id
  title     TEXT    NOT NULL,                    -- length is checked in TaskInput
  completed BOOLEAN NOT NULL DEFAULT FALSE
);
