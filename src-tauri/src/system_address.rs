//! How star systems and their bodies are keyed in stored state. Every key is built here from the journal's numeric
//! `SystemAddress`, so the same system always gets the same key.
use serde::Serialize;
use serde_json::Value;
use std::fmt;

/// A star system's journal address (`SystemAddress`, a 64-bit number).
#[derive(Clone, Copy, Debug, Eq, Hash, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(transparent)]
pub struct SystemAddress(pub u64);

impl SystemAddress {
    /// The event's `SystemAddress`, when it has one.
    pub fn of(event: &Value) -> Option<Self> {
        event["SystemAddress"].as_u64().map(Self)
    }
}

impl fmt::Display for SystemAddress {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// A system's key in the explorer and Powerplay maps: its address, or `name:<lower-case name>` for journals that
/// give no address (written before game version 3.0).
pub fn system_key(address: Option<SystemAddress>, name: &str) -> String {
    address.map_or_else(
        || format!("name:{}", name.to_lowercase()),
        |a| a.to_string(),
    )
}

/// A key under a system: `<address>:<rest>`, for surface bodies, hotspots and organic samples (and, with an empty
/// `rest`, the prefix of all keys under one system).
pub fn body_key(address: Option<SystemAddress>, rest: impl fmt::Display) -> String {
    match address {
        Some(address) => format!("{address}:{rest}"),
        // WHY: rows seen without any address have always been stored under `null:`; stored keys keep that form.
        None => format!("null:{rest}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn keys_keep_their_stored_formats() {
        let sol = SystemAddress::of(&json!({"SystemAddress": 10477373803u64}));
        assert_eq!(system_key(sol, "Sol"), "10477373803");
        assert_eq!(system_key(None, "Sol"), "name:sol");
        assert_eq!(body_key(sol, "Earth"), "10477373803:Earth");
        assert_eq!(body_key(None, "Earth"), "null:Earth");
        assert_eq!(body_key(sol, ""), "10477373803:");
        assert_eq!(SystemAddress::of(&json!({"SystemAddress": "1"})), None);
        assert_eq!(json!(sol), json!(10477373803u64));
        assert_eq!(json!(None::<SystemAddress>), Value::Null);
    }
}
