//! Maintainer-only entry points. No desktop services or recorder storage.
mod schema;
#[path = "wire.rs"]
mod trace;
use schema::{Component, Event, Payload};
#[path = "bundle/offline.rs"]
mod bundle;
mod replay;
pub use bundle::{inspect, MAX_BYTES, MAX_KEY_BYTES};
pub use replay::fixture;
