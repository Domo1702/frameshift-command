PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);
INSERT OR IGNORE INTO schema_version VALUES (1);
CREATE TABLE IF NOT EXISTS journal_events (
  source TEXT NOT NULL, position INTEGER NOT NULL, digest TEXT NOT NULL,
  timestamp TEXT NOT NULL, event TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY(source,position,digest)
);
CREATE INDEX IF NOT EXISTS event_time ON journal_events(timestamp, source, position);
CREATE INDEX IF NOT EXISTS event_type ON journal_events(event);
CREATE TABLE IF NOT EXISTS checkpoints (source TEXT PRIMARY KEY, position INTEGER NOT NULL, prefix TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS commander_profiles (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projection (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS saved_builds (id TEXT PRIMARY KEY, commander TEXT NOT NULL, data TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS external_cache (key TEXT PRIMARY KEY, provider TEXT NOT NULL, retrieved TEXT NOT NULL, expires TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS diagnostics (id INTEGER PRIMARY KEY, source TEXT NOT NULL, position INTEGER, message TEXT NOT NULL, created TEXT NOT NULL);
