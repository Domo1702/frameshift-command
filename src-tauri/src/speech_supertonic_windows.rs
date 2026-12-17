//! Pinned sherpa-onnx 1.13.8 C ABI, isolated in the existing one-job synthesis process.
//! The Windows CLI uses narrow argv. The worker reads UTF-8 bytes from stdin and passes them to
//! the same Supertonic engine without a Windows code-page conversion.
use crate::{speech_messages::SpeechLocale, voice_library};
use serde::{Deserialize, Serialize};
use std::{
    ffi::{c_char, c_void, CString},
    fs::OpenOptions,
    io::{BufWriter, Read, Write},
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
};
use windows_sys::Win32::{
    Foundation::{FreeLibrary, HMODULE},
    System::LibraryLoader::{
        GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR,
        LOAD_LIBRARY_SEARCH_SYSTEM32,
    },
};

pub(crate) const DLL: &str = "runtime/sherpa-onnx-c-api.dll";

#[derive(Serialize, Deserialize)]
pub(crate) struct Request {
    pub(crate) locale: String,
    pub(crate) text: String,
    pub(crate) threads: u32,
    pub(crate) speaker: u32,
    pub(crate) speed: f32,
    pub(crate) steps: u32,
}

// The unused embedded model configurations are zeroed. These are their x64 sizes and
// alignments from the pinned c-api.h; the pack manifest only supplies the x64 DLL.
#[repr(C)]
struct ModelConfig {
    vits: [u64; 7],
    num_threads: i32,
    debug: i32,
    provider: *const c_char,
    matcha: [u64; 7],
    kokoro: [u64; 8],
    kitten: [u64; 5],
    zipvoice: [u64; 8],
    pocket: [u64; 8],
    supertonic: [*const c_char; 7],
}

#[repr(C)]
struct TtsConfig {
    model: ModelConfig,
    rule_fsts: *const c_char,
    max_num_sentences: i32,
    rule_fars: *const c_char,
    silence_scale: f32,
}

#[repr(C)]
struct GenerationConfig {
    silence_scale: f32,
    speed: f32,
    sid: i32,
    reference_audio: *const f32,
    reference_audio_len: i32,
    reference_sample_rate: i32,
    reference_text: *const c_char,
    num_steps: i32,
    extra: *const c_char,
}

#[repr(C)]
struct Audio {
    samples: *const f32,
    n: i32,
    sample_rate: i32,
}

struct Runtime(HMODULE);

impl Runtime {
    fn load(path: &Path) -> Result<Self, String> {
        let wide: Vec<_> = path.as_os_str().encode_wide().chain([0]).collect();
        // SAFETY: the absolute file and the permitted runtime directory were verified
        // against the manifest. The wide path stays live until the call returns.
        let handle = unsafe {
            LoadLibraryExW(
                wide.as_ptr(),
                std::ptr::null_mut(),
                LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32,
            )
        };
        if handle.is_null() {
            return Err(format!(
                "Could not load Supertonic runtime: {}",
                std::io::Error::last_os_error()
            ));
        }
        Ok(Self(handle))
    }
}

impl Drop for Runtime {
    fn drop(&mut self) {
        // SAFETY: this is the owned handle returned by LoadLibraryExW.
        unsafe { FreeLibrary(self.0) };
    }
}

