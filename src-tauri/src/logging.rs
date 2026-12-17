//! The app's technical log: one file per day in the app log folder, the last seven kept.
//! It records failures at their handling boundary (CODING_STANDARD.md, "Error Handling"). It never records
//! credentials or journal content.
use std::path::Path;
use tracing_appender::{
    non_blocking::WorkerGuard,
    rolling::{Builder, Rotation},
};

/// Keeps the background log writer alive; dropping it flushes and stops logging.
pub struct LogGuard {
    _writer: WorkerGuard,
}

/// Starts logging to `directory`. Returns `None` (and the app runs without a log) if the folder cannot be used.
pub fn init(directory: &Path) -> Option<LogGuard> {
    let appender = Builder::new()
        .rotation(Rotation::DAILY)
        .filename_prefix("frameshift")
        .filename_suffix("log")
        .max_log_files(7)
        .build(directory)
        .ok()?;
    let (writer, guard) = tracing_appender::non_blocking(appender);
    tracing_subscriber::fmt()
        .with_writer(writer)
        .with_ansi(false)
        .with_max_level(tracing::Level::INFO)
        .try_init()
        .ok()?;
    tracing::info!(
        version = env!("CARGO_PKG_VERSION"),
        "FrameShift Command started"
    );
    Some(LogGuard { _writer: guard })
}
