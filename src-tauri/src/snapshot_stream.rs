//! Transport-only diffs. Persisted journal/history state is never pruned.
use crate::shared::Shared;
use crate::state::{Commander, GalaxyState};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;

pub fn tracker_snapshot(
    state: &crate::state::GalaxyState,
    id: &str,
    demo: bool,
    connection: Value,
) -> Value {
    let mut commanders = Map::new();
    if let Some(c) = state.commanders.get(id) {
        // Navigation needs current Status and specimens, never the exploration ledger.
        commanders.insert(
            id.into(),
            json!({"id":c.id,"name":c.name,"system":c.system,
            "companion":{"Status":c.companion.status.as_ref()},
            "explorer":{"organics":c.explorer.organics,"active_sample":c.explorer.active_sample}}),
        );
    }
    json!({"state":{"commanders":commanders,"active":state.active,"events_processed":state.events_processed},"demo":demo,"connection":connection})
}

pub fn difference(before: &Value, after: &Value) -> Option<Value> {
    if before == after {
        return None;
    }
    if let (Some(old), Some(new)) = (before.as_object(), after.as_object()) {
        let mut fields = Map::new();
        for (key, value) in new {
            if let Some(change) = old.get(key).map_or_else(
                || Some(json!({"value":value})),
                |previous| difference(previous, value),
            ) {
                fields.insert(key.clone(), change);
            }
        }
        for key in old.keys().filter(|key| !new.contains_key(*key)) {
            fields.insert(key.clone(), json!({"remove":true}));
        }
        Some(json!({"fields":fields}))
    } else {
        Some(json!({"value":after}))
    }
}

/// The large maps of one commander as last published, held (not just their addresses) so "same allocation" means
/// "unchanged": a freed allocation's address could be reused by a changed map.
#[derive(Clone)]
struct Published {
    combat_intel: Shared<crate::combat_intel::CombatIntel>,
    surface_bodies: Shared<BTreeMap<String, Shared<crate::surface_body::SurfaceBody>>>,
    known_systems: Shared<BTreeMap<String, crate::current_system::KnownSystem>>,
    systems: Shared<BTreeMap<String, crate::explorer_records::ExplorerSystem>>,
    organics: Shared<BTreeMap<String, crate::explorer_records::Organic>>,
    sales: Shared<BTreeMap<String, crate::explorer_records::Sale>>,
}
impl Published {
    fn fresh() -> Self {
        Self {
            combat_intel: Shared::default(),
            surface_bodies: Shared::default(),
            known_systems: Shared::default(),
            systems: Shared::default(),
            organics: Shared::default(),
            sales: Shared::default(),
        }
    }
    fn of(c: &Commander) -> Self {
        Self {
            combat_intel: c.operations.combat_intel.clone(),
            surface_bodies: c.surface_bodies.clone(),
            known_systems: c.known_systems.clone(),
            systems: c.explorer.systems.clone(),
            organics: c.explorer.organics.clone(),
            sales: c.explorer.sales.clone(),
        }
    }
}

