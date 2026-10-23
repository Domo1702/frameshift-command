-- Additive search index. Original journal rows/checkpoints/preferences unchanged.
CREATE TABLE IF NOT EXISTS explorer_records (
  commander TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '', data TEXT NOT NULL,
  PRIMARY KEY(commander,kind,id)
);
CREATE INDEX IF NOT EXISTS explorer_system ON explorer_records(commander,system,kind);
CREATE INDEX IF NOT EXISTS explorer_history ON explorer_records(commander,kind,timestamp);
INSERT OR IGNORE INTO schema_version VALUES (2);
