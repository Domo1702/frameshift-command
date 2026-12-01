//! One cancellable CPU generation process, then the existing SAPI audio output.
//! No model is resident when generation is idle; no additional speech queue.
use crate::{speech_windows::Sapi, voice_core::*, voice_library::*};
use serde_json::json;
use std::os::windows::process::CommandExt;
use std::{
    fs,
    path::PathBuf,
    process::{Child, Command, Stdio},
    time::Instant,
};
use windows_sys::Win32::System::Threading::{BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW};
struct Generation {
    child: Child,
    started: Instant,
    path: PathBuf,
    cache: PathBuf,
    output: String,
    volume: u16,
    text: String,
    rate: i32,
    peak: u64,
}
pub struct LocalSpeech {
    sapi: Sapi,
    library: SharedLibrary,
    generation: Option<Generation>,
    temporary: Option<PathBuf>,
    fallback: String,
    category: String,
    warning: Option<String>,
}
impl LocalSpeech {
    pub fn new(library: SharedLibrary) -> Result<Self, String> {
        Ok(Self {
            sapi: Sapi::new()?,
            library,
            generation: None,
            temporary: None,
            fallback: String::new(),
            category: "other".into(),
            warning: None,
        })
    }
    fn fallback(
        &mut self,
        text: &str,
        output: &str,
        rate: i32,
        volume: u16,
        error: String,
    ) -> Result<(), String> {
        let enabled = self.library.inner.lock().unwrap().settings.fallback;
        if !enabled {
            return Err(error);
        }
        let cat = self.sapi.catalog()?;
        let (v, w) = select_voice(&cat, &self.category, &self.fallback)
            .ok_or("Kokoro failed and no Windows fallback is installed")?;
        self.warning = Some(format!(
            "{error} Windows fallback: {} ({}). {}",
            v.name,
            v.gender,
            w.unwrap_or_default()
        ));
        self.sapi.start(text, &v.id, output, rate, volume)
    }
    fn metric(&self, value: serde_json::Value) {
        if let Ok(mut l) = self.library.inner.lock() {
            l.metrics = value
        }
    }
    fn clean_temporary(&mut self) {
        if let Some(p) = self.temporary.take() {
            let _ = fs::remove_file(p);
        }
    }
}
impl SpeechProvider for LocalSpeech {
    fn fallback_allowed(&self) -> bool {
        self.library.inner.lock().unwrap().settings.fallback
    }
    fn configure(&mut self, s: &Settings, category: &str) {
        self.category = category.into();
        self.fallback = s
            .profiles
            .get(category)
            .map(|p| p.fallback_voice.clone())
            .unwrap_or_default();
    }
    fn diagnostic(&mut self) -> Option<String> {
        self.warning.take()
    }
    fn catalog(&mut self) -> Result<Catalog, String> {
        let mut c = self.sapi.catalog()?;
        let installed = self.library.verify().unwrap_or(false);
        if installed {
            for v in library_voices(true) {
                c.voices
                    .push(serde_json::from_value(v).map_err(|e| e.to_string())?)
            }
        }
        Ok(c)
    }
    fn start(
        &mut self,
        text: &str,
        voice: &str,
        output: &str,
        rate: i32,
        volume: u16,
    ) -> Result<(), String> {
        self.cancel()?;
        self.warning = None;
        if !voice.starts_with("kokoro:") {
            return self.sapi.start(text, voice, output, rate, volume);
        }
        let (sid, british) = speaker(voice).ok_or("Unsupported Kokoro voice")?;
        let (root, settings, verified) = {
            let l = self.library.inner.lock().unwrap();
            (l.root.clone(), l.settings.clone(), l.verified && !l.busy)
        };
        if !verified {
            return self.fallback(
                text,
                output,
                rate,
                volume,
                "Kokoro pack unavailable.".into(),
            );
        }
        let pack = root.join(PACK);
        // Check executable and DLL integrity immediately before every process launch.
        for a in assets().iter().filter(|a| a.target.starts_with("runtime/")) {
            if hash_file(&pack.join(&a.target))? != a.sha256 {
                return self.fallback(
                    text,
                    output,
                    rate,
                    volume,
                    "Kokoro runtime failed integrity verification.".into(),
                );
            }
        }
        owned(&root, false)?;
        trim_cache(&root, u64::from(settings.cache_mb) * 1024 * 1024)?;
        let cache_dir = root.join("cache");
        safe_path(&cache_dir)?;
        fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
        let key = cache_key(text, voice, rate, settings.threads);
        let cache = cache_dir.join(format!("{key}.wav"));
        if cache.exists() {
            if valid_wav(&cache).is_ok() {
                self.metric(json!({"provider":"Kokoro","voice":voice,"cacheHit":true,"generationMs":0,"residentModel":false}));
                return self.sapi.play_wav(&cache, output, volume);
            }
            fs::remove_file(&cache).map_err(|e| e.to_string())?;
        }
        let path = cache_dir.join(format!(
            "generation-{}.wav",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        // eSpeak's Windows loader requires relative data paths. All fixed model arguments
        // are relative to this verified directory; user text is a single argv, never shell code.
        let executable = pack.join("runtime/sherpa-onnx-offline-tts.exe");
        let started = Instant::now();
        let mut cmd = Command::new(executable);
        cmd.current_dir(pack.join("model"))
            .args(["--debug=0", "--provider=cpu"])
            .arg(format!("--num-threads={}", settings.threads))
            .args([
                "--kokoro-model=./model.int8.onnx",
                "--kokoro-voices=./voices.bin",
                "--kokoro-tokens=./tokens.txt",
                "--kokoro-data-dir=./espeak-ng-data",
            ])
            .arg(if british {
                "--kokoro-lexicon=./lexicon-gb-en.txt"
            } else {
                "--kokoro-lexicon=./lexicon-us-en.txt"
            })
            .arg(if british {
                "--kokoro-lang=en"
            } else {
                "--kokoro-lang=en-us"
            })
            .arg(format!("--sid={sid}"))
            .arg(format!("--speed={:.3}", 2f64.powf(rate as f64 / 10.0)))
            .arg(format!("--output-filename={}", path.display()))
            .arg("--")
            .arg(text)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
        match cmd.spawn() {
            Ok(child) => {
                self.generation = Some(Generation {
                    child,
                    started,
                    path,
                    cache,
                    output: output.into(),
                    volume,
                    text: text.into(),
                    rate,
                    peak: 0,
                });
                Ok(())
            }
            Err(e) => self.fallback(
                text,
                output,
                rate,
                volume,
                format!("Kokoro startup failed: {e}"),
            ),
        }
    }
    fn speaking(&mut self) -> Result<bool, String> {
        if let Some(mut g) = self.generation.take() {
            use std::os::windows::io::AsRawHandle;
            use windows::Win32::{
                Foundation::HANDLE,
                System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS},
            };
            unsafe {
                let mut counters = PROCESS_MEMORY_COUNTERS::default();
                counters.cb = std::mem::size_of_val(&counters) as u32;
                if GetProcessMemoryInfo(
                    HANDLE(g.child.as_raw_handle()),
                    &mut counters,
                    std::mem::size_of_val(&counters) as u32,
                )
                .is_ok()
                {
                    g.peak = g.peak.max(counters.PeakWorkingSetSize as u64)
                }
            }
            let timeout = self.library.inner.lock().unwrap().settings.timeout_seconds;
            let done = g.child.try_wait().map_err(|e| e.to_string())?;
            if done.is_none() && g.started.elapsed().as_secs() < timeout as u64 {
                self.generation = Some(g);
                return Ok(true);
            }
            if done.is_none() {
                let _ = g.child.kill();
                let _ = g.child.wait();
            }
            let elapsed = g.started.elapsed().as_millis();
            let result = if done.is_some_and(|s| s.success()) {
                valid_wav(&g.path)
            } else {
                Err(if done.is_none() {
                    "Kokoro generation timed out".into()
                } else {
                    "Kokoro generation process failed".into()
                })
            };
            self.metric(json!({"provider":"Kokoro","cacheHit":false,"generationMs":elapsed,"peakWorkingSetBytes":g.peak,"residentModel":false,"success":result.is_ok()}));
            match result {
                Ok(()) => {
                    let settings = self.library.inner.lock().unwrap().settings.clone();
                    if settings.cache_mb > 0 {
                        if let Err(e) = fs::rename(&g.path, &g.cache) {
                            let _ = fs::remove_file(&g.path);
                            return Err(e.to_string());
                        }
                        self.sapi.play_wav(&g.cache, &g.output, g.volume)?;
                    } else {
                        self.sapi.play_wav(&g.path, &g.output, g.volume)?;
                        self.temporary = Some(g.path);
                    }
                    Ok(true)
                }
                Err(e) => {
                    let _ = fs::remove_file(&g.path);
                    self.fallback(&g.text, &g.output, g.rate, g.volume, e)?;
                    Ok(true)
                }
            }
        } else {
            let playing = self.sapi.speaking()?;
            if !playing {
                self.sapi.cancel()?;
                self.clean_temporary();
                let (root, limit) = {
                    let l = self.library.inner.lock().unwrap();
                    (l.root.clone(), u64::from(l.settings.cache_mb) * 1024 * 1024)
                };
                if root.exists() {
                    let _ = trim_cache(&root, limit);
                }
            }
            Ok(playing)
        }
    }
    fn cancel(&mut self) -> Result<(), String> {
        if let Some(mut g) = self.generation.take() {
            let _ = g.child.kill();
            let _ = g.child.wait();
            let _ = fs::remove_file(g.path);
        }
        self.sapi.cancel()?;
        self.clean_temporary();
        let (root, limit) = {
            let l = self.library.inner.lock().unwrap();
            (l.root.clone(), u64::from(l.settings.cache_mb) * 1024 * 1024)
        };
        if root.exists() {
            let _ = trim_cache(&root, limit);
        }
        Ok(())
    }
}
impl Drop for LocalSpeech {
    fn drop(&mut self) {
        let _ = self.cancel();
    }
}
fn valid_wav(path: &std::path::Path) -> Result<(), String> {
    use std::io::Read;
    safe_path(path)?;
    let mut f = fs::File::open(path).map_err(|e| e.to_string())?;
    let size = f.metadata().map_err(|e| e.to_string())?.len();
    let mut header = [0u8; 44];
    f.read_exact(&mut header)
        .map_err(|_| "Invalid speech audio")?;
    if !(100..=12_000_000).contains(&size)
        || &header[0..4] != b"RIFF"
        || &header[8..12] != b"WAVE"
        || &header[12..16] != b"fmt "
        || u16::from_le_bytes([header[20], header[21]]) != 1
    {
        return Err("Kokoro returned unsupported audio".into());
    }
    Ok(())
}
