CREATE TABLE daily_logs (
  date TEXT PRIMARY KEY,              -- YYYY-MM-DD, owner's local date
  weight_kg REAL,
  meals TEXT NOT NULL DEFAULT '[]',   -- [{food_id,name,g,kcal100}], kcal100 frozen at save time
  kcal REAL,                          -- NULL = not recorded, 0 = ate nothing
  note TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);
CREATE TABLE foods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kcal100 REAL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  file_key TEXT NOT NULL,
  mime TEXT NOT NULL,
  observation TEXT,                   -- validated model output, JSON
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX photos_date ON photos(date);
CREATE TABLE lab_reports (
  id TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL UNIQUE,
  file_key TEXT,
  mime TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft','confirmed')),
  report_date TEXT,
  clinic TEXT NOT NULL DEFAULT '',
  raw_extraction TEXT,                -- what the model read, kept for error analysis
  error TEXT,
  created_at TEXT NOT NULL,
  confirmed_at TEXT
);
CREATE TABLE lab_results (
  report_id TEXT NOT NULL REFERENCES lab_reports(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  qualifier TEXT NOT NULL DEFAULT '',
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  ref_low REAL,
  ref_high REAL,
  value_si REAL,                      -- NULL when the unit is not recognised
  unit_si TEXT,
  ref_low_si REAL,
  ref_high_si REAL,
  PRIMARY KEY (report_id, position)
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  metric TEXT NOT NULL,
  onset TEXT NOT NULL,
  raised_on TEXT NOT NULL,
  detail TEXT NOT NULL,
  UNIQUE (metric, onset)
);
CREATE TABLE login_failures (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX login_failures_ip ON login_failures(ip, at);
CREATE TABLE file_chunks (            -- used only when no R2 bucket is bound
  key TEXT NOT NULL,
  seq INTEGER NOT NULL,
  data TEXT NOT NULL,                 -- base64
  PRIMARY KEY (key, seq)
);
