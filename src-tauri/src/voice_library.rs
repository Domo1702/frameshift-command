//! Managed, pinned offline assets. This module never processes a journal or schedules speech.
use crate::error::{AppError, ErrorCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeSet,
    fs,
    io::{Read, Write},
    path::{Component, Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex, OnceLock,
    },
};

pub const PACK: &str = "supertonic-3-int8-sherpa-1.13.8";
/// The Kokoro pack Supertonic replaced in 2.0.0. No build since can use it; installing Supertonic removes it.
const LEGACY_PACK: &str = "kokoro-1.0-int8-sherpa-1.12.38";
const MARKER: &str = "FrameShift managed voice storage v1\n";
/// The runtime archive this build installs; the model archive is the same everywhere.
const PLATFORM: &str = if cfg!(windows) { "windows" } else { "linux" };
/// Elite Intel's Supertonic voice styles: the 10 upstream presets and its fitted cast, in sid order. They exist
/// nowhere else, so they ship with FrameShift and replace the model archive's own `voice.bin`.
const VOICE_STYLES: &[u8] = include_bytes!("../../data/voices/supertonic/voice.bin");
const BUNDLED_VOICE_STYLES: &str = "bundled:voice.bin";
/// One pinned upstream archive.
#[derive(Clone, Deserialize)]
pub struct Archive {
    platform: String,
    pub url: String,
    pub size: u64,
    pub sha256: String,
}
/// One file of the installed pack, taken from an archive or, for a `bundled:` source, from FrameShift itself.
#[derive(Clone, Deserialize)]
pub struct Asset {
    platform: String,
    pub source: String,
    pub target: String,
    pub size: u64,
    pub sha256: String,
    #[serde(default, rename = "legacyOptional")]
    pub legacy_optional: bool,
}
#[derive(Deserialize)]
struct Manifest {
    id: String,
    archives: Vec<Archive>,
    files: Vec<Asset>,
}
/// The bundled manifest, parsed once: it is compiled in and never changes, and progress and status read it often.
fn manifest() -> &'static Manifest {
    static MANIFEST: OnceLock<Manifest> = OnceLock::new();
    MANIFEST.get_or_init(|| {
        let m: Manifest =
            serde_json::from_str(include_str!("../../data/voices/supertonic-v1.json"))
                .expect("the bundled voice manifest is valid JSON, checked by the tests");
        assert_eq!(m.id, PACK, "the bundled voice manifest names this pack");
        m
    })
}
fn for_this_platform(platform: &str) -> bool {
    platform == "all" || platform == PLATFORM
}
/// The archives this build downloads: its platform's runtime, then the model.
pub fn archives() -> Vec<Archive> {
    manifest()
        .archives
        .iter()
        .filter(|a| for_this_platform(&a.platform))
        .cloned()
        .collect()
}
pub fn download_bytes() -> u64 {
    manifest()
        .archives
        .iter()
        .filter(|a| for_this_platform(&a.platform))
        .map(|a| a.size)
        .sum()
}
pub fn assets() -> Vec<Asset> {
    manifest()
        .files
        .iter()
        .filter(|a| for_this_platform(&a.platform))
        .cloned()
        .collect()
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct EngineSettings {
    pub threads: u32,
    pub cache_mb: u32,
    pub timeout_seconds: u32,
    pub fallback: bool,
    pub recommendations_dismissed: bool,
}
impl Default for EngineSettings {
    fn default() -> Self {
        Self {
            threads: 2,
            cache_mb: 128,
            timeout_seconds: 10,
            fallback: true,
            recommendations_dismissed: false,
        }
    }
}
impl EngineSettings {
    pub fn normalized(mut self) -> Self {
        self.threads = self.threads.clamp(1, 4);
        self.cache_mb = self.cache_mb.min(512);
        self.timeout_seconds = self.timeout_seconds.clamp(3, 15);
        self
    }
}
pub struct Library {
    pub root: PathBuf,
    pub settings: EngineSettings,
    pub verified: bool,
    pub error: Option<crate::error::AppError>,
    pub progress: Value,
    pub busy: bool,
    pub metrics: Value,
}
pub struct Manager {
    pub inner: Mutex<Library>,
    pub cancel: AtomicBool,
    pub shutdown: AtomicBool,
}
pub type SharedLibrary = Arc<Manager>;
impl Manager {
    /// The library status, even after a panic on another thread.
    // WHY: the lock guards plain status fields (paths, flags, progress), which stay meaningful if another thread
    // panicked while holding it; recovering avoids turning one failed install into a crash on every status read.
    pub fn library(&self) -> std::sync::MutexGuard<'_, Library> {
        self.inner
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
    pub fn new(root: PathBuf, settings: EngineSettings) -> SharedLibrary {
        Arc::new(Self {
            inner: Mutex::new(Library {
                root,
                settings,
                verified: false,
                error: None,
                progress: Value::Null,
                busy: false,
                metrics: Value::Null,
            }),
            cancel: AtomicBool::new(false),
            shutdown: AtomicBool::new(false),
        })
    }
    pub fn stopped(&self) -> bool {
        self.cancel.load(Ordering::SeqCst) || self.shutdown.load(Ordering::SeqCst)
    }
    pub fn progress(&self, phase: &str, done: u64, total: u64) {
        if let Ok(mut l) = self.inner.lock() {
            l.progress = json!({"phase":phase,"done":done,"total":total});
        }
    }
    pub fn verify(&self) -> crate::error::CommandResult<bool> {
        let root = self
            .inner
            .lock()
            .map_err(|_| "Voice library lock failed")?
            .root
            .clone();
        if !root.join(PACK).exists() {
            self.library().verified = false;
            return Ok(false);
        }
        let result = verify_pack(&root.join(PACK), || self.shutdown.load(Ordering::SeqCst));
        let mut l = self.library();
        l.verified = result.is_ok();
        l.error = result.as_ref().err().cloned();
        result.map(|_| true)
    }
    pub fn status(&self) -> Value {
        let l = self.library();
        let pack = l.root.join(PACK);
        let upgrade = l.verified && runtime_update(&pack).is_some();
        json!({"packId":PACK,"installed":l.verified,"present":pack.exists(),"runtimeUpgradeAvailable":upgrade,"root":l.root,"settings":l.settings,"busy":l.busy,"progress":l.progress,"error":l.error.as_ref().map(|e| &e.message),"errorPresentation":l.error.as_ref().and_then(|e| e.presentation.as_ref()),"metrics":l.metrics,"downloadBytes":if upgrade {archives()[0].size} else {download_bytes()},"installedBytes":if l.verified{assets().iter().filter(|a| !a.legacy_optional || pack.join(&a.target).is_file()).map(|f|f.size).sum::<u64>()}else{0},"cacheBytes":cache_files(&l.root.join("cache")).iter().map(|(_,s,_)|s).sum::<u64>(),"voices":library_voices(l.verified)})
    }
}
/// Reject junctions/symlinks in every existing ancestor, including a user-selected storage path.
pub fn safe_path(path: &Path) -> crate::error::CommandResult<()> {
    if !path.is_absolute() {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            crate::localization::LocalizedMessage::VoiceStorageAbsolute,
        ));
    }
    for p in path.ancestors() {
        if let Ok(m) = fs::symlink_metadata(p) {
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                if m.file_attributes() & 0x400 != 0 {
                    return Err(AppError::localized(
                        ErrorCode::InvalidInput,
                        crate::localization::LocalizedMessage::VoiceStorageJunctions,
                    ));
                }
            }
            if m.file_type().is_symlink() {
                return Err(AppError::localized(
                    ErrorCode::InvalidInput,
                    crate::localization::LocalizedMessage::VoiceStorageSymlinks,
                ));
            }
        }
    }
    #[cfg(windows)]
    if path.to_string_lossy().starts_with(r"\\") {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            crate::localization::LocalizedMessage::VoiceStorageLocal,
        ));
    }
    Ok(())
}
pub fn owned(root: &Path, create: bool) -> crate::error::CommandResult<()> {
    safe_path(root)?;
    if root.exists() {
        let marker = fs::read_to_string(root.join(".frameshift-voice-library"));
        if marker.as_deref().ok() != Some(MARKER) {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                crate::localization::LocalizedMessage::VoiceStorageNotOwned,
            ));
        }
    } else if create {
        fs::create_dir_all(root).map_err(|e| e.to_string())?;
        fs::write(root.join(".frameshift-voice-library"), MARKER).map_err(|e| e.to_string())?;
    } else {
        return Err("Voice storage has not been created".into());
    }
    Ok(())
}
pub fn hash_file(path: &Path) -> crate::error::CommandResult<String> {
    safe_path(path)?;
    let mut r = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hash = Sha256::new();
    let mut b = [0u8; 64 * 1024];
    loop {
        let n = r.read(&mut b).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hash.update(&b[..n]);
    }
    Ok(format!("{:x}", hash.finalize()))
}
pub fn verify_pack(pack: &Path, stop: impl Fn() -> bool) -> crate::error::CommandResult<()> {
    verify_assets(pack, stop, false)
}

