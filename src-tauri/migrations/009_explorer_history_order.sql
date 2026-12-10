-- J3 swaps the active and shadow tables and keeps their indexes attached.
-- Replace both old indexes regardless of which table currently owns each name.
DROP INDEX explorer_history;
DROP INDEX shadow_explorer_history;
CREATE INDEX explorer_history_order ON explorer_records(commander,kind,timestamp DESC,id ASC);
CREATE INDEX shadow_explorer_history_order ON shadow_explorer_records(commander,kind,timestamp DESC,id ASC);
