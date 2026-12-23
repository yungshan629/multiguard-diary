-- A recording waits here until its words are in the diary, then it is deleted.
CREATE TABLE voice_notes (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  file_key TEXT NOT NULL,
  mime TEXT NOT NULL,
  heard TEXT,                         -- transcript and suggested answers, JSON
  error TEXT,
  created_at TEXT NOT NULL
);
