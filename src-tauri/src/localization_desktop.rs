use crate::{
    db::Database,
    desktop_startup::Preferences,
    error::{AppError, CommandResult, ErrorCode},
    localization::{
        normalize, resolve, LanguagePreferences, LocalizationSnapshot, LocalizedMessage, PREF,
    },
};
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
use tauri::{Emitter, Manager, State};

pub const LOCALE_EVENT: &str = "localization-changed";
const OVERLAY_WINDOWS: [(&str, &str); 5] = [
    ("carrier-overlay", "carrier"),
    ("explorer-notification", "discovery"),
    ("exobiology-tracker", "exobiology"),
    ("navigation-overlay", "navigation"),
    ("surface-tracker", "surface"),
];

pub(crate) fn overlay_caption(app: &tauri::AppHandle, window: &str) -> &'static str {
    let locale = app.try_state::<LocalizationRuntime>().and_then(|runtime| {
        runtime
            .0
            .lock()
            .ok()
            .map(|state| state.current.application_locale.clone())
    });
    crate::localization::overlay_caption(
        locale.as_deref().unwrap_or(crate::localization::ENGLISH),
        window,
    )
    .unwrap_or("FrameShift Command")
}
pub struct LocalizationRuntime(Mutex<LanguageState>);
struct LanguageState {
    current: LocalizationSnapshot,
    system: Option<&'static str>,
    game: Option<&'static str>,
    directory: Option<PathBuf>,
}

pub fn initial(
    connection: &rusqlite::Connection,
    fresh: bool,
    directory: Option<&Path>,
) -> LocalizationRuntime {
    let defaults = LanguagePreferences::initial(fresh);
    let preferences = match Database::read_pref(connection, PREF) {
        Ok(Some(saved)) => LanguagePreferences::from_stored(saved).unwrap_or_else(|| {
            tracing::warn!("Stored localization preferences are invalid or newer than this build");
            defaults.clone()
        }),
        Ok(None) => {
            if let Err(error) = Database::write_pref(connection, PREF, &defaults.stored()) {
                tracing::warn!(%error, "Could not persist the initial localization preferences");
            }
            defaults
        }
        Err(error) => {
            tracing::warn!(%error, "Could not load localization preferences");
            defaults
        }
    };
    let system = system_language();
    let game = directory.and_then(|path| read_game_language(connection, path));
    let current = resolve(&preferences, game, system, cfg!(feature = "preview"), 1);
    LocalizationRuntime(Mutex::new(LanguageState {
        current,
        system,
        game,
        directory: directory.map(Path::to_owned),
    }))
}

pub(crate) fn effective_speech_locale(
    app: &tauri::AppHandle,
) -> Option<crate::speech_messages::SpeechLocale> {
    app.state::<LocalizationRuntime>()
        .0
        .lock()
        .ok()
        .and_then(|state| {
            crate::speech_messages::SpeechLocale::resolve(&state.current.speech_locale)
        })
}

#[tauri::command]
pub fn get_localization(
    localization: State<LocalizationRuntime>,
) -> CommandResult<LocalizationSnapshot> {
    Ok(localization
        .0
        .lock()
        .map_err(|_| {
            AppError::localized(ErrorCode::Internal, LocalizedMessage::LanguageUnavailable)
        })?
        .current
        .clone())
}

#[tauri::command]
pub fn set_localization(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    storage: State<Preferences>,
    localization: State<LocalizationRuntime>,
    preferences: LanguagePreferences,
) -> CommandResult<LocalizationSnapshot> {
    if window.label() != "main" {
        return Err(AppError::localized(
            ErrorCode::Internal,
            LocalizedMessage::LanguageMainWindow,
        ));
    }
    if !preferences.valid() {
        return Err(AppError::localized(
            ErrorCode::Internal,
            LocalizedMessage::LanguageUnsupported,
        ));
    }
    let mut language = localization.0.lock().map_err(|_| {
        AppError::localized(ErrorCode::Internal, LocalizedMessage::LanguageUnavailable)
    })?;
    let update_captions = if language.current.preferences != preferences {
        storage.write(PREF, &preferences.stored())?;
        update(&app, &mut language, &preferences)
    } else {
        false
    };
    let current = language.current.clone();
    drop(language);
    if update_captions {
        sync_overlay_captions(&app);
    }
    Ok(current)
}

