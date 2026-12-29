CREATE TABLE observations(
 id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, commodity TEXT NOT NULL, place TEXT NOT NULL,
 source TEXT NOT NULL, observed INTEGER NOT NULL, retrieved INTEGER NOT NULL,
 payload TEXT NOT NULL, previous TEXT,
 UNIQUE(owner,commodity,place,source,observed)
);
CREATE INDEX timeline ON observations(owner,commodity,observed);
CREATE INDEX expiry ON observations(owner,observed);
CREATE TABLE usage(owner TEXT PRIMARY KEY,bytes INTEGER NOT NULL);
CREATE TRIGGER record_bytes AFTER INSERT ON observations BEGIN
 INSERT INTO usage VALUES(new.owner,length(CAST(new.payload AS BLOB)))
 ON CONFLICT(owner) DO UPDATE SET bytes=bytes+excluded.bytes;
END;
CREATE TRIGGER remove_bytes AFTER DELETE ON observations BEGIN
 UPDATE usage SET bytes=bytes-length(CAST(old.payload AS BLOB)) WHERE owner=old.owner;
END;
PRAGMA user_version=1;
