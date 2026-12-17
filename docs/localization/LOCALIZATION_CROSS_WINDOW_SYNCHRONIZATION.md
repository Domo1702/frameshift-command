# Cross-window locale synchronization

Desktop preferences live in the existing SQLite localization record. The
Rust runtime resolves one snapshot containing the independently resolved
application and speech languages. Every webview subscribes before the
initial read, queues application of the newest revision and discards stale
reads or events. The browser preview uses its existing storage event path.
A reopened view reads the current state from the existing authority.

Rust caption updates are scheduled on the UI thread after releasing the
language lock. The deferred callback reads the currently committed locale.
A newly constructed Tauri companion initializes its caption from the
current application locale. Stable native labels and capabilities are
preserved. The native HUD's main-window scene bridge subscribes to
committed application-locale changes, invalidates artwork by locale and
retains its existing telemetry subscription. A superseded texture is
discarded before submission if it finishes after a newer locale applies.

Locale changes never invoke notification receive, voice enqueue, the
overlay ready acknowledgement or layout persistence. The worker and
main-window close policy are unchanged.
