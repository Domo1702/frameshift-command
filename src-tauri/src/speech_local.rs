//! One cancellable CPU generation process (Supertonic through sherpa-onnx), then the system's audio output:
//! SAPI on Windows, the desktop's player on Linux. No model is resident when generation is idle; no additional
//! speech queue.
#[cfg(not(windows))]
use crate::speech_player::Player as System;
#[cfg(windows)]
use crate::speech_windows::Sapi as System;
use crate::{voice_core::*, voice_library::*};
use serde_json::json;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::{
    fs,
    path::PathBuf,
    process::{Child, Command, Stdio},
    time::Instant,
};
#[cfg(windows)]
use windows_sys::Win32::System::Threading::{BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW};
#[cfg(windows)]
const RUNNER: &str = "runtime/sherpa-onnx-offline-tts.exe";
#[cfg(not(windows))]
const RUNNER: &str = "runtime/sherpa-onnx-offline-tts";
/// Elite Intel's Supertonic settings, so a voice sounds the same in both apps.
const FLOW_STEPS: u32 = 10;
const BASE_PACE: f64 = 0.85;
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
    system: System,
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
            system: System::new()?,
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
        let cat = self.system.catalog()?;
        let (v, w) = select_voice(&cat, &self.category, &self.fallback)
            .ok_or("Supertonic failed and no Windows fallback is installed")?;
        self.warning = Some(format!(
            "{error} Windows fallback: {} ({}). {}",
            v.name,
            v.gender,
            w.unwrap_or_default()
        ));
        self.system.start(text, &v.id, output, rate, volume)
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
        let mut c = self.system.catalog()?;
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
        if !voice.starts_with(VOICE_PREFIX) {
            return self.system.start(text, voice, output, rate, volume);
        }
        let sid = speaker(voice).ok_or("Unsupported Supertonic voice")?;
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
                "Supertonic voice pack unavailable.".into(),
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
                    "Supertonic runtime failed integrity verification.".into(),
                );
            }
        }
        owned(&root, false)?;
        trim_cache(&root, u64::from(settings.cache_mb) * 1024 * 1024)?;
        let cache_dir = root.join("cache");
        safe_path(&cache_dir)?;
        fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
        let key = cache_key(text, voice, SCRIPT_LANGUAGE, rate, settings.threads);
        let cache = cache_dir.join(format!("{key}.wav"));
        if cache.exists() {
            if valid_wav(&cache).is_ok() {
                self.metric(json!({"provider":"Supertonic","voice":voice,"cacheHit":true,"generationMs":0,"residentModel":false}));
                return self.system.play_wav(&cache, output, volume);
            }
            fs::remove_file(&cache).map_err(|e| e.to_string())?;
        }
        let path = cache_dir.join(format!(
            "generation-{}.wav",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        // All fixed model arguments are relative to this verified directory; user text is a single argv, never
        // shell code.
        let started = Instant::now();
        let mut cmd = Command::new(pack.join(RUNNER));
        cmd.current_dir(pack.join("model"))
            .args(["--debug=0", "--provider=cpu"])
            .arg(format!("--num-threads={}", settings.threads))
            .args([
                "--supertonic-duration-predictor=./duration_predictor.int8.onnx",
                "--supertonic-text-encoder=./text_encoder.int8.onnx",
                "--supertonic-vector-estimator=./vector_estimator.int8.onnx",
                "--supertonic-vocoder=./vocoder.int8.onnx",
                "--supertonic-tts-json=./tts.json",
                "--supertonic-unicode-indexer=./unicode_indexer.bin",
                "--supertonic-voice-style=./voice.bin",
            ])
            .arg(format!("--lang={SCRIPT_LANGUAGE}"))
            .arg(format!("--num-steps={FLOW_STEPS}"))
            .arg(format!("--sid={sid}"))
            .arg(format!(
                "--speed={:.3}",
                BASE_PACE * 2f64.powf(rate as f64 / 10.0)
            ))
            .arg(format!("--output-filename={}", path.display()))
            .arg("--")
            .arg(spoken_text(text))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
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
                format!("Supertonic startup failed: {e}"),
            ),
        }
    }
    fn speaking(&mut self) -> Result<bool, String> {
        if let Some(mut g) = self.generation.take() {
            #[cfg(windows)]
            {
                g.peak = g.peak.max(peak_working_set(&g.child));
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
                valid_wav(&g.path).and_then(|()| boost_wav(&g.path))
            } else {
                Err(if done.is_none() {
                    "Supertonic generation timed out".into()
                } else {
                    "Supertonic generation process failed".into()
                })
            };
            self.metric(json!({"provider":"Supertonic","cacheHit":false,"generationMs":elapsed,"peakWorkingSetBytes":g.peak,"residentModel":false,"success":result.is_ok()}));
            match result {
                Ok(()) => {
                    let settings = self.library.inner.lock().unwrap().settings.clone();
                    if settings.cache_mb > 0 {
                        if let Err(e) = fs::rename(&g.path, &g.cache) {
                            let _ = fs::remove_file(&g.path);
                            return Err(e.to_string());
                        }
                        self.system.play_wav(&g.cache, &g.output, g.volume)?;
                    } else {
                        self.system.play_wav(&g.path, &g.output, g.volume)?;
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
            let playing = self.system.speaking()?;
            if !playing {
                self.system.cancel()?;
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
        self.system.cancel()?;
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
        return Err("Supertonic returned unsupported audio".into());
    }
    Ok(())
}
/// Elite Intel's Supertonic boost (`SupertonicBoost` there), so a voice is as loud here as in Elite Intel.
/// WHY: Supertonic renders quieter than other engines; Elite Intel raises it by 60% and rounds peaks above 85% of
/// full scale off with a soft ceiling instead of clipping them.
const BOOST: f64 = 1.6;
const SOFT_CEILING: f64 = 0.85;
fn boosted(sample: i16) -> i16 {
    let raised = f64::from(sample) / 32768.0 * BOOST;
    let magnitude = raised.abs();
    let raised = if magnitude > SOFT_CEILING {
        let headroom = 1.0 - SOFT_CEILING;
        (SOFT_CEILING + headroom * (1.0 - (-(magnitude - SOFT_CEILING) / headroom).exp()))
            .copysign(raised)
    } else {
        raised
    };
    (raised * 32767.0).round() as i16
}
/// Applies the boost to a generated WAV in place. The runner writes 16-bit PCM with a plain 44-byte header.
fn boost_wav(path: &std::path::Path) -> Result<(), String> {
    let mut wav = fs::read(path).map_err(|e| e.to_string())?;
    if wav.len() < 44 || u16::from_le_bytes([wav[34], wav[35]]) != 16 || &wav[36..40] != b"data" {
        return Err("Supertonic returned unsupported audio".into());
    }
    for pair in wav[44..].as_chunks_mut::<2>().0 {
        *pair = boosted(i16::from_le_bytes(*pair)).to_le_bytes();
    }
    fs::write(path, wav).map_err(|e| e.to_string())
}
/// The text as Supertonic is handed it. WHY: Elite Intel found that Supertonic reads a full stop out as "dot", so
/// it drops dots before synthesis. FrameShift's scripts are whole sentences with no decimals, so a sentence's
/// full stop becomes a comma, which keeps the pause between sentences.
fn spoken_text(text: &str) -> String {
    text.trim_end_matches('.').replace(". ", ", ")
}
#[cfg(windows)]
fn peak_working_set(child: &Child) -> u64 {
    use std::os::windows::io::AsRawHandle;
    use windows::Win32::{
        Foundation::HANDLE,
        System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS},
    };
    let mut counters = PROCESS_MEMORY_COUNTERS {
        cb: std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        ..Default::default()
    };
    // SAFETY: the handle belongs to a child this process spawned and still owns, and `counters` is a properly
    // sized, writable PROCESS_MEMORY_COUNTERS.
    let read = unsafe {
        GetProcessMemoryInfo(
            HANDLE(child.as_raw_handle()),
            &mut counters,
            std::mem::size_of_val(&counters) as u32,
        )
    };
    if read.is_ok() {
        counters.PeakWorkingSetSize as u64
    } else {
        0
    }
}
#[cfg(test)]
mod tests {
    use super::{boosted, spoken_text};
    #[test]
    fn the_boost_matches_elite_intel_and_never_clips() {
        assert_eq!(boosted(0), 0);
        assert_eq!(boosted(10_000), 16_000);
        assert_eq!(boosted(-10_000), -16_000);
        assert!(boosted(i16::MAX) < i16::MAX && boosted(i16::MAX) > 30_000);
        assert!(boosted(i16::MIN) > i16::MIN && boosted(i16::MIN) < -30_000);
    }
    #[test]
    fn full_stops_become_pauses_not_words() {
        assert_eq!(
            spoken_text("Biological signals detected. Further analysis is recommended."),
            "Biological signals detected, Further analysis is recommended"
        );
        assert_eq!(spoken_text("Shields down"), "Shields down");
    }
}
