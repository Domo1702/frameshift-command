//! One cancellable CPU generation process (Supertonic through sherpa-onnx), then the system's audio output:
//! SAPI on Windows, the desktop's player on Linux. No model is resident when generation is idle; no additional
//! speech queue.
#[cfg(not(windows))]
use crate::speech_player::Player as System;
#[cfg(windows)]
use crate::speech_windows::Sapi as System;
use crate::{speech_messages::SpeechLocale, voice_core::*, voice_library::*};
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
    peak: u64,
    locale: SpeechLocale,
}
pub struct LocalSpeech {
    system: System,
    library: SharedLibrary,
    generation: Option<Generation>,
    temporary: Option<PathBuf>,
}
impl LocalSpeech {
    pub fn new(library: SharedLibrary) -> Result<Self, String> {
        Ok(Self {
            system: System::new()?,
            library,
            generation: None,
            temporary: None,
        })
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
        self.start_localized(text, SpeechLocale::english(), voice, output, rate, volume)
    }

    fn start_localized(
        &mut self,
        text: &str,
        locale: SpeechLocale,
        voice: &str,
        output: &str,
        rate: i32,
        volume: u16,
    ) -> Result<(), String> {
        self.cancel()?;
        let sid = speaker(voice).ok_or("Unsupported Supertonic voice")?;
        let (root, settings, verified) = {
            let l = self.library.inner.lock().unwrap();
            (l.root.clone(), l.settings.clone(), l.verified && !l.busy)
        };
        if !verified {
            return Err("Supertonic voice pack unavailable.".into());
        }
        let pack = root.join(PACK);
        let text = crate::speech_messages::normalize(text);
        #[cfg(windows)]
        let use_utf8 = pack.join(crate::speech_supertonic_windows::DLL).is_file()
            || locale.code != "en"
            || !text.is_ascii();
        #[cfg(not(windows))]
        let use_utf8 = false;
        // WHY: a speech provider reports failures as text, which the voice worker records in English with the
        // job; the Voice Library screen shows the library's own localized status.
        verify_runtime(&pack, use_utf8).map_err(|e| e.message)?;
        owned(&root, false).map_err(|e| e.message)?;
        trim_cache(&root, u64::from(settings.cache_mb) * 1024 * 1024).map_err(|e| e.message)?;
        let cache_dir = root.join("cache");
        safe_path(&cache_dir).map_err(|e| e.message)?;
        fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
        let key = cache_key(&text, voice, locale.id, rate, settings.threads);
        let cache = cache_dir.join(format!("{key}.wav"));
        if cache.exists() {
            if valid_wav(&cache).is_ok() {
                self.metric(json!({"provider":"Supertonic","voice":voice,"speechLocale":locale.id,"modelLanguage":locale.code,"cacheHit":true,"generationMs":0,"residentModel":false}));
                return self.system.play_wav(&cache, output, volume);
            }
            fs::remove_file(&cache).map_err(|e| e.to_string())?;
        }
        let path = cache_dir.join(format!(
            "generation-{}.wav",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let started = Instant::now();
        let speed = BASE_PACE * 2f64.powf(rate as f64 / 10.0);
        #[cfg(windows)]
        let child = if use_utf8 {
            use crate::speech_supertonic_windows::Request;
            use std::io::Write;
            let request = serde_json::to_vec(&Request {
                locale: locale.id.into(),
                text: text.clone(),
                threads: settings.threads,
                speaker: sid as u32,
                speed: speed as f32,
                steps: FLOW_STEPS,
            })
            .map_err(|error| error.to_string())?;
            let mut child =
                Command::new(std::env::current_exe().map_err(|error| error.to_string())?)
                    .arg("--supertonic-worker")
                    .arg(&path)
                    .current_dir(pack.join("model"))
                    .creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS)
                    .stdin(Stdio::piped())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                    .map_err(|error| error.to_string())?;
            let sent = child
                .stdin
                .take()
                .ok_or("Missing Supertonic input pipe")
                .and_then(|mut pipe| {
                    pipe.write_all(&request)
                        .map_err(|_| "Could not send Supertonic input")
                });
            if let Err(error) = sent {
                let _ = child.kill();
                let _ = child.wait();
                return Err(error.into());
            }
            Ok(child)
        } else {
            cli_command(&pack, &path, &text, locale, settings.threads, sid, speed).spawn()
        };
        #[cfg(not(windows))]
        let child = cli_command(&pack, &path, &text, locale, settings.threads, sid, speed).spawn();
        match child {
            Ok(child) => {
                self.generation = Some(Generation {
                    child,
                    started,
                    path,
                    cache,
                    output: output.into(),
                    volume,
                    peak: 0,
                    locale,
                });
                Ok(())
            }
            Err(e) => Err(format!("Supertonic startup failed: {e}")),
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
            self.metric(json!({"provider":"Supertonic","speechLocale":g.locale.id,"modelLanguage":g.locale.code,"cacheHit":false,"generationMs":elapsed,"peakWorkingSetBytes":g.peak,"residentModel":false,"success":result.is_ok()}));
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
                        self.temporary = Some(g.path);
                        self.system.play_wav(
                            self.temporary.as_ref().unwrap(),
                            &g.output,
                            g.volume,
                        )?;
                    }
                    Ok(true)
                }
                Err(e) => {
                    let _ = fs::remove_file(&g.path);
                    Err(e)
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

fn cli_command(
    pack: &std::path::Path,
    path: &std::path::Path,
    text: &str,
    locale: SpeechLocale,
    threads: u32,
    sid: u8,
    speed: f64,
) -> Command {
    let mut cmd = Command::new(pack.join(RUNNER));
    cmd.current_dir(pack.join("model"))
        .args(["--debug=0", "--provider=cpu"])
        .arg(format!("--num-threads={threads}"))
        .args([
            "--supertonic-duration-predictor=./duration_predictor.int8.onnx",
            "--supertonic-text-encoder=./text_encoder.int8.onnx",
            "--supertonic-vector-estimator=./vector_estimator.int8.onnx",
            "--supertonic-vocoder=./vocoder.int8.onnx",
            "--supertonic-tts-json=./tts.json",
            "--supertonic-unicode-indexer=./unicode_indexer.bin",
            "--supertonic-voice-style=./voice.bin",
        ])
        .arg(format!("--lang={}", locale.code))
        .arg(format!("--num-steps={FLOW_STEPS}"))
        .arg(format!("--sid={sid}"))
        .arg(format!("--speed={speed:.3}"))
        .arg({
            let mut argument = std::ffi::OsString::from("--output-filename=");
            argument.push(path);
            argument
        })
        .arg("--")
        .arg(text)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
    cmd
}
impl Drop for LocalSpeech {
    fn drop(&mut self) {
        let _ = self.cancel();
    }
}
fn valid_wav(path: &std::path::Path) -> Result<(), String> {
    use std::io::Read;
    // WHY: speech provider failures are English text the voice worker records with the job.
    safe_path(path).map_err(|e| e.message)?;
    let mut f = fs::File::open(path).map_err(|e| e.to_string())?;
    let size = f.metadata().map_err(|e| e.to_string())?.len();
    let mut header = [0u8; 44];
    f.read_exact(&mut header)
        .map_err(|_| "Invalid speech audio")?;
    let word = |offset| u16::from_le_bytes([header[offset], header[offset + 1]]);
    let dword = |offset| {
        u64::from(u32::from_le_bytes([
            header[offset],
            header[offset + 1],
            header[offset + 2],
            header[offset + 3],
        ]))
    };
    let sample_rate = dword(24);
    // Both pinned runners write a fixed, mono PCM16 header. Validate the payload length
    // on cache hits as well, so an incomplete file is regenerated before playback.
    if !(100..=12_000_000).contains(&size)
        || &header[0..4] != b"RIFF"
        || dword(4) + 8 != size
        || &header[8..12] != b"WAVE"
        || &header[12..16] != b"fmt "
        || dword(16) != 16
        || word(20) != 1
        || word(22) != 1
        || !(8_000..=192_000).contains(&sample_rate)
        || dword(28) != sample_rate * 2
        || word(32) != 2
        || word(34) != 16
        || &header[36..40] != b"data"
        || dword(40) + 44 != size
        || !size.is_multiple_of(2)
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
    use super::{boosted, valid_wav};
    #[test]
    fn the_boost_matches_elite_intel_and_never_clips() {
        assert_eq!(boosted(0), 0);
        assert_eq!(boosted(10_000), 16_000);
        assert_eq!(boosted(-10_000), -16_000);
        assert!(boosted(i16::MAX) < i16::MAX && boosted(i16::MAX) > 30_000);
        assert!(boosted(i16::MIN) > i16::MIN && boosted(i16::MIN) < -30_000);
    }

    #[test]
    fn wav_validation_rejects_an_incomplete_payload_or_inconsistent_format() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("cached.wav");
        let mut wav = b"RIFF\x5c\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x44\xac\0\0\x88\x58\x01\0\x02\0\x10\0data\x38\0\0\0".to_vec();
        wav.resize(100, 0);
        std::fs::write(&path, &wav).unwrap();
        assert!(valid_wav(&path).is_ok());

        wav[40] = 60;
        std::fs::write(&path, &wav).unwrap();
        assert!(valid_wav(&path).is_err());

        wav[40] = 56;
        wav[34] = 8;
        std::fs::write(&path, &wav).unwrap();
        assert!(valid_wav(&path).is_err());
    }
}
