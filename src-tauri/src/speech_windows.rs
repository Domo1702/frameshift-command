//! SAPI COM objects stay on one owned native worker. No process, service or network.
use crate::voice_core::{Catalog, Output};
use windows::{
    core::{Interface, PCWSTR, PWSTR},
    Win32::{Media::Speech::*, System::Com::*},
};

pub struct Sapi {
    voice: Option<ISpVoice>,
    stream: Option<ISpStream>,
}
unsafe fn take(p: PWSTR) -> String {
    let s = p.to_string().unwrap_or_default();
    CoTaskMemFree(Some(p.0.cast()));
    s
}
unsafe fn string(key: &ISpDataKey, value: PCWSTR) -> String {
    key.GetStringValue(value)
        .map(|p| take(p))
        .unwrap_or_default()
}
unsafe fn tokens(category: PCWSTR) -> Result<Vec<ISpObjectToken>, String> {
    let cat: ISpObjectTokenCategory =
        CoCreateInstance(&SpObjectTokenCategory, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
    cat.SetId(category, false).map_err(|e| e.to_string())?;
    let items = cat
        .EnumTokens(PCWSTR::null(), PCWSTR::null())
        .map_err(|e| e.to_string())?;
    let mut count = 0;
    items.GetCount(&mut count).map_err(|e| e.to_string())?;
    (0..count.min(256))
        .map(|i| items.Item(i).map_err(|e| e.to_string()))
        .collect()
}
unsafe fn id(token: &ISpObjectToken) -> String {
    token.GetId().map(|p| take(p)).unwrap_or_default()
}
impl Sapi {
    pub fn new() -> Result<Self, String> {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED)
                .ok()
                .map_err(|e| e.to_string())?;
            match CoCreateInstance(&SpVoice, None, CLSCTX_ALL) {
                Ok(v) => Ok(Self {
                    voice: Some(v),
                    stream: None,
                }),
                Err(e) => {
                    CoUninitialize();
                    Err(e.to_string())
                }
            }
        }
    }
    pub fn play_wav(
        &mut self,
        path: &std::path::Path,
        output: &str,
        volume: u16,
    ) -> Result<(), String> {
        self.cancel()?;
        unsafe {
            let v = self.voice.as_ref().ok_or("Speech engine unavailable")?;
            if output.is_empty() {
                v.SetOutput(None, true).map_err(|e| e.to_string())?;
            } else {
                let t = tokens(SPCAT_AUDIOOUT)?
                    .into_iter()
                    .find(|t| id(t) == output)
                    .ok_or("Selected audio output is unavailable")?;
                v.SetOutput(&t, true).map_err(|e| e.to_string())?;
            }
            v.SetVolume(volume.min(100)).map_err(|e| e.to_string())?;
            v.SetRate(0).map_err(|e| e.to_string())?;
            let stream: ISpStream =
                CoCreateInstance(&SpStream, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
            use std::os::windows::ffi::OsStrExt;
            let name: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
            stream
                .BindToFile(PCWSTR(name.as_ptr()), SPFM_OPEN_READONLY, None, None, 0)
                .map_err(|e| e.to_string())?;
            v.SpeakStream(&stream, (SPF_ASYNC.0 | SPF_PURGEBEFORESPEAK.0) as u32, None)
                .map_err(|e| e.to_string())?;
            self.stream = Some(stream);
            Ok(())
        }
    }
}
impl Drop for Sapi {
    fn drop(&mut self) {
        unsafe {
            if let Some(v) = self.voice.take() {
                let _ = v.Speak(PCWSTR::null(), SPF_PURGEBEFORESPEAK.0 as u32, None);
                drop(v);
            }
            // Release every COM object before leaving the apartment; `stream` would otherwise outlive it.
            drop(self.stream.take());
            CoUninitialize();
        }
    }
}
impl Sapi {
    pub fn catalog(&mut self) -> Result<Catalog, String> {
        unsafe {
            let outputs = tokens(SPCAT_AUDIOOUT)?
                .iter()
                .map(|t| Output {
                    id: id(t),
                    name: string(t, PCWSTR::null()),
                })
                .collect();
            Ok(Catalog {
                voices: vec![],
                outputs,
            })
        }
    }
    pub fn speaking(&mut self) -> Result<bool, String> {
        unsafe {
            let mut status = SPVOICESTATUS::default();
            self.voice
                .as_ref()
                .ok_or("Speech engine unavailable")?
                .GetStatus(&mut status, std::ptr::null_mut())
                .map_err(|e| e.to_string())?;
            status
                .hrLastResult
                .ok()
                .map_err(|e| format!("Windows speech playback: {e}"))?;
            let voice = self.voice.as_ref().ok_or("Speech engine unavailable")?;
            // Preserve S_FALSE: the generated convenience wrapper maps it to Ok(()).
            // A zero-time poll checks queued synthesis as well as active rendering.
            let result = (Interface::vtable(voice).WaitUntilDone)(Interface::as_raw(voice), 0);
            result.ok().map_err(|e| e.to_string())?;
            Ok(result.0 == 1)
        }
    }
    pub fn cancel(&mut self) -> Result<(), String> {
        let result = unsafe {
            self.voice
                .as_ref()
                .ok_or("Speech engine unavailable")?
                .Speak(PCWSTR::null(), SPF_PURGEBEFORESPEAK.0 as u32, None)
                .map_err(|e| e.to_string())
        };
        self.stream.take();
        result
    }
}
