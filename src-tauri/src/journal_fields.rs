//! Reading fields from journal JSON. The small helpers every projection uses, defined once, with the journal's
//! spelling variants settled here rather than in each module.
use serde_json::Value;

/// The event name, with historical spelling variants settled.
pub fn event_name(v: &Value) -> &str {
    match v["event"].as_str().unwrap_or_default() {
        "ShutDown" => "Shutdown",
        "ShipTargetted" => "ShipTargeted",
        name => name,
    }
}

/// The text in field `key`, or empty.
pub fn text(v: &Value, key: &str) -> String {
    v[key].as_str().unwrap_or_default().into()
}

/// The text in field `key`, when present and not empty.
pub fn non_empty(v: &Value, key: &str) -> Option<String> {
    v[key].as_str().filter(|s| !s.is_empty()).map(str::to_owned)
}

/// The display text for field `key`: its `_Localised` form when the game wrote one, otherwise the field itself.
pub fn label(v: &Value, key: &str) -> String {
    let localized = text(v, &format!("{key}_Localised"));
    if localized.is_empty() {
        text(v, key)
    } else {
        localized
    }
}

/// The whole number in field `key`, or 0.
pub fn number(v: &Value, key: &str) -> i64 {
    v[key].as_i64().unwrap_or(0)
}

/// A finite, non-negative number, or none.
pub fn non_negative(v: &Value) -> Option<f64> {
    v.as_f64().filter(|n| n.is_finite() && *n >= 0.0)
}

/// The identifier in field `key` (a string, or a number as its decimal text), or `None` when the field is missing
/// or null, so an event without an ID never creates a record keyed "null".
pub fn id(v: &Value, key: &str) -> Option<String> {
    match &v[key] {
        Value::Null => None,
        Value::String(s) => Some(s.clone()),
        other => Some(other.to_string()),
    }
}

/// An RFC 3339 journal timestamp as Unix milliseconds.
pub fn timestamp_ms(timestamp: &str) -> Option<i64> {
    chrono::DateTime::parse_from_rfc3339(timestamp)
        .ok()
        .map(|t| t.timestamp_millis())
}

/// A name fit to display: trimmed, without control characters, at most `max` characters, and not empty.
pub fn display_name(raw: &str, max: usize) -> Option<String> {
    let clean: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(max)
        .collect();
    (!clean.is_empty()).then_some(clean)
}

/// Lower-case letters and digits only, for comparing names written in different styles
/// (`Thin Carbon Dioxide` and `thin_carbon_dioxide`).
pub fn normalized(s: &str) -> String {
    s.to_ascii_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn helpers_read_journal_fields_as_before() {
        let v = json!({"event":"ShutDown","Name":"iron","Name_Localised":"Iron","Count":3,"ShipID":7,"Empty":"",
            "MissionID":"text"});
        assert_eq!(event_name(&v), "Shutdown");
        assert_eq!(event_name(&json!({"event":"Docked"})), "Docked");
        assert_eq!(text(&v, "Name"), "iron");
        assert_eq!(text(&v, "Missing"), "");
        assert_eq!(non_empty(&v, "Empty"), None);
        assert_eq!(label(&v, "Name"), "Iron");
        assert_eq!(number(&v, "Count"), 3);
        assert_eq!(id(&v, "ShipID").as_deref(), Some("7"));
        assert_eq!(id(&v, "MissionID").as_deref(), Some("text"));
        assert_eq!(id(&v, "Missing"), None);
        assert_eq!(non_negative(&json!(-1)), None);
        assert_eq!(timestamp_ms("1970-01-01T00:00:01Z"), Some(1000));
        assert_eq!(display_name("  A\u{7}B  ", 1).as_deref(), Some("A"));
        assert_eq!(display_name("   ", 10), None);
        assert_eq!(normalized("Thin Carbon-Dioxide"), "thincarbondioxide");
    }
}
