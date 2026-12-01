#[cfg(feature = "desktop")]
mod ai;
pub mod ai_tools;
pub mod alert_rules;
pub mod carrier;
#[cfg(feature = "desktop")]
mod carrier_overlay;
#[cfg(feature = "desktop")]
mod companion_window;
#[cfg(feature = "desktop")]
mod credentials;
pub mod current_system;
pub mod db;
#[cfg(feature = "desktop")]
mod desktop;
pub mod error;
pub mod exobiology_conditions;
mod exobiology_context;
pub mod exobiology_intelligence;
pub mod exobiology_provider;
pub mod explorer;
pub mod explorer_notices;
#[cfg(feature = "desktop")]
mod explorer_overlay;
#[cfg(test)]
mod explorer_tests;
mod http;
pub mod hud_exobiology;
pub mod journal;
pub mod journal_fields;
#[cfg(feature = "desktop")]
mod logging;
pub mod markets;
pub mod mining_intel;
pub mod missions;
pub mod navigation;
#[cfg(feature = "desktop")]
mod navigation_desktop;
#[cfg(all(feature = "desktop", windows))]
mod navigation_hotkeys;
#[cfg(feature = "desktop")]
mod navigation_overlay;
#[cfg(test)]
mod navigation_tests;
pub mod operations;
#[cfg(feature = "desktop")]
mod operations_desktop;
#[cfg(test)]
mod operations_tests;
pub mod powerplay;
#[cfg(feature = "desktop")]
mod powerplay_desktop;
#[cfg(feature = "desktop")]
mod powerplay_intelligence_desktop;
pub mod powerplay_provider;
#[cfg(test)]
mod powerplay_tests;
pub mod provider_cache;
pub mod providers;
pub mod reference_data;
mod renderer_recovery;
pub mod route_knowledge;
pub mod shared;
pub mod ships;
mod snapshot_stream;
pub mod spansh_gate;
#[cfg(all(feature = "desktop", windows))]
mod speech_local;
#[cfg(all(feature = "desktop", windows))]
mod speech_windows;
pub mod state;
pub mod status_flags;
#[cfg(feature = "desktop")]
mod surface;
pub mod system_address;
#[cfg(feature = "desktop")]
mod voice;
pub mod voice_core;
pub mod voice_library;
#[cfg(feature = "desktop")]
mod voice_library_desktop;
#[cfg(test)]
mod voice_tests;
#[cfg(feature = "desktop")]
pub use desktop::run;

#[cfg(any(test, feature = "desktop"))]
mod hud_notifications;
#[cfg(any(test, feature = "desktop"))]
mod hud_telemetry;
#[cfg(any(test, feature = "desktop"))]
mod tactical_hud;
#[cfg(feature = "desktop")]
mod tactical_hud_desktop;