#[derive(Default)]
pub struct SnapshotStream {
    pub current: Option<Value>,
    pub revision: u64,
    published: BTreeMap<String, Published>,
}
impl SnapshotStream {
    pub fn update(&mut self, next: Value) -> Option<Value> {
        let frame = if let Some(before) = &self.current {
            let patch = difference(before, &next)?;
            json!({"revision":self.revision+1,"base_revision":self.revision,"patch":patch})
        } else {
            json!({"revision":self.revision+1,"snapshot":next})
        };
        self.revision += 1;
        self.current = Some(next);
        Some(frame)
    }
    /// Publishes the state as the screens see it (`{"state", "demo", "connection"}`), the same frames `update` would
    /// produce, without serialising or comparing the large maps that did not change: an unchanged map is moved over from
    /// the previous snapshot, and surface bodies are compared body by body.
    pub fn publish(&mut self, state: &GalaxyState, demo: bool, connection: Value) -> Option<Value> {
        let Some(mut before) = self.current.take() else {
            let next = json!({"state":state,"demo":demo,"connection":connection});
            self.published = state
                .commanders
                .iter()
                .map(|(id, c)| (id.clone(), Published::of(c)))
                .collect();
            return self.update(next);
        };
        // The new snapshot without the large maps; they are filled in below, reusing what is unchanged.
        let mut commanders = Map::new();
        for (id, c) in &state.commanders {
            let mut light = c.clone();
            light.operations.combat_intel = Shared::default();
            light.surface_bodies = Shared::default();
            light.known_systems = Shared::default();
            light.explorer.systems = Shared::default();
            light.explorer.organics = Shared::default();
            light.explorer.sales = Shared::default();
            let mut value = serde_json::to_value(&light).unwrap_or(Value::Null);
            for path in SHARED_PATHS {
                take(&mut value, path);
            }
            commanders.insert(id.clone(), value);
        }
        let mut next = json!({"state":{"commanders":commanders,"active":state.active,"mode":state.mode,
            "events_processed":state.events_processed,"last_source":state.last_source},"demo":demo,"connection":connection});
        // Compare everything except the large maps of commanders present before and now.
        let mut previous_parts = BTreeMap::new();
        for id in state.commanders.keys() {
            if let Some(old) = before["state"]["commanders"].get_mut(id) {
                let parts: Vec<Value> = SHARED_PATHS.iter().map(|path| take(old, path)).collect();
                previous_parts.insert(id.clone(), parts);
            }
        }
        let mut patch = difference(&before, &next);
        for (id, c) in &state.commanders {
            let target = &mut next["state"]["commanders"][id];
            let Some(mut old_parts) = previous_parts.remove(id) else {
                // A commander new to the stream: its whole record is in the patch already; add its maps to it.
                let full = serde_json::to_value(c).unwrap_or(Value::Null);
                for path in SHARED_PATHS {
                    put(target, path, get(&full, path).clone());
                }
                set_patch(
                    &mut patch,
                    &["state", "commanders", id],
                    json!({"value":target}),
                );
                continue;
            };
            // Nothing cached means nothing can be reused: fresh maps are never the same allocation.
            let old = self
                .published
                .get(id)
                .cloned()
                .unwrap_or_else(Published::fresh);
            let now = Published::of(c);
            let mut map = |i: usize, current: Option<Value>| {
                let previous = std::mem::take(&mut old_parts[i]);
                let path = SHARED_PATHS[i];
                let current = match current {
                    None => previous,
                    Some(current) => {
                        if let Some(change) = difference(&previous, &current) {
                            set_patch(
                                &mut patch,
                                &[&["state", "commanders", id.as_str()], path].concat(),
                                change,
                            );
                        }
                        current
                    }
                };
                put(target, path, current);
            };
            map(1, changed(&old.known_systems, &now.known_systems));
            map(2, changed(&old.systems, &now.systems));
            map(3, changed(&old.organics, &now.organics));
            map(4, changed(&old.sales, &now.sales));
            map(5, changed(&old.combat_intel, &now.combat_intel));
            // Surface bodies: unchanged bodies are moved over, changed ones serialised and compared.
            let previous = std::mem::take(&mut old_parts[0]);
            let bodies = if Shared::same(&old.surface_bodies, &now.surface_bodies) {
                previous
            } else {
                let mut previous = match previous {
                    Value::Object(map) => map,
                    _ => Map::new(),
                };
                let mut bodies = Map::new();
                let mut changes = Map::new();
                for (key, body) in now.surface_bodies.iter() {
                    let kept = old
                        .surface_bodies
                        .get(key)
                        .filter(|b| Shared::same(b, body))
                        .and_then(|_| previous.remove(key));
                    let value = match kept {
                        Some(value) => value,
                        None => {
                            let value = json!(&**body);
                            let change = match previous.remove(key) {
                                Some(old_value) => difference(&old_value, &value),
                                None => Some(json!({"value":value})),
                            };
                            if let Some(change) = change {
                                changes.insert(key.clone(), change);
                            }
                            value
                        }
                    };
                    bodies.insert(key.clone(), value);
                }
                for key in previous.keys() {
                    changes.insert(key.clone(), json!({"remove":true}));
                }
                if !changes.is_empty() {
                    set_patch(
                        &mut patch,
                        &["state", "commanders", id, "surface_bodies"],
                        json!({"fields":changes}),
                    );
                }
                Value::Object(bodies)
            };
            put(target, SHARED_PATHS[0], bodies);
        }
        self.published = state
            .commanders
            .iter()
            .map(|(id, c)| (id.clone(), Published::of(c)))
            .collect();
        let frame = patch.map(
            |patch| json!({"revision":self.revision+1,"base_revision":self.revision,"patch":patch}),
        );
        if frame.is_some() {
            self.revision += 1;
        }
        self.current = Some(next);
        frame
    }
    /// Publishes a change of the connection alone, such as import progress. It reads only the connection: `publish`
    /// serialises and compares every commander, which takes hundreds of milliseconds on a long history. Returns none
    /// when nothing changed or no snapshot has been published yet.
    pub fn publish_connection(&mut self, connection: Value) -> Option<Value> {
        let published = self.current.as_mut()?.get_mut("connection")?;
        let change = difference(published, &connection)?;
        *published = connection;
        let base = self.revision;
        self.revision += 1;
        Some(json!({"revision":self.revision,"base_revision":base,
            "patch":{"fields":{"connection":change}}}))
    }
    pub fn snapshot(&self) -> Option<Value> {
        self.current.as_ref().map(|v| {
            let mut full = v.clone();
            full["stream_revision"] = json!(self.revision);
            full
        })
    }
}

