CREATE TABLE IF NOT EXISTS powerplay_activity (
 commander TEXT NOT NULL, id TEXT NOT NULL, timestamp TEXT NOT NULL,
 session TEXT NOT NULL, system TEXT NOT NULL, event TEXT NOT NULL, power TEXT NOT NULL,
 data TEXT NOT NULL, PRIMARY KEY(commander,id)
);
CREATE INDEX IF NOT EXISTS powerplay_activity_time ON powerplay_activity(commander,timestamp,id);
CREATE INDEX IF NOT EXISTS powerplay_activity_filters ON powerplay_activity(commander,power,event,system,session,timestamp);
CREATE TABLE IF NOT EXISTS powerplay_systems (
 commander TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,observed TEXT NOT NULL,
 power TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(commander,id)
);
CREATE INDEX IF NOT EXISTS powerplay_system_filters ON powerplay_systems(commander,power,state,name);
