//! Transport-only diffs. Persisted journal/history state is never pruned.
use serde_json::{json, Map, Value};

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
            "companion":{"Status":c.companion.get("Status")},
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

#[derive(Default)]
pub struct SnapshotStream {
    pub current: Option<Value>,
    pub revision: u64,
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
    pub fn snapshot(&self) -> Option<Value> {
        self.current.as_ref().map(|v| {
            let mut full = v.clone();
            full["stream_revision"] = json!(self.revision);
            full
        })
    }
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
        c.companion
            .insert("Status".into(), json!({"Latitude":1,"Heading":20}));
        c.explorer
            .history
            .insert("large".into(), json!({"details":"x".repeat(1_000_000)}));
        c.explorer
            .organics
            .insert("sample".into(), json!({"id":"sample","progress":2}));
        state.commanders.insert("QA".into(), c);
        state.active = Some("QA".into());
        state
            .commanders
            .insert("other".into(), crate::state::Commander::fixture("other"));
        let packet = tracker_snapshot(&state, "QA", true, json!({"status":"Watching"}));
        assert!(packet.to_string().len() < 1000);
        assert_eq!(
            packet["state"]["commanders"]["QA"]["companion"]["Status"]["Heading"],
            20
        );
        assert_eq!(
            packet["state"]["commanders"]["QA"]["explorer"]["organics"]["sample"]["progress"],
            2
        );
        assert_eq!(packet["demo"], true);
        assert!(packet["state"]["commanders"].get("other").is_none());
        assert_eq!(state.commanders["QA"].explorer.history.len(), 1);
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
