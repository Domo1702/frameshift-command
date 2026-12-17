# Notification localization architecture

The existing operational decision remains in Rust. Other existing producers
retain their source event and eligibility logic. The TypeScript notification
manager keeps the event ID, source, timestamp, severity, context, destination,
deduplication and display queue. It handles archive writes, dismissal and
read state. It calls the existing Supertonic handoff on acceptance.

An optional `localizedCopy` on new events holds an allowlisted title key and
an optional detail key and arguments. The history, popup and Discovery
overlay render through the same component helper. Its decoder accepts only
declared English keys and the arguments required by their templates. Numbers
are formatted for the effective application locale. Missing keys or
arguments fall back to the original text. The English snapshots preserve
the current English wording and support older clients. The existing typed
hull descriptor still carries the original numeric percentage.

Operations alerts, arrival HGE, mining hotspots, selected Exploration and
Exobiology events, Powerplay rank and system observations, carrier departure
and low Tritium, and the settings tests supply descriptors for supported
copy. Some legacy source contracts still expose only prose, notably detailed
Navigation warnings and parts of Powerplay and mining. Their own original
payloads remain available.

The separate Tactical HUD engine receives the same existing gameplay events.
Selected critical HUD notices serialize explicit visual keys and the typed
hull detail. HUD scene and replay text use those fields. Raw text remains
available to existing consumers. A language change neither accepts a new
event nor requests another announcement. The viewport and delivery pipeline
continue using their configured visual priority, eligibility and expiry.
[History](LOCALIZATION_NOTIFICATION_HISTORY.md) · [Native delivery](LOCALIZATION_NATIVE_NOTIFICATIONS.md)
