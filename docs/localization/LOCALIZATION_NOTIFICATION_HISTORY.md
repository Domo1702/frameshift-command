# Notification history localization

The existing per-Commander preference `notifications_history_v1:<scope>`
retains its schema version, identity and event snapshots. New events can
store `localizedCopy` alongside the original title and description. No
database migration or rewriting of existing records is required.

English snapshots keep the original spelling, and a known structured
record can render its supported title and detail in the current locale.
Records with no descriptor display their original wording. Invalid,
unrecognized or incomplete descriptor fields fall back independently.
The old record stays readable even when its descriptor cannot render.
The typed pre-L5 hull detail continues to render as before.

Language switching rerenders entries and the active popup. It leaves
archive JSON, event identity, seen keys, read and dismissed flags, TTL,
queue order, actions and speech handoff untouched. Restoring an archive
never queues its notices. Existing browser and unit regressions cover
queue behavior and the new locale/serialization test checks archive
identity while changing the presentation.
