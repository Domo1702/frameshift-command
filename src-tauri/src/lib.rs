#[cfg(test)]
mod powerplay_tests;
#[cfg(feature = "desktop")]
mod powerplay_desktop;
pub mod powerplay;
pub mod powerplay_provider;
#[cfg(feature = "desktop")]
mod powerplay_intelligence_desktop;
#[cfg(feature = "desktop")]
mod ai;
pub mod db;
pub mod explorer;
pub mod exobiology_provider;
pub mod exobiology_intelligence;
pub mod exobiology_conditions;
mod exobiology_context;
pub mod explorer_notices;
#[cfg(feature = "desktop")]
mod explorer_overlay;
#[cfg(test)]
mod explorer_tests;
pub mod ai_tools;
#[cfg(feature = "desktop")]
mod desktop;
#[cfg(feature = "desktop")]
mod surface;
pub mod journal;
pub mod voice_core;
pub mod voice_library;
#[cfg(all(feature = "desktop", windows))]
mod speech_local;
#[cfg(feature = "desktop")]
mod voice_library_desktop;
#[cfg(test)]
mod voice_tests;
#[cfg(feature = "desktop")]
mod voice;
#[cfg(all(feature = "desktop", windows))]
mod speech_windows;
pub mod providers;
pub mod spansh_gate;
pub mod route_knowledge;
pub mod markets;
pub mod state;
pub mod carrier;
pub mod operations;
pub mod mining_intel;
pub mod hud_exobiology;
pub mod navigation;
#[cfg(test)]
mod navigation_tests;
#[cfg(feature = "desktop")]
mod navigation_desktop;
#[cfg(test)]
mod operations_tests;
#[cfg(feature = "desktop")]
mod operations_desktop;
#[cfg(feature = "desktop")]
mod carrier_overlay;
#[cfg(feature="desktop")]
mod companion_window;
#[cfg(feature="desktop")]
mod navigation_overlay;
#[cfg(all(feature="desktop",windows))]
mod navigation_hotkeys;
mod snapshot_stream;
mod renderer_recovery;
#[cfg(feature = "desktop")]
pub use desktop::run;

#[cfg(any(test, feature = "desktop"))]
mod tactical_hud;
#[cfg(any(test, feature = "desktop"))]
mod hud_notifications;
#[cfg(any(test, feature = "desktop"))]
mod hud_telemetry;
#[cfg(feature = "desktop")]
mod tactical_hud_desktop;