fn update(
    app: &tauri::AppHandle,
    state: &mut LanguageState,
    preferences: &LanguagePreferences,
) -> bool {
    let mut next = resolve(
        preferences,
        state.game,
        state.system,
        state.current.preview,
        state.current.revision,
    );
    if state.current == next {
        return false;
    }
    if state.current.speech_locale != next.speech_locale {
        crate::voice::set_speech_locale(
            app,
            crate::speech_messages::SpeechLocale::resolve(&next.speech_locale),
        );
    }
    let app_language_changed = state.current.application_locale != next.application_locale;
    next.revision = next.revision.wrapping_add(1);
    state.current = next;
    if let Err(error) = app.emit(LOCALE_EVENT, &state.current) {
        tracing::warn!(%error, "Could not send updated language settings");
    }
    app_language_changed
}

fn sync_overlay_captions(app: &tauri::AppHandle) {
    let handle = app.clone();
    // Read the latest committed locale after the state lock is released.
    if let Err(error) = app.run_on_main_thread(move || {
        for (label, key) in OVERLAY_WINDOWS {
            if let Some(window) = handle.get_webview_window(label) {
                if let Err(error) = window.set_title(overlay_caption(&handle, key)) {
                    tracing::warn!(%error, label, "Could not localize overlay caption");
                }
            }
        }
    }) {
        tracing::warn!(%error, "Could not schedule overlay caption update");
    }
}

pub fn track_directory(app: &tauri::AppHandle, directory: &Path) {
    let localization = app.state::<LocalizationRuntime>();
    let Ok(mut state) = localization.0.lock() else {
        return;
    };
    if state.directory.as_deref() == Some(directory) {
        return;
    }
    state.directory = Some(directory.to_owned());
    state.game = None;
    let preferences = state.current.preferences.clone();
    let captions = update(app, &mut state, &preferences);
    drop(state);
    if captions {
        sync_overlay_captions(app);
    }
}

/// Read metadata from already accepted rows after journal scans. No second journal reader.
pub fn observe_game_language(
    app: &tauri::AppHandle,
    detected: Option<&'static str>,
    directory: &Path,
    stopped: &AtomicBool,
) {
    // WHY: incomplete, unknown or temporarily unavailable headers must not overwrite a valid reading.
    let Some(detected) = detected else {
        return;
    };
    let localization = app.state::<LocalizationRuntime>();
    let Ok(mut state) = localization.0.lock() else {
        return;
    };
    if stopped.load(Ordering::SeqCst)
        || state.directory.as_deref() != Some(directory)
        || state.game == Some(detected)
    {
        return;
    }
    state.game = Some(detected);
    let preferences = state.current.preferences.clone();
    let captions = update(app, &mut state, &preferences);
    drop(state);
    if captions {
        sync_overlay_captions(app);
    }
}

pub(crate) fn read_game_language(
    connection: &rusqlite::Connection,
    directory: &Path,
) -> Option<&'static str> {
    match latest_game_language(connection, directory) {
        Ok(locale) => locale,
        Err(error) => {
            tracing::warn!(%error, "Could not read the journal language");
            None
        }
    }
}

fn latest_game_language(
    connection: &rusqlite::Connection,
    directory: &Path,
) -> rusqlite::Result<Option<&'static str>> {
    let (lo, hi) = crate::journal::source_range(directory);
    let mut query = connection.prepare_cached(
        "SELECT data,timestamp FROM journal_events WHERE source>=?1 AND source<?2
         AND event IN ('Fileheader','FileHeader','fileheader')
         ORDER BY timestamp DESC,source_order DESC,position DESC,rowid DESC",
    )?;
    let mut rows = query.query([lo, hi])?;
    while let Some(row) = rows.next()? {
        if chrono::DateTime::parse_from_rfc3339(row.get_ref(1)?.as_str()?).is_err() {
            continue;
        }
        let data = row.get_ref(0)?.as_str()?;
        if let Ok(header) = serde_json::from_str::<serde_json::Value>(data) {
            if header["gameversion"]
                .as_str()
                .is_some_and(|version| version.starts_with("3."))
            {
                continue;
            }
            if let Some(locale) = header["language"]
                .as_str()
                .and_then(|value| normalize(value, true))
            {
                return Ok(Some(locale));
            }
        }
    }
    Ok(None)
}

