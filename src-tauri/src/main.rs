#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
fn main() {
    #[cfg(windows)]
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--supertonic-worker")) {
        std::process::exit(
            if frameshift_command_core::speech_supertonic_windows::run().is_ok() {
                0
            } else {
                1
            },
        );
    }
    frameshift_command_core::run();
}
