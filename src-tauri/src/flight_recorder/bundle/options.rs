use serde::{Deserialize, Serialize};
#[derive(Clone, Copy, Debug, Deserialize, Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) enum BundleRange {
    Quarter,
    Hour,
    Session,
}
#[derive(Clone, Copy, Debug, Deserialize, Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) enum Symptom {
    MissingHud,
    Delayed,
    Connection,
    Startup,
}
