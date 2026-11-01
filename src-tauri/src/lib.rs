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
pub mod route_knowledge;
pub mod markets;
pub mod state;
pub mod carrier;
pub mod operations;
#[cfg(test)]
mod operations_tests;
#[cfg(feature = "desktop")]
mod operations_desktop;
#[cfg(feature = "desktop")]
mod carrier_overlay;
mod snapshot_stream;
mod renderer_recovery;
#[cfg(feature = "desktop")]
pub use desktop::run;