/// Where the large shared maps sit in a commander's JSON.
const SHARED_PATHS: [&[&str]; 6] = [
    &["surface_bodies"],
    &["known_systems"],
    &["explorer", "systems"],
    &["explorer", "organics"],
    &["explorer", "sales"],
    &["operations", "combat_intel"],
];
/// Takes the value at `path` out of `value`, leaving the key absent.
/// A shared map's JSON when it may have changed (another allocation than before), or none when it certainly has not.
fn changed<T: serde::Serialize>(was: &Shared<T>, is: &Shared<T>) -> Option<Value> {
    (!Shared::same(was, is)).then(|| json!(**is))
}
fn take(value: &mut Value, path: &[&str]) -> Value {
    let (last, parents) = path.split_last().expect("non-empty path");
    let mut node = value;
    for key in parents {
        match node.get_mut(*key) {
            Some(child) => node = child,
            None => return Value::Null,
        }
    }
    node.as_object_mut()
        .and_then(|o| o.remove(*last))
        .unwrap_or(Value::Null)
}
fn get<'a>(value: &'a Value, path: &[&str]) -> &'a Value {
    path.iter().fold(value, |node, key| &node[*key])
}
fn put(value: &mut Value, path: &[&str], part: Value) {
    let node = path.iter().fold(value, |node, key| &mut node[*key]);
    *node = part;
}
/// Adds `change` at `path` to a patch, creating the `{"fields": …}` levels on the way.
fn set_patch(patch: &mut Option<Value>, path: &[&str], change: Value) {
    let mut node = patch.get_or_insert_with(|| json!({"fields":{}}));
    for key in path {
        if node.get("fields").is_none() {
            // A whole-value replacement above already carries the new data.
            return;
        }
        node = node["fields"]
            .as_object_mut()
            .expect("patch fields")
            .entry(key.to_string())
            .or_insert_with(|| json!({"fields":{}}));
    }
    *node = change;
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tracker_keeps_live_navigation_and_samples_without_carrying_history_or_other_commanders() {
        let mut state = crate::state::GalaxyState::default();
        let mut c = crate::state::Commander {
            system: Some(crate::current_system::CurrentSystem {
                star_system: Some("Synthetic".into()),
                ..Default::default()
            }),
            ..crate::state::Commander::fixture("QA")
        };
        c.companion.status = Some(crate::companion::Status {
            latitude: Some(1.0),
            heading: Some(20.0),
            ..Default::default()
        });
        c.explorer.sales.insert(
            "large".into(),
            serde_json::from_value(json!({"details":"x".repeat(1_000_000)})).unwrap(),
        );
        c.explorer.organics.insert(
            "sample".into(),
            serde_json::from_value(json!({"id":"sample","progress":2})).unwrap(),
        );
        state.commanders.insert("QA".into(), c);
        state.active = Some("QA".into());
        state
            .commanders
            .insert("other".into(), crate::state::Commander::fixture("other"));
        let packet = tracker_snapshot(&state, "QA", true, json!({"status":"Watching"}));
        assert!(packet.to_string().len() < 1000);
        assert_eq!(
            packet["state"]["commanders"]["QA"]["companion"]["Status"]["Heading"].as_f64(),
            Some(20.0)
        );
        assert_eq!(
            packet["state"]["commanders"]["QA"]["explorer"]["organics"]["sample"]["progress"],
            2
        );
        assert_eq!(packet["demo"], true);
        assert!(packet["state"]["commanders"].get("other").is_none());
        assert_eq!(state.commanders["QA"].explorer.sales.len(), 1);
    }
    #[test]
    fn live_position_does_not_resend_large_unchanged_history() {
        let mut before = json!({"state":{"commanders":{"QA":{"history":{},"companion":{"Status":{"Heading":1}}}}},"demo":false});
        for i in 0..24000 {
            before["state"]["commanders"]["QA"]["history"][i.to_string()] =
                json!({"body":"Synthetic", "details":"x".repeat(500)});
        }
        let mut stream = SnapshotStream::default();
        assert!(stream.update(before.clone()).unwrap()["snapshot"].is_object());
        let mut after = before.clone();
        after["state"]["commanders"]["QA"]["companion"]["Status"]["Heading"] = json!(2);
        let frame = stream.update(after.clone()).unwrap();
        assert!(frame.to_string().len() < 400);
        assert!(!frame.to_string().contains("history"));
        assert_eq!(frame["base_revision"], 1);
        assert_eq!(stream.snapshot().unwrap()["state"], after["state"]);
        assert!(stream.update(after).is_none());
        assert_eq!(stream.revision, 2);
    }
    #[test]
    fn deletion_null_arrays_and_replay_are_explicit_and_ordered() {
        let mut stream = SnapshotStream::default();
        stream.update(json!({"demo":false,"old":1,"nullable":4,"route":[1,2]}));
        let frame = stream
            .update(json!({"demo":true,"nullable":null,"route":[3]}))
            .unwrap();
        assert_eq!(frame["patch"]["fields"]["old"], json!({"remove":true}));
        assert_eq!(frame["patch"]["fields"]["nullable"], json!({"value":null}));
        assert_eq!(frame["patch"]["fields"]["route"], json!({"value":[3]}));
        assert_eq!(frame["patch"]["fields"]["demo"], json!({"value":true}));
    }
}