#[cfg(windows)]
fn system_language() -> Option<&'static str> {
    use windows_sys::Win32::Globalization::{GetUserPreferredUILanguages, MUI_LANGUAGE_NAME};
    let (mut count, mut length) = (0, 0);
    // SAFETY: the length query accepts a null buffer and both output pointers are writable.
    if unsafe {
        GetUserPreferredUILanguages(
            MUI_LANGUAGE_NAME,
            &mut count,
            std::ptr::null_mut(),
            &mut length,
        )
    } == 0
        || !(2..=32_768).contains(&length)
    {
        return None;
    }
    let mut buffer = vec![0_u16; length as usize];
    // SAFETY: the buffer is writable for exactly the requested count of UTF-16 code units.
    if unsafe {
        GetUserPreferredUILanguages(
            MUI_LANGUAGE_NAME,
            &mut count,
            buffer.as_mut_ptr(),
            &mut length,
        )
    } == 0
    {
        return None;
    }
    buffer
        .split(|ch| *ch == 0)
        .filter_map(|name| String::from_utf16(name).ok())
        .find_map(|name| normalize(&name, false))
}

#[cfg(not(windows))]
fn system_language() -> Option<&'static str> {
    linux_language(|key| std::env::var(key).ok())
}

#[cfg(any(test, not(windows)))]
fn linux_language(read: impl Fn(&str) -> Option<String>) -> Option<&'static str> {
    let primary = ["LC_ALL", "LC_MESSAGES", "LANG"]
        .into_iter()
        .filter_map(&read)
        .find(|value| !value.trim().is_empty())?;
    if matches!(primary.trim().split(['.', '@']).next(), Some("C" | "POSIX")) {
        return None;
    }
    read("LANGUAGE")
        .and_then(|value| value.split(':').find_map(|name| normalize(name, false)))
        .or_else(|| normalize(&primary, false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn linux_precedence_honours_messages_and_the_c_locale() {
        let lang = |key: &str| match key {
            "LANGUAGE" => Some("xx:de_AT:fr".into()),
            "LC_MESSAGES" => Some("es_ES.UTF-8".into()),
            "LANG" => Some("fr_FR".into()),
            _ => None,
        };
        assert_eq!(linux_language(lang), Some("de-DE"));
        assert_eq!(
            linux_language(|key| if key == "LC_ALL" {
                Some("C.UTF-8".into())
            } else {
                lang(key)
            }),
            None
        );
        assert_eq!(
            linux_language(|key| if key == "LANGUAGE" { None } else { lang(key) }),
            Some("es-ES")
        );
    }

    #[test]
    fn journal_lookup_uses_the_latest_valid_live_header_in_this_directory() {
        let db = Database::memory().unwrap();
        let directory = Path::new("active");
        for (dir, filename, time, language, version) in [
            (
                "active",
                "Journal.new.log",
                "2026-02-04T00:00:00Z",
                "French/FR",
                "4.3",
            ),
            (
                "active",
                "Journal.unsupported.log",
                "2026-02-04T01:00:00Z",
                "xx-XX",
                "4.3",
            ),
            (
                "active",
                "Journal.legacy.log",
                "2026-02-04T02:00:00Z",
                "Russian/RU",
                "3.8",
            ),
            (
                "other",
                "Journal.new.log",
                "2026-02-04T03:00:00Z",
                "English/UK",
                "4.3",
            ),
            (
                "active",
                "Journal.historical.log",
                "2026-02-01T04:00:00Z",
                "German/DE",
                "4.3",
            ),
        ] {
            db.connection.execute(
                "INSERT INTO journal_events (source,position,digest,timestamp,event,data) VALUES (?1,0,'fixture',?2,'FileHeader',?3)",
                rusqlite::params![Path::new(dir).join(filename).to_string_lossy(), time, json!({"language":language,"gameversion":version}).to_string()],
            ).unwrap();
        }
        assert_eq!(
            latest_game_language(&db.connection, directory).unwrap(),
            Some("fr-FR")
        );
    }

    #[test]
    fn existing_database_keeps_english_and_other_preferences_after_restart() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("frameshift.sqlite");
        let voice = json!({"enabled": true, "volume": 22});
        {
            let db = Database::open(&path).unwrap();
            db.set_pref("voice_announcements_v1", &voice).unwrap();
            let runtime = initial(&db.connection, false, None);
            assert_eq!(
                runtime.0.lock().unwrap().current.application_locale,
                "en-GB"
            );
            let preferences = LanguagePreferences {
                speech_mode: crate::localization::SpeechLanguageMode::Manual,
                speech_locale: "pt-BR".into(),
                ..LanguagePreferences::initial(false)
            };
            db.set_pref(PREF, &preferences.stored()).unwrap();
        }
        let db = Database::open(&path).unwrap();
        let runtime = initial(&db.connection, false, None);
        let state = runtime.0.lock().unwrap();
        assert_eq!(state.current.speech_locale, "pt-BR");
        assert!(state.current.speech_implemented);
        assert_eq!(db.get_pref("voice_announcements_v1").unwrap(), Some(voice));
    }
}