pub fn run() -> Result<(), String> {
    let path = PathBuf::from(
        std::env::args_os()
            .nth(2)
            .ok_or("Missing WAV output path")?,
    );
    let mut bytes = Vec::new();
    std::io::stdin()
        .take(8193)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() > 8192 {
        return Err("Invalid Supertonic worker request size.".into());
    }
    let request: Request = serde_json::from_slice(&bytes).map_err(|error| error.to_string())?;
    let locale = SpeechLocale::resolve(&request.locale).ok_or("Unsupported Supertonic locale")?;
    if request.text.trim().is_empty()
        || request.text.chars().count() > 600
        || request.text.chars().any(char::is_control)
        || !(1..=4).contains(&request.threads)
        || request.speaker >= 45
        || !(0.1..=3.0).contains(&request.speed)
        || request.steps != 10
    {
        return Err("Invalid Supertonic worker request.".into());
    }
    // WHY: this worker process only reports success or failure to its parent; the text never reaches a screen.
    voice_library::safe_path(&path).map_err(|error| error.message)?;
    let model = std::env::current_dir().map_err(|error| error.to_string())?;
    let pack = model.parent().ok_or("Missing Supertonic pack")?;
    voice_library::verify_runtime(pack, true).map_err(|error| error.message)?;
    // Load the pinned dependency first. Windows can supply its own older onnxruntime.dll
    // through the system search path when Sherpa resolves that name.
    let _ort = Runtime::load(&pack.join("runtime/onnxruntime.dll"))?;
    let runtime = Runtime::load(&pack.join(DLL))?;
    let text = CString::new(request.text).map_err(|error| error.to_string())?;
    let extra = CString::new(serde_json::json!({"lang": locale.code}).to_string())
        .map_err(|error| error.to_string())?;
    // SAFETY: all fields are pointers and C numbers. Zero selects unused model families.
    let mut config: TtsConfig = unsafe { std::mem::zeroed() };
    config.model.num_threads = request.threads as i32;
    config.model.provider = c"cpu".as_ptr();
    config.model.supertonic = [
        c"./duration_predictor.int8.onnx".as_ptr(),
        c"./text_encoder.int8.onnx".as_ptr(),
        c"./vector_estimator.int8.onnx".as_ptr(),
        c"./vocoder.int8.onnx".as_ptr(),
        c"./tts.json".as_ptr(),
        c"./unicode_indexer.bin".as_ptr(),
        c"./voice.bin".as_ptr(),
    ];
    let generation = GenerationConfig {
        silence_scale: 0.2,
        speed: request.speed,
        sid: request.speaker as i32,
        reference_audio: std::ptr::null(),
        reference_audio_len: 0,
        reference_sample_rate: 0,
        reference_text: std::ptr::null(),
        num_steps: request.steps as i32,
        extra: extra.as_ptr(),
    };

    type Callback = unsafe extern "C" fn(*const f32, i32, f32, *mut c_void) -> i32;
    macro_rules! function {
        ($name:literal, $signature:ty) => {{
            let symbol = GetProcAddress(runtime.0, $name.as_ptr().cast())
                .ok_or("Missing pinned Supertonic C API export")?;
            std::mem::transmute::<unsafe extern "system" fn() -> isize, $signature>(symbol)
        }};
    }
    // SAFETY: signatures mirror the pinned x64 C API, all input buffers live through the
    // calls, and every returned handle and buffer is released using its matching API.
    unsafe {
        let create = function!(
            c"SherpaOnnxCreateOfflineTts",
            unsafe extern "C" fn(*const TtsConfig) -> *const c_void
        );
        let destroy = function!(
            c"SherpaOnnxDestroyOfflineTts",
            unsafe extern "C" fn(*const c_void)
        );
        let generate = function!(
            c"SherpaOnnxOfflineTtsGenerateWithConfig",
            unsafe extern "C" fn(
                *const c_void,
                *const c_char,
                *const GenerationConfig,
                Option<Callback>,
                *mut c_void,
            ) -> *const Audio
        );
        let free_audio = function!(
            c"SherpaOnnxDestroyOfflineTtsGeneratedAudio",
            unsafe extern "C" fn(*const Audio)
        );
        let engine = create(&config);
        if engine.is_null() {
            return Err("Supertonic could not initialize its model.".into());
        }
        let audio = generate(
            engine,
            text.as_ptr(),
            &generation,
            None,
            std::ptr::null_mut(),
        );
        let result = match audio.as_ref() {
            Some(audio)
                if !audio.samples.is_null()
                    && (28..=5_999_978).contains(&audio.n)
                    && (8_000..=192_000).contains(&audio.sample_rate) =>
            {
                write_wave(
                    &path,
                    audio.sample_rate as u32,
                    std::slice::from_raw_parts(audio.samples, audio.n as usize),
                )
                .map_err(|error| error.to_string())
            }
            _ => Err("Supertonic returned invalid audio.".into()),
        };
        if !audio.is_null() {
            free_audio(audio);
        }
        destroy(engine);
        result
    }
}

fn write_wave(path: &Path, rate: u32, samples: &[f32]) -> std::io::Result<()> {
    let mut wave = BufWriter::new(OpenOptions::new().write(true).create_new(true).open(path)?);
    let byte_count = samples.len() as u32 * 2;
    wave.write_all(b"RIFF")?;
    wave.write_all(&(36 + byte_count).to_le_bytes())?;
    wave.write_all(b"WAVEfmt \x10\0\0\0\x01\0\x01\0")?;
    wave.write_all(&rate.to_le_bytes())?;
    wave.write_all(&(rate * 2).to_le_bytes())?;
    wave.write_all(b"\x02\0\x10\0data")?;
    wave.write_all(&byte_count.to_le_bytes())?;
    for sample in samples {
        wave.write_all(&((*sample * 32768.0) as i16).to_le_bytes())?;
    }
    wave.flush()
}