fn runtime_update(pack: &Path) -> Option<Asset> {
    assets().into_iter().find(|asset| {
        asset.legacy_optional
            && fs::symlink_metadata(pack.join(&asset.target))
                .is_err_and(|error| error.kind() == std::io::ErrorKind::NotFound)
    })
}

#[cfg(feature = "desktop")]
pub fn verify_runtime(pack: &Path, require_utf8: bool) -> crate::error::CommandResult<()> {
    let update = runtime_update(pack);
    if require_utf8 && update.is_some() {
        return Err("Update the Supertonic runtime in Voice Library to use this speech.".into());
    }
    for asset in assets()
        .into_iter()
        .filter(|asset| asset.target.starts_with("runtime/"))
    {
        if update
            .as_ref()
            .is_some_and(|missing| missing.target == asset.target)
        {
            continue;
        }
        if hash_file(&pack.join(&asset.target))? != asset.sha256 {
            return Err("Supertonic runtime failed integrity verification.".into());
        }
    }
    Ok(())
}

fn verify_assets(
    pack: &Path,
    stop: impl Fn() -> bool,
    installing: bool,
) -> crate::error::CommandResult<()> {
    for a in assets() {
        if stop() {
            return Err("Voice verification cancelled".into());
        }
        let p = pack.join(&a.target);
        if a.legacy_optional
            && !installing
            && fs::symlink_metadata(&p)
                .is_err_and(|error| error.kind() == std::io::ErrorKind::NotFound)
        {
            continue;
        }
        if fs::metadata(&p).map(|m| m.len()).unwrap_or(0) != a.size || hash_file(&p)? != a.sha256 {
            return Err(format!(
                "Voice pack is missing or corrupt: {}. Reinstall the pack.",
                a.target
            )
            .into());
        }
    }
    Ok(())
}
pub fn archive_path_ok(path: &Path) -> bool {
    !path.as_os_str().is_empty()
        && path.components().all(|c| matches!(c, Component::Normal(_)))
        && !path.to_string_lossy().contains(['\\', ':'])
}
fn unpack(
    archive: &Path,
    stage: &Path,
    stop: impl Fn() -> bool,
) -> crate::error::CommandResult<()> {
    let input = fs::File::open(archive).map_err(|e| e.to_string())?;
    let mut tar = tar::Archive::new(bzip2::read::BzDecoder::new(input));
    let expected = assets();
    let mut seen = BTreeSet::new();
    for entry in tar.entries().map_err(|e| e.to_string())? {
        if stop() {
            return Err("Voice installation cancelled".into());
        }
        let mut e = entry.map_err(|e| e.to_string())?;
        let p = e.path().map_err(|e| e.to_string())?.into_owned();
        if !archive_path_ok(&p) {
            return Err("Unsafe path in voice archive".into());
        }
        let kind = e.header().entry_type();
        if kind.is_dir() {
            continue;
        }
        if !kind.is_file() {
            return Err("Links and special files are not allowed in voice archives".into());
        }
        let name = p.to_string_lossy().replace('\\', "/");
        let Some(a) = expected.iter().find(|a| a.source == name) else {
            continue;
        };
        if !seen.insert(name) || e.size() != a.size {
            return Err("Invalid or duplicate voice asset".into());
        }
        let dest = stage.join(&a.target);
        fs::create_dir_all(dest.parent().unwrap()).map_err(|e| e.to_string())?;
        let mut out = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&dest)
            .map_err(|e| e.to_string())?;
        std::io::copy(&mut e, &mut out).map_err(|e| e.to_string())?;
        out.sync_all().map_err(|e| e.to_string())?;
        drop(out);
        if hash_file(&dest)? != a.sha256 {
            return Err("Extracted voice file failed integrity verification".into());
        }
        // WHY: the Linux runner is an executable; keep the archive's execute bits, never write or set-id bits.
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = e.header().mode().map_err(|e| e.to_string())?;
            fs::set_permissions(&dest, fs::Permissions::from_mode(0o644 | (mode & 0o111)))
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
/// Writes the files FrameShift ships itself into the staged pack, checked against the manifest like the rest.
fn write_bundled(stage: &Path) -> crate::error::CommandResult<()> {
    for a in assets().iter().filter(|a| a.source.starts_with("bundled:")) {
        if a.source != BUNDLED_VOICE_STYLES {
            return Err(format!("Unknown bundled voice asset {}", a.source).into());
        }
        let dest = stage.join(&a.target);
        fs::create_dir_all(dest.parent().ok_or("Bundled asset has no folder")?)
            .map_err(|e| e.to_string())?;
        fs::write(&dest, VOICE_STYLES).map_err(|e| e.to_string())?;
        if hash_file(&dest)? != a.sha256 {
            return Err("Bundled voice styles failed integrity verification".into());
        }
    }
    Ok(())
}

fn download(
    manager: &Manager,
    url: &str,
    size: u64,
    digest: &str,
    dest: &Path,
    offset: u64,
    download_total: u64,
) -> crate::error::CommandResult<()> {
    let policy = reqwest::redirect::Policy::custom(|a| {
        let host = a.url().host_str().unwrap_or("");
        if a.previous().len() < 5
            && a.url().scheme() == "https"
            && [
                "github.com",
                "release-assets.githubusercontent.com",
                "objects.githubusercontent.com",
            ]
            .contains(&host)
        {
            a.follow()
        } else {
            a.error("Untrusted voice download redirect")
        }
    });
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| e.to_string())?;
    rt.block_on(async {
        async fn cancellable<T>(
            manager: &Manager,
            f: impl std::future::Future<Output = Result<T, reqwest::Error>>,
        ) -> Result<T, String> {
            let mut f = std::pin::pin!(f);
            loop {
                if manager.stopped() {
                    return Err("Voice installation cancelled".into());
                }
                if let Ok(r) =
                    tokio::time::timeout(std::time::Duration::from_millis(100), &mut f).await
                {
                    return r.map_err(|e| format!("Voice download failed: {e}"));
                }
            }
        }
        let client =
            crate::http::client("voice pack download", std::time::Duration::from_secs(600))
                .redirect(policy)
                .connect_timeout(std::time::Duration::from_secs(10))
                .read_timeout(std::time::Duration::from_secs(15))
                .build()
                .map_err(|e| e.to_string())?;
        let mut response = cancellable(manager, client.get(url).send())
            .await?
            .error_for_status()
            .map_err(|e| e.to_string())?;
        let mut out = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(dest)
            .map_err(|e| e.to_string())?;
        let mut total = 0;
        while let Some(buffer) = cancellable(manager, response.chunk()).await? {
            total += buffer.len() as u64;
            if total > size {
                return Err("Voice download exceeded its manifest size".into());
            }
            out.write_all(&buffer).map_err(|e| e.to_string())?;
            manager.progress("Downloading", offset + total, download_total);
        }
        out.sync_all().map_err(|e| e.to_string())?;
        if total != size || hash_file(dest)? != digest {
            return Err("Downloaded voice archive failed SHA-256 verification".into());
        }
        Ok(())
    })
}
pub fn install(
    manager: &Manager,
    imports: Option<Vec<PathBuf>>,
) -> crate::error::CommandResult<()> {
    let root = manager.library().root.clone();
    owned(&root, true)?;
    let pack = root.join(PACK);
    let update = pack.is_dir().then(|| runtime_update(&pack)).flatten();
    if pack.exists() && update.is_none() {
        return Err("Remove the existing unused pack before reinstalling".into());
    }
    let mut archives = archives();
    if update.is_some() {
        verify_pack(&pack, || manager.stopped())?;
        archives.truncate(1);
    }
    if imports.as_ref().is_some_and(|v| v.len() != archives.len()) {
        return Err(if update.is_some() {
            "Select the original Windows runtime archive"
        } else {
            "Select both original runtime and model archives"
        }
        .into());
    }
    let total = archives.iter().map(|archive| archive.size).sum();
    let stage = root.join(format!(
        ".install-{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
    ));
    fs::create_dir(&stage).map_err(|e| e.to_string())?;
    let result = (|| {
        let mut offset = 0;
        for (
            i,
            Archive {
                url,
                size,
                sha256: digest,
                ..
            },
        ) in archives.iter().enumerate()
        {
            let archive = if let Some(paths) = &imports {
                let p = paths
                    .iter()
                    .find(|p| {
                        p.file_name()
                            .is_some_and(|n| n == url.rsplit('/').next().unwrap())
                    })
                    .ok_or("Select the original, unmodified archive filenames")?;
                safe_path(p)?;
                if fs::metadata(p).map(|m| m.len()).unwrap_or(0) != *size {
                    return Err(
                        "Imported archive is not the trusted pinned pack (SHA-256 mismatch)".into(),
                    );
                }
                let imported = stage.join(format!("archive-{i}.part"));
                let mut input = fs::File::open(p).map_err(|e| e.to_string())?;
                let mut out = fs::OpenOptions::new()
                    .write(true)
                    .create_new(true)
                    .open(&imported)
                    .map_err(|e| e.to_string())?;
                let mut buffer = [0u8; 64 * 1024];
                let mut copied = 0u64;
                loop {
                    if manager.stopped() {
                        return Err("Voice installation cancelled".into());
                    }
                    let n = input.read(&mut buffer).map_err(|e| e.to_string())?;
                    if n == 0 {
                        break;
                    }
                    copied += n as u64;
                    if copied > *size {
                        return Err("Imported archive exceeded its manifest size".into());
                    }
                    out.write_all(&buffer[..n]).map_err(|e| e.to_string())?;
                }
                out.sync_all().map_err(|e| e.to_string())?;
                drop(out);
                if copied != *size || hash_file(&imported)? != *digest {
                    return Err(
                        "Imported archive is not the trusted pinned pack (SHA-256 mismatch)".into(),
                    );
                }
                imported
            } else {
                let p = stage.join(format!("archive-{i}.part"));
                download(manager, url, *size, digest, &p, offset, total)?;
                p
            };
            manager.progress("Verifying and extracting", offset, total);
            unpack(&archive, &stage, || manager.stopped())?;
            offset += size;
            fs::remove_file(&archive).map_err(|e| e.to_string())?;
        }
        if let Some(asset) = update {
            if manager.stopped() {
                return Err("Voice installation cancelled".into());
            }
            let source = stage.join(&asset.target);
            let target = pack.join(&asset.target);
            if hash_file(&source)? != asset.sha256 {
                return Err("Extracted voice file failed integrity verification".into());
            }
            safe_path(&target)?;
            // Publish the already verified file atomically on the same filesystem.
            fs::hard_link(source, target).map_err(|error| error.to_string())?;
            return Ok(());
        }
        write_bundled(&stage)?;
        verify_assets(&stage, || manager.stopped(), true)?;
        if manager.stopped() {
            return Err("Voice installation cancelled".into());
        }
        fs::write(
            stage.join("ATTRIBUTION.txt"),
            include_str!("../../data/voices/ATTRIBUTION.txt"),
        )
        .map_err(|e| e.to_string())?;
        fs::write(
            stage.join("LICENSE-OpenRAIL-M.txt"),
            include_str!("../../data/licenses/Supertonic-3-OpenRAIL-M.txt"),
        )
        .map_err(|e| e.to_string())?;
        fs::rename(&stage, root.join(PACK)).map_err(|e| e.to_string())?;
        // WHY: the new pack is installed either way; a Kokoro pack that cannot go only costs disk space.
        if let Err(error) = remove_legacy_pack(&root) {
            tracing::warn!(%error, "Kept the Kokoro voice pack that Supertonic replaced");
        }
        Ok(())
    })();
    if stage.exists() {
        safe_path(&stage)?;
        fs::remove_dir_all(&stage).map_err(|e| e.to_string())?;
    }
    result
}
/// Removes the Kokoro pack Supertonic replaced (about 183 MiB). Its manifest is gone, so instead of checking every
/// file it checks the layout every Kokoro pack had: `ATTRIBUTION.txt`, `model/` and `runtime/`, holding only plain
/// files and folders. Anything else means the commander put files there, and the pack is kept.
fn remove_legacy_pack(root: &Path) -> crate::error::CommandResult<()> {
    let pack = root.join(LEGACY_PACK);
    if !pack.exists() {
        return Ok(());
    }
    safe_path(&pack)?;
    fn plain(dir: &Path) -> crate::error::CommandResult<()> {
        for e in fs::read_dir(dir).map_err(|e| e.to_string())? {
            let e = e.map_err(|e| e.to_string())?;
            let kind = e.file_type().map_err(|e| e.to_string())?;
            if kind.is_dir() {
                plain(&e.path())?
            } else if !kind.is_file() {
                return Err("The Kokoro pack contains links or special files".into());
            }
        }
        Ok(())
    }
    for e in fs::read_dir(&pack).map_err(|e| e.to_string())? {
        let e = e.map_err(|e| e.to_string())?;
        let kind = e.file_type().map_err(|e| e.to_string())?;
        let name = e.file_name();
        match name.to_str() {
            Some("ATTRIBUTION.txt") if kind.is_file() => {}
            Some("model" | "runtime") if kind.is_dir() => plain(&e.path())?,
            _ => return Err("The Kokoro pack contains files FrameShift did not install".into()),
        }
    }
    fs::remove_dir_all(&pack).map_err(|e| e.to_string())?;
    Ok(())
}
pub fn remove(root: &Path) -> crate::error::CommandResult<()> {
    owned(root, false)?;
    let pack = root.join(PACK);
    safe_path(&pack)?;
    // User additions are never removed with a managed pack.
    let expected: BTreeSet<String> = assets()
        .iter()
        .map(|a| a.target.clone())
        .chain(["ATTRIBUTION.txt".into(), "LICENSE-OpenRAIL-M.txt".into()])
        .collect();
    fn check(
        dir: &Path,
        base: &Path,
        expected: &BTreeSet<String>,
    ) -> crate::error::CommandResult<()> {
        for e in fs::read_dir(dir).map_err(|e| e.to_string())? {
            let p = e.map_err(|e| e.to_string())?.path();
            safe_path(&p)?;
            if p.is_dir() {
                check(&p, base, expected)?
            } else if !expected.contains(
                &p.strip_prefix(base)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/"),
            ) {
                return Err(AppError::localized(
                    ErrorCode::Refused,
                    crate::localization::LocalizedMessage::VoiceUserFiles,
                ));
            }
        }
        Ok(())
    }
    if pack.exists() {
        check(&pack, &pack, &expected)?;
        fs::remove_dir_all(pack).map_err(|e| e.to_string())?;
    }
    Ok(())
}
pub fn cache_files(root: &Path) -> Vec<(PathBuf, u64, std::time::SystemTime)> {
    if safe_path(root).is_err() {
        return vec![];
    }
    fs::read_dir(root)
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .filter_map(|e| {
            let p = e.path();
            let name = p.file_stem()?.to_str()?;
            if name.len() != 64
                || !name.bytes().all(|b| b.is_ascii_hexdigit())
                || p.extension()?.to_str()? != "wav"
                || safe_path(&p).is_err()
            {
                return None;
            }
            let m = e.metadata().ok()?;
            if !m.is_file() {
                return None;
            }
            Some((p, m.len(), m.modified().ok()?))
        })
        .collect()
}
pub fn trim_cache(root: &Path, limit: u64) -> crate::error::CommandResult<()> {
    owned(root, false)?;
    let mut files = cache_files(&root.join("cache"));
    files.sort_by_key(|f| f.2);
    let mut size: u64 = files.iter().map(|f| f.1).sum();
    for (p, n, _) in files {
        if size <= limit {
            break;
        }
        safe_path(&p)?;
        fs::remove_file(p).map_err(|e| e.to_string())?;
        size = size.saturating_sub(n);
    }
    Ok(())
}
/// Cached audio is keyed by everything that changes it, so a new pack, voice or language never replays old audio.
pub fn cache_key(text: &str, voice: &str, language: &str, rate: i32, threads: u32) -> String {
    format!(
        "{:x}",
        Sha256::digest(
            serde_json::to_vec(&(PACK, voice, language, text, rate, threads, "pcm16-boost-v3"))
                .expect("a tuple of strings and numbers serializes")
        )
    )
}
/// Elite Intel's Supertonic cast (`SupertonicVoices` there): stored name, sid in `voice.bin`, display name, male.
/// The stored names are Elite Intel's, so a name means the same speaker in both apps. Sids must match the
/// bundled `voice.bin`.
const VOICES: [(&str, u8, &str, bool); 45] = [
    ("F1", 0, "Astra", false),
    ("F2", 1, "Lyra", false),
    ("F3", 2, "Vesper", false),
    ("F4", 3, "Nyx", false),
    ("F5", 4, "Solara", false),
    ("M1", 5, "Orion", true),
    ("M2", 6, "Atlas", true),
    ("M3", 7, "Rook", true),
    ("M4", 8, "Cassian", true),
    ("M5", 9, "Draven", true),
    ("ALLOY", 10, "Alloy", false),
    ("AOEDE", 11, "Aoede", false),
    ("BELLA", 12, "Bella", false),
    ("HEART", 13, "Heart", false),
    ("JESSICA", 14, "Jessica", false),
    ("KORE", 15, "Kore", false),
    ("NICOLE", 16, "Nicole", false),
    ("NOVA", 17, "Nova", false),
    ("RIVER", 18, "River", false),
    ("SARAH", 19, "Sarah", false),
    ("SKY", 20, "Sky", false),
    ("ADAM", 21, "Adam", true),
    ("ECHO", 22, "Echo", true),
    ("ERIC", 23, "Eric", true),
    ("FENRIR", 24, "Fenrir", true),
    ("LIAM", 25, "Liam", true),
    ("MICHAEL", 26, "Michael", true),
    ("ONYX", 27, "Onyx", true),
    ("PUCK", 28, "Puck", true),
    ("ALICE", 29, "Alice", false),
    ("EMMA", 30, "Emma", false),
    ("ISABELLA", 31, "Isabella", false),
    ("LILY", 32, "Lily", false),
    ("DANIEL", 33, "Daniel", true),
    ("FABLE", 34, "Fable", true),
    ("GEORGE", 35, "George", true),
    ("LEWIS", 36, "Lewis", true),
    ("ES_ALEX", 37, "Alejandro", true),
    ("FR_SIWIS", 38, "Siwis", false),
    ("HI_ALPHA", 39, "Alpha", false),
    ("HI_BETA", 40, "Beta", false),
    ("HI_OMEGA", 41, "Omega", true),
    ("HI_PSI", 42, "Psi", true),
    ("IT_NICOLA", 43, "Nicola", true),
    ("PT_ALEX", 44, "Alexandre", true),
];
pub const VOICE_PREFIX: &str = "supertonic:";
/// The voices a new install speaks with, chosen by the user: Draven (rate +3) for the male categories and Emma
/// (rate 0) for Exobiology.
pub const DEFAULT_MALE_VOICE: &str = "supertonic:M5";
pub const DEFAULT_MALE_RATE: i32 = 3;
pub const DEFAULT_FEMALE_VOICE: &str = "supertonic:EMMA";
/// The sid of a Supertonic voice id (`supertonic:GEORGE`).
pub fn speaker(voice: &str) -> Option<u8> {
    let name = voice.strip_prefix(VOICE_PREFIX)?;
    VOICES.iter().find(|v| v.0 == name).map(|v| v.1)
}
/// A voice saved before Supertonic replaced Kokoro becomes the Supertonic voice fitted to it (`kokoro:bm_george`
/// is `supertonic:GEORGE`); a Kokoro voice with no fitted twin becomes the default voice. Other ids are kept.
pub fn migrated_voice(voice: &str) -> String {
    let Some(kokoro) = voice.strip_prefix("kokoro:") else {
        return voice.into();
    };
    let name = kokoro
        .split_once('_')
        .map_or(kokoro, |(_, name)| name)
        .to_ascii_uppercase();
    if VOICES.iter().any(|v| v.0 == name) {
        format!("{VOICE_PREFIX}{name}")
    } else {
        String::new()
    }
}
pub fn library_voices(installed: bool) -> Vec<Value> {
    let download = download_bytes();
    VOICES
        .iter()
        .map(|(name, _, display, male)| {
            json!({"id":format!("{VOICE_PREFIX}{name}"),"name":format!("{display} · Supertonic"),"provider":"Supertonic","language":"Multilingual","accent":"","gender":if *male {"Male"} else {"Female"},"installed":installed,"downloadBytes":download})
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "imports the real upstream archives; set FRAMESHIFT_VOICE_ARCHIVES to their folder"]
    fn real_archives_install_a_verified_pack_on_this_platform() {
        let folder = PathBuf::from(std::env::var("FRAMESHIFT_VOICE_ARCHIVES").unwrap());
        let imports = archives()
            .iter()
            .map(|a| folder.join(a.url.rsplit('/').next().unwrap()))
            .collect();
        let root = std::env::temp_dir().join(format!("fs-voice-{}", std::process::id()));
        let manager = Manager::new(root.clone(), EngineSettings::default());
        let installed = install(&manager, Some(imports));
        let verified = manager.verify();
        let pack = root.join(PACK);
        #[cfg(unix)]
        let runner_mode = {
            use std::os::unix::fs::PermissionsExt;
            fs::metadata(pack.join("runtime/sherpa-onnx-offline-tts"))
                .map(|m| m.permissions().mode() & 0o777)
        };
        let styles = fs::read(pack.join("model/voice.bin"));
        let _ = fs::remove_dir_all(&root);
        installed.unwrap();
        assert_eq!(verified, Ok(true));
        assert_eq!(
            styles.unwrap(),
            VOICE_STYLES,
            "Elite Intel's voice.bin, not upstream's"
        );
        #[cfg(unix)]
        assert_eq!(runner_mode.unwrap(), 0o755);
    }
    #[test]
    fn catalogue_matches_elite_intel_sids() {
        let v = library_voices(false);
        assert_eq!(v.len(), 45);
        assert!(VOICES
            .iter()
            .enumerate()
            .all(|(i, v)| usize::from(v.1) == i));
        assert_eq!(speaker("supertonic:GEORGE"), Some(35));
        assert_eq!(speaker("supertonic:F1"), Some(0));
        assert_eq!(v.iter().filter(|v| v["gender"] == "Male").count(), 22);
        assert!(speaker("supertonic:invented").is_none());
        assert!(speaker("GEORGE").is_none());
    }
    #[test]
    fn saved_kokoro_voices_become_their_fitted_supertonic_twins() {
        assert_eq!(migrated_voice("kokoro:bm_george"), "supertonic:GEORGE");
        assert_eq!(migrated_voice("kokoro:af_heart"), "supertonic:HEART");
        assert_eq!(migrated_voice("kokoro:am_santa"), "");
        assert_eq!(migrated_voice("windows-voice-token"), "windows-voice-token");
        assert_eq!(migrated_voice("supertonic:NOVA"), "supertonic:NOVA");
    }
    #[test]
    fn bundled_voice_styles_match_the_manifest() {
        let bundled = assets()
            .into_iter()
            .find(|a| a.source == BUNDLED_VOICE_STYLES)
            .expect("the manifest lists the bundled voice styles");
        assert_eq!(bundled.target, "model/voice.bin");
        assert_eq!(bundled.size, VOICE_STYLES.len() as u64);
        assert_eq!(
            format!("{:x}", Sha256::digest(VOICE_STYLES)),
            bundled.sha256
        );
    }
    fn legacy_pack(name: &str) -> (PathBuf, PathBuf) {
        let root = std::env::temp_dir().join(format!("fs-legacy-{name}-{}", std::process::id()));
        let pack = root.join(LEGACY_PACK);
        fs::create_dir_all(pack.join("model/espeak-ng-data")).unwrap();
        fs::create_dir_all(pack.join("runtime")).unwrap();
        fs::write(pack.join("ATTRIBUTION.txt"), "a").unwrap();
        fs::write(pack.join("model/model.int8.onnx"), "m").unwrap();
        fs::write(pack.join("model/espeak-ng-data/en_dict"), "d").unwrap();
        fs::write(pack.join("runtime/sherpa-onnx-offline-tts.exe"), "r").unwrap();
        (root, pack)
    }
    #[test]
    fn the_kokoro_pack_is_removed_when_it_holds_only_what_frameshift_installed() {
        let (root, pack) = legacy_pack("clean");
        let removed = remove_legacy_pack(&root);
        let gone = !pack.exists();
        fs::remove_dir_all(&root).unwrap();
        assert_eq!(removed, Ok(()));
        assert!(gone);
        assert_eq!(remove_legacy_pack(&root), Ok(()), "no pack, nothing to do");
    }
    #[test]
    fn the_kokoro_pack_is_kept_when_the_commander_added_files() {
        let (root, pack) = legacy_pack("user");
        fs::write(pack.join("my-notes.txt"), "mine").unwrap();
        let removed = remove_legacy_pack(&root);
        let kept = pack.join("my-notes.txt").exists();
        fs::remove_dir_all(&root).unwrap();
        assert!(removed.is_err());
        assert!(kept);
    }
    #[cfg(unix)]
    #[test]
    fn the_kokoro_pack_is_kept_when_it_holds_a_link() {
        let (root, pack) = legacy_pack("link");
        std::os::unix::fs::symlink(&root, pack.join("model/elsewhere")).unwrap();
        let removed = remove_legacy_pack(&root);
        let kept = pack.exists();
        fs::remove_dir_all(&root).unwrap();
        assert!(removed.is_err());
        assert!(kept);
    }
    #[test]
    fn cache_is_settings_sensitive() {
        let k = cache_key("Hello", "supertonic:EMMA", "en", 0, 2);
        for other in [
            cache_key("hello", "supertonic:EMMA", "en", 0, 2),
            cache_key("Hello", "supertonic:GEORGE", "en", 0, 2),
            cache_key("Hello", "supertonic:EMMA", "de", 0, 2),
            cache_key("Hello", "supertonic:EMMA", "en", 1, 2),
            cache_key("Hello", "supertonic:EMMA", "en", 0, 1),
        ] {
            assert_ne!(k, other)
        }
    }
    #[test]
    fn rejects_traversal() {
        for p in ["../model", "/model", "C:/model", "a/../../b", "a\\..\\x"] {
            assert!(!archive_path_ok(Path::new(p)), "{p}")
        }
        assert!(archive_path_ok(Path::new("model/tts.json")));
    }
    #[test]
    fn refuses_unowned_storage() {
        let t = tempfile::tempdir().unwrap();
        assert!(owned(t.path(), true).is_err());
        let root = t.path().join("owned");
        owned(&root, true).unwrap();
        assert!(remove(&root).is_ok());
        fs::create_dir(root.join(PACK)).unwrap();
        fs::write(root.join(PACK).join("personal.txt"), "keep").unwrap();
        assert!(remove(&root).is_err());
        assert!(root.join(PACK).join("personal.txt").exists());
    }
    #[test]
    fn missing_corrupt_and_interrupted_are_not_installed() {
        let t = tempfile::tempdir().unwrap();
        let root = t.path().join("library");
        let m = Manager::new(root, EngineSettings::default());
        assert!(!m.verify().unwrap());
        m.cancel.store(true, Ordering::SeqCst);
        assert!(install(&m, Some(vec![])).is_err());
        assert!(!m.inner.lock().unwrap().verified);
        assert!(verify_pack(t.path(), || false).is_err());
    }
    #[test]
    fn settings_are_bounded() {
        let s = EngineSettings {
            threads: 99,
            cache_mb: 999,
            timeout_seconds: 99,
            fallback: true,
            ..Default::default()
        }
        .normalized();
        assert_eq!((s.threads, s.cache_mb, s.timeout_seconds), (4, 512, 15));
    }
    #[test]
    fn manifest_has_one_runner_per_platform_and_pinned_files() {
        let m = manifest();
        for platform in ["windows", "linux"] {
            let runners = m
                .files
                .iter()
                .filter(|f| {
                    f.platform == platform
                        && f.target.starts_with("runtime/sherpa-onnx-offline-tts")
                })
                .count();
            assert_eq!(runners, 1, "{platform}");
        }
        assert_eq!(archives().len(), 2);
        assert!(m
            .files
            .iter()
            .all(|a| archive_path_ok(Path::new(&a.target)) && a.sha256.len() == 64));
        assert!(m.archives.iter().all(|a| a
            .url
            .starts_with("https://github.com/k2-fsa/sherpa-onnx/releases/download/")));
    }
    #[test]
    fn archive_links_are_rejected_before_extraction() {
        let dir = tempfile::tempdir().unwrap();
        let archive = dir.path().join("bad.bz2");
        let writer = bzip2::write::BzEncoder::new(
            fs::File::create(&archive).unwrap(),
            bzip2::Compression::fast(),
        );
        let mut builder = tar::Builder::new(writer);
        let mut header = tar::Header::new_gnu();
        header.set_entry_type(tar::EntryType::Symlink);
        header.set_size(0);
        header.set_mode(0o777);
        header.set_link_name("../outside").unwrap();
        header.set_cksum();
        builder
            .append_data(&mut header, "safe-name", std::io::empty())
            .unwrap();
        builder.into_inner().unwrap().finish().unwrap();
        let stage = dir.path().join("stage");
        fs::create_dir(&stage).unwrap();
        assert!(unpack(&archive, &stage, || false)
            .unwrap_err()
            .message
            .contains("Links"));
        assert!(!dir.path().join("outside").exists());
    }
    #[test]
    fn cache_eviction_preserves_user_files_and_uses_owned_root() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("owned");
        owned(&root, true).unwrap();
        let cache = root.join("cache");
        fs::create_dir(&cache).unwrap();
        fs::write(cache.join(format!("{}.wav", "a".repeat(64))), [1u8; 256]).unwrap();
        fs::write(cache.join("personal.wav"), "keep").unwrap();
        trim_cache(&root, 0).unwrap();
        assert_eq!(cache_files(&cache).len(), 0);
        assert_eq!(
            fs::read_to_string(cache.join("personal.wav")).unwrap(),
            "keep"
        );
    }
}
