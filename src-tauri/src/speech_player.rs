//! Plays generated speech on Linux through the desktop's own player: PipeWire, then PulseAudio, then ALSA.
//! Linux has no system voices, so the catalog is empty and only Supertonic speaks. The default output is used.
use crate::voice_core::{Catalog, SpeechProvider};
use std::{
    io::ErrorKind,
    path::Path,
    process::{Child, Command, Stdio},
};

const APP: &str = "FrameShift Command";
const STREAM: &str = "FrameShift speech";
const ROLE: &str = "Assistant";

#[derive(Debug)]
pub struct Player {
    child: Option<Child>,
}

impl Player {
    pub fn new() -> Result<Self, String> {
        Ok(Self { child: None })
    }

    /// Starts playing a WAV file; `volume` is 0-100. The output id is ignored: Linux lists no outputs.
    pub fn play_wav(&mut self, path: &Path, _output: &str, volume: u16) -> Result<(), String> {
        self.cancel()?;
        let level = f64::from(volume.min(100)) / 100.0;
        // WHY the stream identity: WirePlumber remembers a stream's volume per media role, and pw-play's default
        // role is Music, so FrameShift inherited whatever the Music role was last turned down to (-29 dB on one
        // test machine). As an Assistant stream named "FrameShift Command" it keeps its own volume.
        // WHY aplay last and without a volume: it has no volume option, and it bypasses the sound server.
        let players = [
            (
                "pw-play",
                vec![
                    format!("--volume={level:.2}"),
                    format!("--properties={{ application.name = \"{APP}\" media.name = \"{STREAM}\" media.role = \"{ROLE}\" }}"),
                ],
            ),
            (
                "paplay",
                vec![
                    format!("--volume={}", (level * 65536.0).round() as u32),
                    format!("--client-name={APP}"),
                    format!("--stream-name={STREAM}"),
                    format!("--property=media.role={ROLE}"),
                ],
            ),
            ("aplay", vec!["--quiet".to_string()]),
        ];
        for (program, args) in players {
            let started = Command::new(program)
                .args(args)
                .arg(path)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
            match started {
                Ok(child) => {
                    self.child = Some(child);
                    return Ok(());
                }
                Err(error) if error.kind() == ErrorKind::NotFound => continue,
                Err(error) => return Err(format!("Could not start {program}: {error}")),
            }
        }
        Err("No audio player found. Install PipeWire (pw-play), PulseAudio (paplay) or ALSA (aplay).".into())
    }
}

impl SpeechProvider for Player {
    fn catalog(&mut self) -> Result<Catalog, String> {
        Ok(Catalog::default())
    }

    fn start(
        &mut self,
        _text: &str,
        voice: &str,
        _output: &str,
        _rate: i32,
        _volume: u16,
    ) -> Result<(), String> {
        Err(format!(
            "Voice {voice} is not available. Install the Supertonic voices in the Voice Library."
        ))
    }

    fn speaking(&mut self) -> Result<bool, String> {
        let Some(child) = self.child.as_mut() else {
            return Ok(false);
        };
        let Some(status) = child.try_wait().map_err(|e| e.to_string())? else {
            return Ok(true);
        };
        self.child = None;
        if status.success() {
            Ok(false)
        } else {
            Err(format!("Audio playback failed ({status})"))
        }
    }

    fn cancel(&mut self) -> Result<(), String> {
        let Some(mut child) = self.child.take() else {
            return Ok(());
        };
        // WHY: the player may have just exited on its own; either way it must be reaped.
        let _ = child.kill();
        child.wait().map(|_| ()).map_err(|e| e.to_string())
    }
}
