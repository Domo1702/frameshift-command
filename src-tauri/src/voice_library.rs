//! Managed, pinned offline assets. This module never processes a journal or schedules speech.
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
        Arc, Mutex,
    },
};

pub const PACK: &str = "kokoro-1.0-int8-sherpa-1.12.38";
const MARKER: &str = "FrameShift managed voice storage v1\n";
pub const ARCHIVES: [(&str, u64, &str); 2] = [
    ("https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.38/sherpa-onnx-v1.12.38-win-x64-shared-MT-Release.tar.bz2", 23_274_700, "44ce8c15c90927dde99d36949ee897675cf38e6a60e0ba1a2e8673e8a5e4dcb6"),
    ("https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_0.tar.bz2", 132_353_410, "72c347230107ef8a31098ec4d468a605244beef5f1ed00db97efa13518800653"),
];
#[derive(Clone, Deserialize)]
pub struct Asset {
    pub source: String,
    pub target: String,
    pub size: u64,
    pub sha256: String,
}
#[derive(Deserialize)]
struct Manifest {
    id: String,
    files: Vec<Asset>,
}
pub fn assets() -> Vec<Asset> {
    let m: Manifest = serde_json::from_str(include_str!("../../data/voices/kokoro-v1.json"))
        .expect("bundled voice manifest");
    assert_eq!(m.id, PACK);
    m.files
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
    pub error: Option<String>,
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
    pub fn verify(&self) -> Result<bool, String> {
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
        json!({"packId":PACK,"installed":l.verified,"present":l.root.join(PACK).exists(),"root":l.root,"settings":l.settings,"busy":l.busy,"progress":l.progress,"error":l.error,"metrics":l.metrics,"downloadBytes":ARCHIVES.iter().map(|a|a.1).sum::<u64>(),"installedBytes":if l.verified{assets().iter().map(|f|f.size).sum::<u64>()}else{0},"cacheBytes":cache_files(&l.root.join("cache")).iter().map(|(_,s,_)|s).sum::<u64>(),"voices":library_voices(l.verified)})
    }
}
/// Reject junctions/symlinks in every existing ancestor, including a user-selected storage path.
pub fn safe_path(path: &Path) -> Result<(), String> {
    if !path.is_absolute() {
        return Err("Select an absolute local storage path".into());
    }
    for p in path.ancestors() {
        if let Ok(m) = fs::symlink_metadata(p) {
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                if m.file_attributes() & 0x400 != 0 {
                    return Err("Voice storage cannot contain junctions or symbolic links".into());
                }
            }
            if m.file_type().is_symlink() {
                return Err("Voice storage cannot contain symbolic links".into());
            }
        }
    }
    #[cfg(windows)]
    if path.to_string_lossy().starts_with(r"\\") {
        return Err("Use a local disk for voice storage".into());
    }
    Ok(())
}
pub fn owned(root: &Path, create: bool) -> Result<(), String> {
    safe_path(root)?;
    if root.exists() {
        let marker = fs::read_to_string(root.join(".frameshift-voice-library"));
        if marker.as_deref().ok() != Some(MARKER) {
            return Err(
                "This folder is not owned by the voice library. Choose another folder.".into(),
            );
        }
    } else if create {
        fs::create_dir_all(root).map_err(|e| e.to_string())?;
        fs::write(root.join(".frameshift-voice-library"), MARKER).map_err(|e| e.to_string())?;
    } else {
        return Err("Voice storage has not been created".into());
    }
    Ok(())
}
pub fn hash_file(path: &Path) -> Result<String, String> {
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
pub fn verify_pack(pack: &Path, stop: impl Fn() -> bool) -> Result<(), String> {
    for a in assets() {
        if stop() {
            return Err("Voice verification cancelled".into());
        }
        let p = pack.join(&a.target);
        if fs::metadata(&p).map(|m| m.len()).unwrap_or(0) != a.size || hash_file(&p)? != a.sha256 {
            return Err(format!(
                "Voice pack is missing or corrupt: {}. Reinstall the pack.",
                a.target
            ));
        }
    }
    Ok(())
}
pub fn archive_path_ok(path: &Path) -> bool {
    !path.as_os_str().is_empty()
        && path.components().all(|c| matches!(c, Component::Normal(_)))
        && !path.to_string_lossy().contains(['\\', ':'])
}
fn unpack(archive: &Path, stage: &Path, stop: impl Fn() -> bool) -> Result<(), String> {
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
        if hash_file(&dest)? != a.sha256 {
            return Err("Extracted voice file failed integrity verification".into());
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
) -> Result<(), String> {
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
            manager.progress(
                "Downloading",
                offset + total,
                ARCHIVES.iter().map(|a| a.1).sum(),
            );
        }
        out.sync_all().map_err(|e| e.to_string())?;
        if total != size || hash_file(dest)? != digest {
            return Err("Downloaded voice archive failed SHA-256 verification".into());
        }
        Ok(())
    })
}
pub fn install(manager: &Manager, imports: Option<Vec<PathBuf>>) -> Result<(), String> {
    let root = manager.library().root.clone();
    owned(&root, true)?;
    if root.join(PACK).exists() {
        return Err("Remove the existing unused pack before reinstalling".into());
    }
    if imports.as_ref().is_some_and(|v| v.len() != 2) {
        return Err("Select both original runtime and model archives".into());
    }
    let stage = root.join(format!(
        ".install-{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
    ));
    fs::create_dir(&stage).map_err(|e| e.to_string())?;
    let result = (|| {
        let mut offset = 0;
        for (i, (url, size, digest)) in ARCHIVES.iter().enumerate() {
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
                download(manager, url, *size, digest, &p, offset)?;
                p
            };
            manager.progress(
                "Verifying and extracting",
                offset,
                ARCHIVES.iter().map(|a| a.1).sum(),
            );
            unpack(&archive, &stage, || manager.stopped())?;
            offset += size;
            fs::remove_file(&archive).map_err(|e| e.to_string())?;
        }
        verify_pack(&stage, || manager.stopped())?;
        if manager.stopped() {
            return Err("Voice installation cancelled".into());
        }
        fs::write(
            stage.join("ATTRIBUTION.txt"),
            include_str!("../../data/voices/ATTRIBUTION.txt"),
        )
        .map_err(|e| e.to_string())?;
        fs::rename(&stage, root.join(PACK)).map_err(|e| e.to_string())?;
        Ok(())
    })();
    if stage.exists() {
        safe_path(&stage)?;
        fs::remove_dir_all(&stage).map_err(|e| e.to_string())?;
    }
    result
}
pub fn remove(root: &Path) -> Result<(), String> {
    owned(root, false)?;
    let pack = root.join(PACK);
    safe_path(&pack)?;
    // User additions are never removed with a managed pack.
    let expected: BTreeSet<String> = assets()
        .iter()
        .map(|a| a.target.clone())
        .chain(["ATTRIBUTION.txt".into()])
        .collect();
    fn check(dir: &Path, base: &Path, expected: &BTreeSet<String>) -> Result<(), String> {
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
                return Err(
                    "Pack contains user-managed files; remove or move those manually first".into(),
                );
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
pub fn trim_cache(root: &Path, limit: u64) -> Result<(), String> {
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
/// Used by the Kokoro engine, which runs on Windows only.
#[cfg(any(windows, test))]
pub fn cache_key(text: &str, voice: &str, rate: i32, threads: u32) -> String {
    format!(
        "{:x}",
        Sha256::digest(
            serde_json::to_vec(&(PACK, "kokoro", voice, text, rate, threads, "pcm16-v1")).unwrap()
        )
    )
}
const NAMES: [&str; 28] = [
    "af_alloy",
    "af_aoede",
    "af_bella",
    "af_heart",
    "af_jessica",
    "af_kore",
    "af_nicole",
    "af_nova",
    "af_river",
    "af_sarah",
    "af_sky",
    "am_adam",
    "am_echo",
    "am_eric",
    "am_fenrir",
    "am_liam",
    "am_michael",
    "am_onyx",
    "am_puck",
    "am_santa",
    "bf_alice",
    "bf_emma",
    "bf_isabella",
    "bf_lily",
    "bm_daniel",
    "bm_fable",
    "bm_george",
    "bm_lewis",
];
/// Used by the Kokoro engine, which runs on Windows only.
#[cfg(any(windows, test))]
pub fn speaker(voice: &str) -> Option<(usize, bool)> {
    let n = voice.strip_prefix("kokoro:")?;
    NAMES
        .iter()
        .position(|v| *v == n)
        .map(|i| (i, n.starts_with('b')))
}
pub fn library_voices(installed: bool) -> Vec<Value> {
    NAMES.iter().map(|n|{
    let british=n.starts_with('b');let female=n.as_bytes()[1]==b'f';let short=n.split('_').nth(1).unwrap();let mut chars=short.chars();let name=chars.next().unwrap().to_uppercase().to_string()+chars.as_str();
    json!({"id":format!("kokoro:{n}"),"name":format!("{name} · Kokoro"),"provider":"Kokoro","language":"English","accent":if british{"British"}else{"American"},"gender":if female{"Female"}else{"Male"},"installed":installed,"downloadBytes":ARCHIVES.iter().map(|a|a.1).sum::<u64>()})
}).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn catalogue_is_documented_and_consistent() {
        let v = library_voices(false);
        assert_eq!(v.len(), 28);
        assert_eq!(speaker("kokoro:bm_george"), Some((26, true)));
        assert_eq!(speaker("kokoro:am_michael"), Some((16, false)));
        assert_eq!(v.iter().filter(|v| v["gender"] == "Male").count(), 13);
        assert_eq!(v.iter().filter(|v| v["accent"] == "British").count(), 8);
        assert!(speaker("kokoro:invented").is_none());
    }
    #[test]
    fn cache_is_settings_sensitive() {
        let k = cache_key("Hello", "kokoro:bf_emma", 0, 2);
        for other in [
            cache_key("hello", "kokoro:bf_emma", 0, 2),
            cache_key("Hello", "kokoro:bm_george", 0, 2),
            cache_key("Hello", "kokoro:bf_emma", 1, 2),
            cache_key("Hello", "kokoro:bf_emma", 0, 1),
        ] {
            assert_ne!(k, other)
        }
    }
    #[test]
    fn rejects_traversal() {
        for p in ["../model", "/model", "C:/model", "a/../../b", "a\\..\\x"] {
            assert!(!archive_path_ok(Path::new(p)), "{p}")
        }
        assert!(archive_path_ok(Path::new("model/espeak-ng-data/en_dict")));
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
    fn manifest_has_only_curated_executables() {
        let a = assets();
        assert_eq!(a.len(), 364);
        assert_eq!(a.iter().filter(|f| f.target.ends_with(".exe")).count(), 1);
        assert!(a
            .iter()
            .all(|a| archive_path_ok(Path::new(&a.target)) && a.sha256.len() == 64));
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