#[cfg(test)]
mod equivalence {
    use super::*;
    use crate::state::GalaxyState;

    /// Applies a patch the way the screens do (`applySnapshotChange` in `src/lib/snapshot-stream.ts`).
    fn apply(before: &Value, patch: &Value) -> Value {
        if let Some(value) = patch.get("value") {
            return value.clone();
        }
        let mut next = before.as_object().cloned().unwrap_or_default();
        for (key, change) in patch["fields"].as_object().into_iter().flatten() {
            if change.get("remove").is_some() {
                next.remove(key);
            } else {
                let old = next.get(key).cloned().unwrap_or(Value::Null);
                next.insert(key.clone(), apply(&old, change));
            }
        }
        Value::Object(next)
    }

    /// Feeds both streams after every event: the old one the full JSON, the new one the typed state. They must send
    /// identical frames, and the frames must rebuild the full snapshot on the receiving side.
    pub(crate) fn check(events: &[Value]) -> usize {
        check_every(events, 1)
    }
    /// `check`, comparing after every `batch` events (the watcher applies events in batches too).
    pub(crate) fn check_every(events: &[Value], batch: usize) -> usize {
        let mut state = GalaxyState::default();
        let (mut old, mut new) = (SnapshotStream::default(), SnapshotStream::default());
        let mut received = Value::Null;
        let at = chrono::DateTime::parse_from_rfc3339("2026-11-30T12:00:00Z")
            .unwrap()
            .with_timezone(&chrono::Utc);
        let mut frames = 0;
        for (i, event) in events.iter().enumerate() {
            state.apply_at(event, &format!("check:{i}"), false, at);
            if (i + 1) % batch != 0 && i + 1 != events.len() {
                continue;
            }
            let connection = json!({"status":"Watching"});
            let full = json!({"state":state,"demo":false,"connection":connection});
            let expected = old.update(full.clone());
            let actual = new.publish(&state, false, connection);
            assert_eq!(
                actual, expected,
                "frame after event {i} ({})",
                event["event"]
            );
            if let Some(frame) = actual {
                received = match frame.get("snapshot") {
                    Some(snapshot) => snapshot.clone(),
                    None => apply(&received, &frame["patch"]),
                };
                frames += 1;
            }
            assert_eq!(received, full, "received state after event {i}");
        }
        assert_eq!(new.snapshot(), old.snapshot());
        frames
    }

