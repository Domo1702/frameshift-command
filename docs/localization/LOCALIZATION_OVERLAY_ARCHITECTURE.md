# Overlay localization architecture

The Navigation, Fleet Carrier, Surface and Exobiology trackers and the
Discovery game overlay use the main web bundle with a view parameter.
Their Tauri labels, native companion settings and journal subscriptions
are stable. React renders the shared catalogue in each webview. Rust uses
the same overlay JSON for the five OS window captions.

The Tactical HUD has a different presentation path. Rust publishes facts
and alerts. The existing main-window scene builder builds cards and paints
text into Canvas artwork. The native helper displays the artwork on the
existing desktop or VR target. L5 localizes live labels for mining,
exobiology, combat, ship telemetry and navigation, plus selected simulated
labels and safety alerts. The bundled Roboto Condensed fonts and existing
Canvas fit widths serve the artwork. This path does not require a separate
native text catalogue or font download.

A locale change invalidates the artwork cache by language and schedules the
existing serialized scene update. A queued artwork result from a superseded
language is discarded before submission. Packed transient cards carry their
stable card ID in the helper's existing animation-comparison field. The
helper combines it with expiry, preserving animation on a repaint and
keeping distinct alerts separate even when their translated titles match.

The mining and biological cards query the L3 terminology resolver for
canonical mineral, motherlode, species and variant IDs. Captured custom
names stay available as fallbacks. Coordinates and HUD numbers retain the
existing precision and units. Layout slots, expiry, visibility, monitor and
VR settings remain in the established configuration.
[Inventory](LOCALIZATION_OVERLAY_INVENTORY.md) · [Test evidence](LOCALIZATION_PHASE_L5_REPORT.md)
