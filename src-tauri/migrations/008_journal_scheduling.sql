-- Zero keeps pre-J3 provenance and the compatibility importer readable.
ALTER TABLE journal_events ADD COLUMN origin INTEGER NOT NULL DEFAULT 0;
CREATE TABLE journal_projection_work (
  id INTEGER PRIMARY KEY CHECK(id=1),
  revision INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  controls INTEGER NOT NULL DEFAULT 0
);
INSERT INTO journal_projection_work(id) VALUES(1);
CREATE TABLE journal_projection_replacements (
  generation INTEGER PRIMARY KEY REFERENCES journal_files(id),
  source TEXT NOT NULL
);

-- A complete second projection. The scheduler fills this slot in short
-- transactions and exchanges table names in one metadata-only transaction.
CREATE TABLE shadow_projection (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
CREATE TABLE shadow_projection_parts (
  commander TEXT NOT NULL, part TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY(commander,part,key)
) WITHOUT ROWID;
CREATE TABLE shadow_explorer_records (
  commander TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '', data TEXT NOT NULL,
  PRIMARY KEY(commander,kind,id)
);
CREATE INDEX shadow_explorer_system ON shadow_explorer_records(commander,system,kind);
CREATE INDEX shadow_explorer_history ON shadow_explorer_records(commander,kind,timestamp);
CREATE TABLE shadow_powerplay_activity (
  commander TEXT NOT NULL, id TEXT NOT NULL, timestamp TEXT NOT NULL,
  session TEXT NOT NULL, system TEXT NOT NULL, event TEXT NOT NULL, power TEXT NOT NULL,
  data TEXT NOT NULL, PRIMARY KEY(commander,id)
);
CREATE INDEX shadow_powerplay_activity_time ON shadow_powerplay_activity(commander,timestamp,id);
CREATE INDEX shadow_powerplay_activity_filters ON shadow_powerplay_activity(commander,power,event,system,session,timestamp);
CREATE TABLE shadow_powerplay_systems (
  commander TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, observed TEXT NOT NULL,
  power TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY(commander,id)
);
CREATE INDEX shadow_powerplay_system_filters ON shadow_powerplay_systems(commander,power,state,name);