    #[test]
    fn connection_publishing_sends_the_same_frames_as_full_publishing() {
        let mut state = GalaxyState::default();
        state
            .commanders
            .insert("QA".into(), Commander::fixture("QA"));
        let (mut full, mut light) = (SnapshotStream::default(), SnapshotStream::default());
        let importing = |files: u32| json!({"status":"Watching","archive":{"examined":files}});
        assert!(light.publish_connection(importing(0)).is_none());
        assert_eq!(light.revision, 0);
        full.publish(&state, false, importing(0));
        light.publish(&state, false, importing(0));
        let steps = [
            importing(1),
            importing(1),
            json!({"status":"Watching","message":"Clock"}),
        ];
        for connection in steps {
            assert_eq!(
                light.publish_connection(connection.clone()),
                full.publish(&state, false, connection)
            );
            assert_eq!(light.snapshot(), full.snapshot());
        }
        assert_eq!(light.revision, 3);
        // The next full publish still finds a state change made meanwhile, and chains onto the same revisions.
        state
            .commanders
            .insert("Second".into(), Commander::fixture("Second"));
        assert_eq!(
            light.publish(&state, false, importing(2)),
            full.publish(&state, false, importing(2))
        );
        assert_eq!(light.snapshot(), full.snapshot());
    }

    #[test]
    fn shared_publishing_sends_the_same_frames_as_full_comparison() {
        let mut events: Vec<Value> = include_str!("../../fixtures/demo.jsonl")
            .lines()
            .filter_map(|l| serde_json::from_str(l).ok())
            .collect();
        let t = |i: usize| format!("2026-11-30T11:{:02}:{:02}Z", i / 60, i % 60);
        let extra = [
            json!({"event":"FSDJump","StarSystem":"Fixture A","SystemAddress":42,"StarPos":[1.0,2.0,3.0]}),
            json!({"event":"Scan","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3","Landable":true,"Radius":1000.0}),
            json!({"event":"Scan","SystemAddress":42,"BodyID":4,"BodyName":"Fixture A 4","Landable":false}),
            json!({"event":"SAASignalsFound","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3","Signals":[{"Type":"$SAA_SignalType_Biological;","Count":2}]}),
            json!({"event":"Status","Flags":2097152,"Latitude":1.0,"Longitude":2.0,"BodyName":"Fixture A 3"}),
            json!({"event":"ScanOrganic","ScanType":"Log","Genus":"$Codex_Ent_Bacterial_Genus_Name;","Species":"$Codex_Ent_Bacterial_01_Name;","SystemAddress":42,"Body":3}),
            json!({"event":"SellOrganicData","MarketID":7,"BioData":[{"Species":"$Codex_Ent_Bacterial_01_Name;","Value":1000,"Bonus":0}]}),
            json!({"event":"FSDJump","StarSystem":"Fixture B","SystemAddress":43,"StarPos":[4.0,2.0,3.0]}),
            json!({"event":"LoadGame","FID":"F-SECOND","Commander":"Second","ShipID":1,"Ship":"python","GameMode":"Solo"}),
            json!({"event":"Scan","SystemAddress":43,"BodyID":1,"BodyName":"Fixture B 1","Landable":true}),
            json!({"event":"Status","Flags":0}),
        ];
        for (i, mut event) in extra.into_iter().enumerate() {
            event["timestamp"] = json!(t(i));
            events.push(event);
        }
        assert!(check(&events) > 5);
    }

    /// The same check over a journal folder (read-only). Run with FRAMESHIFT_JOURNAL_DIR=<folder>.
    #[test]
    #[ignore = "manual check over a journal folder"]
    fn shared_publishing_matches_over_a_journal_folder() {
        let dir = std::env::var("FRAMESHIFT_JOURNAL_DIR").expect("FRAMESHIFT_JOURNAL_DIR");
        let mut files: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.starts_with("Journal."))
            })
            .collect();
        files.sort();
        let events: Vec<Value> = files
            .iter()
            .flat_map(|f| {
                std::fs::read_to_string(f)
                    .unwrap_or_default()
                    .lines()
                    .map(str::to_owned)
                    .collect::<Vec<_>>()
            })
            .filter_map(|l| serde_json::from_str(&l).ok())
            .collect();
        println!(
            "FRAMES {} over {} events",
            check_every(&events, 25),
            events.len()
        );
    }
}
