# Technical implementation

**Tactical HUD — Experimental · Phase 1**

Enable Tactical HUD under Settings and connect the Elite Dangerous Saved Games directory through Journal Connection. The HUD uses the connected production journal on Windows and Linux X11. Start resumes the production overlay after stopping it. Launch prototype test mode displays the selected demonstration layout on the desktop. The cockpit preview and journal replay are explicitly marked Demo data. Automatic production mode selects Notifications.

## Production data flow

1. The existing watcher reads the journal and companion files read-only. SQLite commits the event identity, projection and byte checkpoint together. The HUD consumes committed rows from the current directory and active lifecycle boundary. Initial attachment reconstructs the session without populating the notification queue.
2. The Rust adapter normalizes timestamps to UTC and produces versioned receipts. Only the current session is retained as authoritative state. Each reading has a source and observation time. Activity snapshots expire and clear on context changes. Status.json is a replacement snapshot with a bounded parse retry. An unchanged, valid Status.json remains valid for its matching session.
3. The notification engine applies category rules, severity, privacy, cooldowns and optional quantity aggregation. The native gate still controls eligibility. Hidden events can enter history and expire without joining a redisplay queue. Voice requests are separate from visual preferences and share the existing local voice scheduler.
4. Rust emits a bounded, revisioned production view to the main WebView. The WebView accepts the newest revision and coalesces rendering. The parent supplies the native helper with a full presentation frame when the scene changes and simple Gate messages between frames. The helper receives artwork, placement and expiry. It does not interpret journal events.
5. A restarted helper receives the current activity artwork and game gate. Transient cards from the previous renderer are dropped. The production state and history stay in the parent. Native suppression remains effective during a WebView timing gap or session mismatch.

The status events are event-driven, with a 30-second recovery reconciliation inherited from the shared watcher. Native status polls carry compact health and revision metadata. Preview simulation and replay own their own state and never send live voice requests or update production history.

## Notification preferences and history

In Settings → Tactical HUD → Notifications, choose a preset or set per-category enablement, minimum priority, duration, cooldown, overlay visibility or voice. Presets preserve the last Custom set of category rules. Display scale, opacity, position, compact mode and priorities apply independently of the activity layout. Critical, Warning, Success and Information use red, amber, green and cyan respectively.

Search history by title, message or location and filter by priority, category or session. Mark items read or dismiss a visible item. History starts in memory and can be saved locally by enabling Keep history across restarts. The defaults retain up to 120 items for seven days. Streamer privacy redacts commander and wing details in HUD-specific history and artwork. Complete chat messages are never stored in HUD history.

Summarize missed warnings can deliver a single count on the next eligible telemetry update. Ordinary suppressed notices stay in history. The diagnostic category is reserved for future diagnostic notices. Source health is available on Diagnostics now.

Voice is separately opt-in. Enable Speak eligible notifications and the desired supported category, then select a supported local voice and enable Other in the existing Voice Announcements settings. The HUD speaks controlled event titles for safety, combat, missions, navigation and materials. It honors the voice provider, importance setting, local context, expiry and queue limits. No recognition engine or cloud service is added.

## Replay and diagnostics

Open Diagnostics → Journal replay to select a synthetic scenario, play at recorded speed, accelerate, pause, step or reset. The bundled fixtures exercise flight, mining, surface sampling, combat, menu suppression and recovery. Actual file truncation, rotation, checkpoints and startup recovery are exercised by automated filesystem tests. Replay controls do not write into any chosen game directory.

Diagnostics show the source state, latest checkpoint, parser counts, production revision, notification counters and renderer acknowledgement. The redacted JSON export omits file paths, private journal payloads and Commander identities. The capability registry is visible from Show capabilities.

## Elite Intel and compatibility

The existing registration, connection URL, page schema and acknowledgement contract remain under [Elite Intel integration](../ELITE-INTEL.md). A future explicitly authorized adapter can read the current mode, visibility, game context, capabilities and privacy-filtered notification state through the same application-owned boundary as the HUD inspector. Future control should reuse the HUD action, preference and history commands with the same validation. This phase adds no Elite Intel wire messages or new permissions.

The Windows data directory resolver and Linux Steam/Proton discovery remain shared with the rest of FrameShift. Custom folders can be selected through Journal Connection. The native Linux overlay requires X11, a compositor and appropriate GLX/XShape support. See the [source audit](TELEMETRY-CAPABILITY-MATRIX.md), [IPC](OVERLAY-IPC-PROTOCOL.md) and [completion report](PHASE-1-COMPLETION-REPORT.md).
