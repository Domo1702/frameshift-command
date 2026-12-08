# Speech pipeline

Operations, navigation, unified notices and the native Tactical HUD apply their existing eligibility rules. They submit a stable job and a speech descriptor containing a message key with typed nested clauses or values. Queue order, identity and expiry follow the original event. The worker resolves the effective speech locale when dispatching the job, renders the bundled catalogue, resolves any game terms, prepares the UTF-8 utterance, and hands the result to Supertonic.

Use the speech namespace for concise cockpit copy. Native or WebView display copy, visual history and visual notification sounds follow their existing independent paths. A missing speech key or interpolation argument produces a speech error and leaves visual delivery available. Manual samples share the worker and output path. The default sample comes from the effective speech locale and custom sample text is bounded.

Entry points include `voice_enqueue`, native `hud_announcements`, `voice_test` and `voice_sample`. The renderer lives in `speech_messages.rs` and the existing provider runs through `speech_local.rs`.
