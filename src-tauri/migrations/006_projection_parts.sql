-- The projection in parts (finding 12): one row per commander field, and one row per entry of the large maps
-- (surface bodies, known systems, explorer systems, organics and sales), so a save writes only what changed.
-- `key` is empty for a whole field. The `projection` row keeps the top-level fields, marked "format": 2.
CREATE TABLE IF NOT EXISTS projection_parts (
  commander TEXT NOT NULL,
  part TEXT NOT NULL,
  key TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (commander, part, key)
) WITHOUT ROWID;
