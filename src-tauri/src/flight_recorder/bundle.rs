//! Explicit main-window review and one-shot encrypted save. Never accept paths,
//! keys, arbitrary attachments or free text from the WebView.
mod envelope;
mod package;
#[cfg(test)]
mod tests;

use super::{Message, Recorder};
use serde::{Deserialize, Serialize};
use std::{
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        mpsc, Mutex,
    },
    time::{Duration, Instant, SystemTime},
};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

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

#[derive(Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) struct BundleReview {
    summary: package::Summary,
    bytes: u32,
    token: Option<String>,
    key_missing: bool,
    revision_missing: bool,
}
#[derive(Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) enum SaveOutcome {
    Saved,
    Cancelled,
    Failed,
}

pub(super) struct Inventory {
    pub files: Vec<(SystemTime, PathBuf, u64)>,
    pub session: Option<[u8; 16]>,
    pub at: i64,
}

struct Pending {
    created: Instant,
    token: String,
    sealed: Vec<u8>,
}
#[derive(Default)]
pub(super) struct Cache {
    epoch: AtomicU64,
    busy: Mutex<()>,
    pending: Mutex<Option<Pending>>,
}
impl Cache {
    pub fn expire(&self) {
        if let Ok(mut slot) = self.pending.try_lock() {
            if slot
                .as_ref()
                .is_some_and(|p| p.created.elapsed() >= Duration::from_secs(300))
            {
                *slot = None;
            }
        }
    }
    pub fn invalidate(&self) {
        self.epoch.fetch_add(1, Ordering::AcqRel);
        if let Ok(mut slot) = self.pending.lock() {
            *slot = None
        }
    }
    fn take(&self, token: &str) -> io::Result<Pending> {
        let mut slot = self.pending.lock().map_err(|_| invalid())?;
        if !slot
            .as_ref()
            .is_some_and(|p| p.token == token && p.created.elapsed() < Duration::from_secs(300))
        {
            return Err(invalid());
        }
        slot.take().ok_or_else(invalid)
    }
}

fn prepare(
    app: tauri::AppHandle,
    range: BundleRange,
    symptom: Option<Symptom>,
) -> io::Result<BundleReview> {
    let recorder = app.state::<Recorder>();
    let cache = &recorder.health.bundles;
    let _guard = cache.busy.try_lock().map_err(|_| invalid())?;
    cache.invalidate();
    let epoch = cache.epoch.load(Ordering::Acquire);
    let (tx, rx) = mpsc::sync_channel(1);
    recorder
        .sender
        .try_send(Message::Inventory(tx))
        .map_err(|_| invalid())?;
    let inventory = rx
        .recv_timeout(Duration::from_secs(3))
        .map_err(|_| invalid())?
        .ok_or_else(invalid)?;
    let recipient = envelope::Recipient::configured()?;
    let revision = option_env!("FSC_REVISION");
    let environment = package::Environment::new(
        app.package_info().version.to_string(),
        revision,
        crate::tactical_hud_desktop::executable(&app),
    );
    let (body, summary) = package::build(inventory, range, symptom, environment)?;
    let mut review = BundleReview {
        summary,
        bytes: body.len() as u32,
        token: None,
        key_missing: recipient.is_none(),
        revision_missing: revision.is_none(),
    };
    if let (Some(recipient), Some(_)) = (recipient, revision) {
        let sealed = recipient.seal(body)?;
        review.bytes = sealed.len() as u32;
        let mut random = [0; 16];
        getrandom::fill(&mut random).map_err(|_| invalid())?;
        let token = format!("{:032x}", u128::from_be_bytes(random));
        let mut slot = cache.pending.lock().map_err(|_| invalid())?;
        if epoch != cache.epoch.load(Ordering::Acquire) {
            return Err(invalid());
        }
        review.token = Some(token.clone());
        *slot = Some(Pending {
            created: Instant::now(),
            token,
            sealed,
        });
    }
    Ok(review)
}

#[tauri::command]
pub(crate) async fn review_bundle(
    window: tauri::WebviewWindow,
    range: BundleRange,
    symptom: Option<Symptom>,
) -> Option<BundleReview> {
    if window.label() != "main" {
        return None;
    }
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || prepare(app, range, symptom).ok())
        .await
        .ok()
        .flatten()
}

fn persist(path: &Path, bytes: &[u8], protected: impl Iterator<Item = PathBuf>) -> io::Result<()> {
    if path.extension().and_then(|v| v.to_str()) != Some("fslk")
        || !path.is_absolute()
        || path
            .file_name()
            .and_then(|n| n.to_str())
            .is_none_or(|n| n.contains(':'))
    {
        return Err(invalid());
    }
    let folder = path.parent().ok_or_else(invalid)?.canonicalize()?;
    for dir in protected {
        match dir.canonicalize() {
            Ok(root) if folder.starts_with(&root) => return Err(invalid()),
            Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
            _ => (),
        }
    }
    let mut temp = tempfile::NamedTempFile::new_in(&folder)?;
    temp.write_all(bytes)?;
    temp.as_file().sync_all()?;
    temp.persist_noclobber(folder.join(path.file_name().ok_or_else(invalid)?))
        .map_err(|_| invalid())?;
    Ok(())
}

fn save(app: tauri::AppHandle, token: String) -> io::Result<SaveOutcome> {
    let recorder = app.state::<Recorder>();
    let cache = &recorder.health.bundles;
    let _guard = cache.busy.try_lock().map_err(|_| invalid())?;
    let epoch = cache.epoch.load(Ordering::Acquire);
    let pending = cache.take(&token)?;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("FrameShift", &["fslk"])
        .set_file_name("FrameShift.fslk")
        .blocking_save_file()
    else {
        return Ok(SaveOutcome::Cancelled);
    };
    let path = file.into_path().map_err(|_| invalid())?;
    let connected = app
        .state::<crate::desktop::Runtime>()
        .disk
        .lock()
        .map_err(|_| invalid())?
        .get_pref("journal_directory")
        .map_err(|_| invalid())?
        .and_then(|v| v.as_str().map(PathBuf::from));
    if epoch != cache.epoch.load(Ordering::Acquire)
        || pending.created.elapsed() >= Duration::from_secs(300)
    {
        return Err(invalid());
    }
    persist(
        &path,
        &pending.sealed,
        [crate::journal::default_directory(), connected]
            .into_iter()
            .flatten(),
    )?;
    Ok(SaveOutcome::Saved)
}

#[tauri::command]
pub(crate) async fn save_bundle(window: tauri::WebviewWindow, token: String) -> SaveOutcome {
    if window.label() != "main" || token.len() != 32 {
        return SaveOutcome::Failed;
    }
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || save(app, token))
        .await
        .ok()
        .and_then(Result::ok)
        .unwrap_or(SaveOutcome::Failed)
}
