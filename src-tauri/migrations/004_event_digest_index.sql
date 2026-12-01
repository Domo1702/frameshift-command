-- Lets the import find an event already stored from another journal file (a copied journal counts once).
CREATE INDEX IF NOT EXISTS event_digest ON journal_events(digest);
