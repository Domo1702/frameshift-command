CREATE TABLE journal_files (
  id INTEGER PRIMARY KEY,
  scope TEXT NOT NULL,
  path TEXT NOT NULL,
  source TEXT NOT NULL,
  identity TEXT NOT NULL,
  phase INTEGER NOT NULL CHECK(phase IN (0, 1, 2)),
  position INTEGER NOT NULL DEFAULT 0,
  fingerprint TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  modified TEXT NOT NULL DEFAULT '',
  settled INTEGER NOT NULL DEFAULT 0,
  missing INTEGER NOT NULL DEFAULT 0,
  parser_revision INTEGER NOT NULL,
  commander TEXT,
  session TEXT,
  last_error TEXT,
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX journal_current_path ON journal_files(scope,path,phase) WHERE phase<>2;
CREATE INDEX journal_file_identity ON journal_files(scope,identity,phase);
CREATE INDEX journal_file_source ON journal_files(source,phase);

ALTER TABLE journal_events ADD COLUMN file_generation INTEGER REFERENCES journal_files(id);
CREATE UNIQUE INDEX journal_record_position ON journal_events(file_generation,position)
  WHERE file_generation IS NOT NULL;
ALTER TABLE journal_events ADD COLUMN reconciled INTEGER NOT NULL DEFAULT 0;

CREATE TABLE journal_staged_events (
  generation INTEGER NOT NULL REFERENCES journal_files(id),
  position INTEGER NOT NULL,
  digest TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  event TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY(generation,position)
) WITHOUT ROWID;

-- Preserve displaced provenance. Reducers consume only journal_events.
CREATE TABLE journal_retired_events (
  replacement INTEGER NOT NULL REFERENCES journal_files(id),
  generation INTEGER REFERENCES journal_files(id),
  source TEXT NOT NULL,
  position INTEGER NOT NULL,
  digest TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  event TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY(replacement,position,digest)
) WITHOUT ROWID;

ALTER TABLE diagnostics ADD COLUMN file_generation INTEGER REFERENCES journal_files(id);
CREATE UNIQUE INDEX journal_rejected_position ON diagnostics(file_generation,position)
  WHERE file_generation IS NOT NULL;

CREATE TABLE journal_index_state (epoch INTEGER NOT NULL);
INSERT INTO journal_index_state VALUES(0);

CREATE TABLE journal_legacy_sources (source TEXT PRIMARY KEY) WITHOUT ROWID;
INSERT INTO journal_legacy_sources SELECT source FROM checkpoints;
