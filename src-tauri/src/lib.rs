// WHY: without the `desktop` feature only the library's tests and the `audit_import` example are built, and most
// features are reached only through desktop commands, so their code would all read as unused. The desktop build
// (what ships, and what CI lints with --all-features) keeps full dead-code checking.
#![cfg_attr(not(feature = "desktop"), allow(dead_code))]
#[cfg(feature = "desktop")]
mod ai;
mod ai_tools;
mod alert_rules;
mod carrier;
#[cfg(feature = "desktop")]
mod carrier_overlay;
mod combat_intel;
#[cfg(test)]
mod combat_intel_tests;
mod combat_rewards;
mod companion;
#[cfg(feature = "desktop")]
mod companion_window;
#[cfg(feature = "desktop")]
mod credentials;
mod current_system;
pub mod db;
#[cfg(feature = "desktop")]
mod desktop;
#[cfg(feature = "desktop")]
mod desktop_startup;
mod error;
mod exobiology_conditions;
mod exobiology_context;
mod exobiology_intelligence;
mod exobiology_provider;
mod explorer;
mod explorer_notices;
#[cfg(feature = "desktop")]
mod explorer_overlay;
mod explorer_records;
#[cfg(test)]
mod explorer_tests;
#[cfg(feature = "desktop")]
mod flight_recorder;
#[cfg(all(feature = "offline-replay", not(feature = "desktop")))]
#[path = "flight_recorder/offline.rs"]
pub mod flight_recorder;
#[cfg(any(feature = "desktop", test))]
mod game_clock;
mod http;
#[cfg(any(test, feature = "desktop", feature = "offline-replay"))]
mod hud_adaptive;
mod hud_exobiology;
mod inventory;
pub mod journal;
mod journal_fields;
mod journal_index;
#[cfg(any(feature = "desktop", test))]
mod journal_scheduler;
mod journal_terminology;
#[cfg(feature = "desktop")]
mod journal_worker;
mod localization;
#[cfg(feature = "desktop")]
mod localization_desktop;
pub use localization::LocalizedMessage;
#[cfg(feature = "desktop")]
mod logging;
mod market_history;
mod markets;
mod mining_intel;
mod missions;
mod navigation;
#[cfg(feature = "desktop")]
mod navigation_desktop;
#[cfg(all(feature = "desktop", windows))]
mod navigation_hotkeys;
#[cfg(feature = "desktop")]
mod navigation_overlay;
#[cfg(test)]
mod navigation_tests;
mod operation_records;
mod operations;
#[cfg(feature = "desktop")]
mod operations_desktop;
#[cfg(test)]
mod operations_tests;
mod powerplay;
#[cfg(feature = "desktop")]
mod powerplay_desktop;
#[cfg(feature = "desktop")]
mod powerplay_intelligence_desktop;
mod powerplay_provider;
#[cfg(test)]
mod powerplay_tests;
mod profile;
mod provider_cache;
mod providers;
mod reference_data;
mod renderer_recovery;
mod route_knowledge;
mod shared;
mod ships;
mod signals;
#[cfg(any(test, feature = "desktop"))]
mod snapshot_stream;
mod spansh_gate;
#[cfg(any(feature = "desktop", test))]
mod speech_elite_intel;
#[cfg(feature = "desktop")]
mod speech_local;
mod speech_messages;
#[cfg(all(feature = "desktop", not(windows)))]
mod speech_player;
#[cfg(all(feature = "desktop", windows))]
pub mod speech_supertonic_windows;
mod speech_terms;
#[cfg(all(feature = "desktop", windows))]
mod speech_windows;
mod state;
mod status_flags;
#[cfg(feature = "desktop")]
mod surface;
mod surface_body;
mod system_address;
#[cfg(feature = "desktop")]
mod voice;
mod voice_core;
mod voice_library;
#[cfg(feature = "desktop")]
mod voice_library_desktop;
#[cfg(test)]
mod voice_tests;
#[cfg(feature = "desktop")]
pub use desktop::run;

#[cfg(any(test, feature = "desktop", feature = "offline-replay"))]
mod hud_notifications;
#[cfg(any(test, feature = "desktop", feature = "offline-replay"))]
mod hud_telemetry;
#[cfg(any(test, feature = "desktop", feature = "offline-replay"))]
mod tactical_hud;
#[cfg(feature = "desktop")]
mod tactical_hud_desktop;
#[cfg(feature = "desktop")]
mod tactical_hud_vr;
