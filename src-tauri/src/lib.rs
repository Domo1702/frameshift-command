#[cfg(test)]
mod powerplay_tests;
#[cfg(feature = "desktop")]
mod powerplay_desktop;
pub mod powerplay;
#[cfg(feature = "desktop")]
mod ai;
pub mod db;
pub mod ai_tools;
#[cfg(feature = "desktop")]
mod desktop;
#[cfg(feature = "desktop")]
mod surface;
pub mod journal;
pub mod providers;
pub mod markets;
pub mod state;
#[cfg(feature = "desktop")]
pub use desktop::run;
