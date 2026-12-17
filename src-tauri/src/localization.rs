//! Locale data shared with Vite. Gameplay and journal reduction never depend on presentation locale.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::LazyLock;
use ts_rs::TS;

pub const ENGLISH: &str = "en-GB";
pub const PREF: &str = "localization_v1";

#[cfg(any(feature = "desktop", test))]
pub(crate) fn overlay_caption(locale: &str, window: &str) -> Option<&'static str> {
    static OVERLAYS: LazyLock<BTreeMap<&str, Value>> = LazyLock::new(|| {
        macro_rules! catalogue {
            ($locale:literal) => {
                (
                    $locale,
                    serde_json::from_str(include_str!(concat!(
                        "../../src/localization/locales/",
                        $locale,
                        "/overlay.json"
                    )))
                    .expect("validated overlay catalogue"),
                )
            };
        }
        BTreeMap::from([
            catalogue!("en-GB"),
            catalogue!("de-DE"),
            catalogue!("fr-FR"),
            catalogue!("es-ES"),
            catalogue!("ru-RU"),
            catalogue!("pt-BR"),
        ])
    });
    let caption = |locale| {
        OVERLAYS
            .get(locale)?
            .get("nativeWindows")?
            .get(window)?
            .as_str()
    };
    caption(locale).or_else(|| caption(ENGLISH))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Locale {
    os_aliases: Vec<String>,
    game_aliases: Vec<String>,
    readiness: String,
    supertonic_code: String,
    speech_implemented: bool,
}
pub(crate) fn speech_locale(id: &str) -> Option<(&'static str, &'static str)> {
    let (id, info) = REGISTRY.get_key_value(id)?;
    info.speech_implemented
        .then_some((id.as_str(), info.supertonic_code.as_str()))
}

static REGISTRY: LazyLock<BTreeMap<String, Locale>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/localization/registry.json"))
        .expect("the bundled locale registry is validated by localization tests")
});

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum ApplicationLanguageMode {
    Game,
    System,
    #[default]
    Manual,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum SpeechLanguageMode {
    #[default]
    Application,
    Manual,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LanguagePreferences {
    pub application_mode: ApplicationLanguageMode,
    pub application_locale: String,
    pub speech_mode: SpeechLanguageMode,
    pub speech_locale: String,
}
impl LanguagePreferences {
    pub fn initial(fresh: bool) -> Self {
        Self {
            application_mode: if fresh {
                ApplicationLanguageMode::System
            } else {
                ApplicationLanguageMode::Manual
            },
            application_locale: ENGLISH.into(),
            speech_mode: SpeechLanguageMode::Application,
            speech_locale: ENGLISH.into(),
        }
    }

    pub fn valid(&self) -> bool {
        REGISTRY.contains_key(&self.application_locale)
            && REGISTRY.contains_key(&self.speech_locale)
    }

    pub fn from_stored(value: Value) -> Option<Self> {
        if value["version"] != 1 {
            return None;
        }
        let preferences: Self = serde_json::from_value(value).ok()?;
        preferences.valid().then_some(preferences)
    }

    pub fn stored(&self) -> Value {
        serde_json::json!({
            "version": 1,
            "applicationMode": self.application_mode,
            "applicationLocale": self.application_locale,
            "speechMode": self.speech_mode,
            "speechLocale": self.speech_locale,
        })
    }
}

/// A localized journal field needs a documented game language or an exact regional tag.
pub fn journal_term_locale(value: &str) -> Option<&'static str> {
    let value = value.trim().replace('_', "-");
    REGISTRY
        .iter()
        .find(|(id, locale)| {
            id.eq_ignore_ascii_case(&value)
                || locale
                    .game_aliases
                    .iter()
                    .any(|alias| alias.eq_ignore_ascii_case(&value))
        })
        .map(|(id, _)| id.as_str())
}

/// Normalize system language tags (including POSIX encoding/modifiers) and documented journal aliases.
pub fn normalize(value: &str, journal: bool) -> Option<&'static str> {
    let value = value.trim();
    if value.is_empty() || value.len() > 80 {
        return None;
    }
    if journal {
        if let Some((id, _)) = REGISTRY.iter().find(|(_, locale)| {
            locale
                .game_aliases
                .iter()
                .any(|alias| alias.eq_ignore_ascii_case(value))
        }) {
            return Some(id);
        }
    }
    let base = value.split(['.', '@']).next()?.replace('_', "-");
    let mut parts = base.split('-');
    let language = parts.next()?;
    if parts.any(|part| {
        !(1..=8).contains(&part.len()) || !part.bytes().all(|b| b.is_ascii_alphanumeric())
    }) {
        return None;
    }
    REGISTRY
        .iter()
        .find(|(id, locale)| {
            id.eq_ignore_ascii_case(&base)
                || locale
                    .os_aliases
                    .iter()
                    .any(|alias| alias.eq_ignore_ascii_case(language))
        })
        .map(|(id, _)| id.as_str())
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LocalizationSnapshot {
    pub revision: u32,
    pub preferences: LanguagePreferences,
    pub preferred_locale: String,
    pub application_locale: String,
    pub speech_locale: String,
    pub supertonic_code: String,
    pub speech_implemented: bool,
    pub preview: bool,
}
pub fn resolve(
    preferences: &LanguagePreferences,
    game: Option<&str>,
    system: Option<&str>,
    preview: bool,
    revision: u32,
) -> LocalizationSnapshot {
    let system = system.filter(|id| REGISTRY.contains_key(*id));
    let game = game.filter(|id| REGISTRY.contains_key(*id));
    let preferred = match preferences.application_mode {
        ApplicationLanguageMode::Manual => Some(preferences.application_locale.as_str()),
        ApplicationLanguageMode::Game => game.or(system),
        ApplicationLanguageMode::System => system,
    };
    let preferred = preferred
        .filter(|id| REGISTRY.contains_key(*id))
        .unwrap_or(ENGLISH);
    let application = if REGISTRY[preferred].readiness == "available" || preview {
        preferred
    } else {
        ENGLISH
    };
    let speech = match preferences.speech_mode {
        SpeechLanguageMode::Application => application,
        SpeechLanguageMode::Manual => &preferences.speech_locale,
    };
    // A validated preference always has a mapping. The optional lookup also makes invalid inputs fail closed.
    let capability = REGISTRY.get(speech);
    LocalizationSnapshot {
        revision,
        preferences: preferences.clone(),
        preferred_locale: preferred.into(),
        application_locale: application.into(),
        speech_locale: speech.into(),
        supertonic_code: capability
            .map(|entry| entry.supertonic_code.clone())
            .unwrap_or_default(),
        speech_implemented: capability.is_some_and(|entry| entry.speech_implemented),
        preview,
    }
}

/// A typed presentation payload. Existing alert/event delivery and thresholds are independent of this descriptor.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(tag = "messageKey", content = "arguments")]
#[ts(export)]
pub enum LocalizedMessage {
    #[serde(rename = "notifications:hull.title")]
    HullTitle,
    #[serde(rename = "notifications:hull.message")]
    HullIntegrity { percent: f64 },
    #[serde(rename = "notifications:operations.hullAt")]
    OperationHullAt { percent: f64 },
    #[serde(rename = "errors:language.unavailable")]
    LanguageUnavailable,
    #[serde(rename = "errors:language.mainWindow")]
    LanguageMainWindow,
    #[serde(rename = "errors:language.unsupported")]
    LanguageUnsupported,
    #[serde(rename = "errors:commander.selectRecorded")]
    CommanderSelectRecorded,
    #[serde(rename = "errors:commander.selectImported")]
    CommanderSelectImported,
    #[serde(rename = "errors:commander.notFound")]
    CommanderNotFound,
    #[serde(rename = "errors:commander.chooseLive")]
    CommanderChooseLive,
    #[serde(rename = "errors:commander.chooseLiveMining")]
    CommanderChooseLiveMining,
    #[serde(rename = "errors:commander.changedReloadCombat")]
    CommanderChangedReloadCombat,
    #[serde(rename = "errors:commander.changedRefreshMining")]
    CommanderChangedRefreshMining,
    #[serde(rename = "errors:commander.changedRefreshInspector")]
    CommanderChangedRefreshInspector,
    #[serde(rename = "errors:profile.changedRetry")]
    ProfileChangedRetry,
    #[serde(rename = "errors:profile.changedRetrySelected")]
    ProfileChangedRetrySelected,
    #[serde(rename = "errors:profile.changedSavePlan")]
    ProfileChangedSavePlan,
    #[serde(rename = "errors:profile.changedSaveAgain")]
    ProfileChangedSaveAgain,
    #[serde(rename = "errors:profile.changedSelectSpecies")]
    ProfileChangedSelectSpecies,
    #[serde(rename = "errors:profile.changedSelectLocation")]
    ProfileChangedSelectLocation,
    #[serde(rename = "errors:journal.chooseDirectory")]
    JournalChooseDirectory,
    #[serde(rename = "errors:journal.directoryMissing")]
    JournalDirectoryMissing,
    #[serde(rename = "errors:backup.sqliteFile")]
    BackupSqliteFile,
    #[serde(rename = "errors:backup.fileName")]
    BackupFileName,
    #[serde(rename = "errors:backup.folder")]
    BackupFolder,
    #[serde(rename = "errors:backup.folderMissing")]
    BackupFolderMissing,
    #[serde(rename = "errors:backup.journalFolder")]
    BackupJournalFolder,
    #[serde(rename = "errors:canonn.replay")]
    CanonnReplay,
    #[serde(rename = "errors:canonn.consent")]
    CanonnConsent,
    #[serde(rename = "errors:canonn.systemChanged")]
    CanonnSystemChanged,
    #[serde(rename = "errors:canonn.communityDisabled")]
    CanonnCommunityDisabled,
    #[serde(rename = "errors:canonn.noCache")]
    CanonnNoCache,
    #[serde(rename = "errors:canonn.throttled")]
    CanonnThrottled,
    #[serde(rename = "errors:edsm.consent")]
    EdsmConsent,
    #[serde(rename = "errors:edsm.consentSystemName")]
    EdsmConsentSystemName,
    #[serde(rename = "errors:edsm.routeReplay")]
    EdsmRouteReplay,
    #[serde(rename = "errors:edsm.routeNoCache")]
    EdsmRouteNoCache,
    #[serde(rename = "errors:edsm.routeThrottled")]
    EdsmRouteThrottled,
    #[serde(rename = "errors:edsm.routeUnreachable")]
    EdsmRouteUnreachable,
    #[serde(rename = "errors:edsm.routeUnavailable")]
    EdsmRouteUnavailable,
    #[serde(rename = "errors:edsm.galaxyReplay")]
    EdsmGalaxyReplay,
    #[serde(rename = "errors:edsm.throttled")]
    EdsmThrottled,
    #[serde(rename = "errors:edsm.stateChanged")]
    EdsmStateChanged,
    #[serde(rename = "errors:edsm.radius")]
    EdsmRadius,
    #[serde(rename = "errors:edsm.systemName")]
    EdsmSystemName,
    #[serde(rename = "errors:markets.replay")]
    MarketsReplay,
    #[serde(rename = "errors:markets.consent")]
    MarketsConsent,
    #[serde(rename = "errors:markets.throttled")]
    MarketsThrottled,
    #[serde(rename = "errors:markets.stateChangedFallback")]
    MarketsStateChangedFallback,
    #[serde(rename = "errors:markets.stateChanged")]
    MarketsStateChanged,
    #[serde(rename = "errors:markets.chooseCommodity")]
    MarketsChooseCommodity,
    #[serde(rename = "errors:search.replay")]
    SearchReplay,
    #[serde(rename = "errors:search.consent")]
    SearchConsent,
    #[serde(rename = "errors:search.stateChanged")]
    SearchStateChanged,
    #[serde(rename = "errors:search.radius")]
    SearchRadius,
    #[serde(rename = "errors:search.preEngineered")]
    SearchPreEngineered,
    #[serde(rename = "errors:search.noOutfittingIdentity")]
    SearchNoOutfittingIdentity,
    #[serde(rename = "errors:search.noRingHotspot")]
    SearchNoRingHotspot,
    #[serde(rename = "errors:search.noPlanetaryComposition")]
    SearchNoPlanetaryComposition,
    #[serde(rename = "errors:search.chooseRawMaterial")]
    SearchChooseRawMaterial,
    #[serde(rename = "errors:search.securitySystemsOnly")]
    SearchSecuritySystemsOnly,
    #[serde(rename = "errors:search.permitSystemsOnly")]
    SearchPermitSystemsOnly,
    #[serde(rename = "errors:search.factionStateSystemsOnly")]
    SearchFactionStateSystemsOnly,
    #[serde(rename = "errors:search.traderSubtypeStations")]
    SearchTraderSubtypeStations,
    #[serde(rename = "errors:search.hgeState")]
    SearchHgeState,
    #[serde(rename = "errors:provider.http")]
    ProviderHttp { provider: String, status: u16 },
    #[serde(rename = "errors:navigation.networkReplay")]
    NavigationNetworkReplay,
    #[serde(rename = "errors:navigation.networkConsent")]
    NavigationNetworkConsent,
    #[serde(rename = "errors:navigation.lookupBusy")]
    NavigationLookupBusy,
    #[serde(rename = "errors:navigation.routeSize")]
    NavigationRouteSize,
    #[serde(rename = "errors:navigation.carrierJumps")]
    NavigationCarrierJumps,
    #[serde(rename = "errors:navigation.carrierRange")]
    NavigationCarrierRange,
    #[serde(rename = "errors:navigation.routeLimit")]
    NavigationRouteLimit,
    #[serde(rename = "errors:navigation.waypointLimit")]
    NavigationWaypointLimit,
    #[serde(rename = "errors:navigation.pauseBeforeReplace")]
    NavigationPauseBeforeReplace,
    #[serde(rename = "errors:navigation.routeNotFound")]
    NavigationRouteNotFound,
    #[serde(rename = "errors:navigation.legExceedsRange")]
    NavigationLegExceedsRange,
    #[serde(rename = "errors:navigation.reviewImported")]
    NavigationReviewImported,
    #[serde(rename = "errors:navigation.otherCarrier")]
    NavigationOtherCarrier,
    #[serde(rename = "errors:navigation.otherShip")]
    NavigationOtherShip,
    #[serde(rename = "errors:navigation.routeName")]
    NavigationRouteName,
    #[serde(rename = "errors:navigation.cancelOrPause")]
    NavigationCancelOrPause,
    #[serde(rename = "errors:navigation.sparseReverse")]
    NavigationSparseReverse,
    #[serde(rename = "errors:navigation.shortcutFormat")]
    NavigationShortcutFormat,
    #[serde(rename = "errors:navigation.shortcutDistinct")]
    NavigationShortcutDistinct,
    #[serde(rename = "errors:navigation.unlockHud")]
    NavigationUnlockHud,
    #[serde(rename = "errors:carrier.unlockOverlay")]
    CarrierUnlockOverlay,
    #[serde(rename = "errors:combat.profileName")]
    CombatProfileName,
    #[serde(rename = "errors:combat.profileLimit")]
    CombatProfileLimit,
    #[serde(rename = "errors:combat.missionCount")]
    CombatMissionCount,
    #[serde(rename = "errors:mining.profileSize")]
    MiningProfileSize,
    #[serde(rename = "errors:mining.profileVersion")]
    MiningProfileVersion,
    #[serde(rename = "errors:mining.profileInvalid")]
    MiningProfileInvalid,
    #[serde(rename = "errors:mining.profileSettings")]
    MiningProfileSettings,
    #[serde(rename = "errors:mining.thresholds")]
    MiningThresholds,
    #[serde(rename = "errors:mining.profileExists")]
    MiningProfileExists,
    #[serde(rename = "errors:mining.profileLimit")]
    MiningProfileLimit,
    #[serde(rename = "errors:mining.profileUnknown")]
    MiningProfileUnknown,
    #[serde(rename = "errors:mining.builtInProfile")]
    MiningBuiltInProfile,
    #[serde(rename = "errors:mining.controlUnavailable")]
    MiningControlUnavailable,
    #[serde(rename = "errors:expedition.name")]
    ExpeditionName,
    #[serde(rename = "errors:expedition.waypointLimit")]
    ExpeditionWaypointLimit,
    #[serde(rename = "errors:expedition.bodyRequired")]
    ExpeditionBodyRequired,
    #[serde(rename = "errors:expedition.actionUnavailable")]
    ExpeditionActionUnavailable,
    #[serde(rename = "errors:surface.selectOrganism")]
    SurfaceSelectOrganism,
    #[serde(rename = "errors:hud.enableFirst")]
    HudEnableFirst,
    #[serde(rename = "errors:hud.temporaryLayout")]
    HudTemporaryLayout,
    #[serde(rename = "errors:elitehub.keyInvalid")]
    ElitehubKeyInvalid,
    #[serde(rename = "errors:elitehub.keyRemove")]
    ElitehubKeyRemove,
    #[serde(rename = "errors:elitehub.keyStore")]
    ElitehubKeyStore,
    #[serde(rename = "errors:elitehub.keyRead")]
    ElitehubKeyRead,
    #[serde(rename = "errors:elitehub.replay")]
    ElitehubReplay,
    #[serde(rename = "errors:elitehub.consent")]
    ElitehubConsent,
    #[serde(rename = "errors:elitehub.commanderChanged")]
    ElitehubCommanderChanged,
    #[serde(rename = "errors:elitehub.systemChanged")]
    ElitehubSystemChanged,
    #[serde(rename = "errors:elitehub.legacy")]
    ElitehubLegacy,
    #[serde(rename = "errors:elitehub.searchInProgress")]
    ElitehubSearchInProgress,
    #[serde(rename = "errors:elitehub.cacheCleared")]
    ElitehubCacheCleared,
    #[serde(rename = "errors:elitehub.offline")]
    ElitehubOffline,
    #[serde(rename = "errors:elitehub.noExactMatch")]
    ElitehubNoExactMatch,
    #[serde(rename = "errors:elitehub.keyRejected")]
    ElitehubKeyRejected,
    #[serde(rename = "errors:elitehub.usageLimit")]
    ElitehubUsageLimit,
    #[serde(rename = "errors:elitehub.rejected")]
    ElitehubRejected,
    #[serde(rename = "errors:ai.consent")]
    AiConsent,
    #[serde(rename = "errors:ai.questionLength")]
    AiQuestionLength,
    #[serde(rename = "errors:ai.configureKey")]
    AiConfigureKey,
    #[serde(rename = "errors:ai.connection")]
    AiConnection,
    #[serde(rename = "errors:ai.http")]
    AiHttp { status: u16 },
    #[serde(rename = "errors:ai.noAnswer")]
    AiNoAnswer,
    #[serde(rename = "errors:ai.toolLimit")]
    AiToolLimit,
    #[serde(rename = "errors:credentials.unavailable")]
    CredentialsUnavailable,
    #[serde(rename = "errors:credentials.store")]
    CredentialsStore,
    #[serde(rename = "errors:credentials.remove")]
    CredentialsRemove,
    #[serde(rename = "errors:voice.sampleText")]
    VoiceSampleText,
    #[serde(rename = "errors:voice.sampleVoice")]
    VoiceSampleVoice,
    #[serde(rename = "errors:voice.languageUnavailable")]
    VoiceLanguageUnavailable,
    #[serde(rename = "errors:voice.installSupertonic")]
    VoiceInstallSupertonic,
    #[serde(rename = "errors:voice.packBusy")]
    VoicePackBusy,
    #[serde(rename = "errors:voice.operationRunning")]
    VoiceOperationRunning,
    #[serde(rename = "errors:voice.assignBeforeRemove")]
    VoiceAssignBeforeRemove,
    #[serde(rename = "errors:voice.storageAbsolute")]
    VoiceStorageAbsolute,
    #[serde(rename = "errors:voice.storageJunctions")]
    VoiceStorageJunctions,
    #[serde(rename = "errors:voice.storageSymlinks")]
    VoiceStorageSymlinks,
    #[serde(rename = "errors:voice.storageLocal")]
    VoiceStorageLocal,
    #[serde(rename = "errors:voice.storageNotOwned")]
    VoiceStorageNotOwned,
    #[serde(rename = "errors:voice.userFiles")]
    VoiceUserFiles,
    #[serde(rename = "errors:elitehub.noCache")]
    ElitehubNoCache,
    #[serde(rename = "errors:canonn.offline")]
    CanonnOffline,
    #[serde(rename = "errors:canonn.rateLimit")]
    CanonnRateLimit { seconds: u32 },
    #[serde(rename = "errors:canonn.unavailable")]
    CanonnUnavailable { status: u16 },
    #[serde(rename = "errors:canonn.noBodies")]
    CanonnNoBodies,
    #[serde(rename = "errors:elitehub.unavailable")]
    ElitehubUnavailable,
    /// EliteHub pacing holds refresh back until `until` (RFC 3339), when asking again is fine.
    #[serde(rename = "errors:elitehub.paused")]
    ElitehubPaused { until: String },
    #[serde(rename = "errors:spansh.unreachable")]
    SpanshUnreachable,
    #[serde(rename = "errors:spansh.unavailable")]
    SpanshUnavailable { status: u16 },
    #[serde(rename = "errors:spansh.paused")]
    SpanshPaused { seconds: u32 },
    #[serde(rename = "errors:edsm.unreachable")]
    EdsmUnreachable,
    #[serde(rename = "errors:edsm.unavailable")]
    EdsmUnavailable { status: u16 },
    #[serde(rename = "errors:combat.profileNotFound")]
    CombatProfileNotFound,
    #[serde(rename = "errors:combat.missionNotFound")]
    CombatMissionNotFound,
    #[serde(rename = "errors:mining.noOpenTrip")]
    MiningNoOpenTrip,
    #[serde(rename = "errors:expedition.coordinates")]
    ExpeditionCoordinates,
    #[serde(rename = "errors:expedition.startFirst")]
    ExpeditionStartFirst,
    #[serde(rename = "errors:expedition.noOpenTrip")]
    ExpeditionNoOpenTrip,
    #[serde(rename = "errors:expedition.recordResolved")]
    ExpeditionRecordResolved,
    #[serde(rename = "speech:hull")]
    SpokenHullDamage,
}

impl LocalizedMessage {
    /// The English text of an `errors:` message with its arguments filled in: the `message` every command error
    /// keeps for logs, bug reports and the English fallback. Other namespaces fall back to their key.
    pub(crate) fn english_error(&self) -> String {
        static ERRORS: LazyLock<Value> = LazyLock::new(|| {
            serde_json::from_str(include_str!(
                "../../src/localization/locales/en-GB/errors.json"
            ))
            .expect("the bundled English errors catalogue must be valid JSON")
        });
        let value = serde_json::to_value(self)
            .expect("a LocalizedMessage serializes: its arguments are plain strings and numbers");
        let key = value["messageKey"]
            .as_str()
            .expect("serde tags every LocalizedMessage variant with its messageKey");
        let template = key
            .strip_prefix("errors:")
            .and_then(|path| {
                path.split('.')
                    .try_fold(&*ERRORS, |node, part| node.get(part))
            })
            .and_then(Value::as_str);
        let Some(template) = template else {
            return key.to_owned();
        };
        let mut text = template.to_owned();
        for (name, argument) in value["arguments"].as_object().into_iter().flatten() {
            // WHY: `errors:` arguments are text and whole numbers (HTTP status, seconds), which print as written.
            let shown = match argument {
                Value::String(text) => text.clone(),
                other => other.to_string(),
            };
            text = text.replace(&format!("{{{{{name}}}}}"), &shown);
        }
        text
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn caption_catalogues_follow_the_application_locale_with_english_fallback() {
        for locale in REGISTRY.keys() {
            for window in [
                "carrier",
                "discovery",
                "exobiology",
                "navigation",
                "surface",
            ] {
                let caption = overlay_caption(locale, window).unwrap();
                assert!(caption.starts_with("FrameShift"));
                if locale != ENGLISH {
                    assert_ne!(Some(caption), overlay_caption(ENGLISH, window));
                }
            }
        }
        assert_eq!(
            overlay_caption("unsupported", "surface"),
            overlay_caption(ENGLISH, "surface")
        );
        assert_eq!(overlay_caption(ENGLISH, "unknown"), None);
    }

    #[test]
    fn resolves_regional_os_and_documented_journal_aliases() {
        for (alias, locale) in [
            ("en_IE", "en-GB"),
            ("de_AT.UTF-8", "de-DE"),
            ("fr-CA", "fr-FR"),
            ("es-MX", "es-ES"),
            ("ru-RU", "ru-RU"),
            ("pt_PT", "pt-BR"),
        ] {
            assert_eq!(normalize(alias, false), Some(locale));
        }
        assert_eq!(normalize("French/FR", true), Some("fr-FR"));
        assert_eq!(normalize("French/FR", false), None);
        for invalid in ["", "C.UTF-8", "POSIX", "zz-ZZ", "de-!!", "de/DE"] {
            assert_eq!(normalize(invalid, false), None);
        }
    }

    #[test]
    fn upgrades_keep_english_and_new_installations_follow_the_os() {
        assert_eq!(
            LanguagePreferences::initial(false).application_mode,
            ApplicationLanguageMode::Manual
        );
        assert_eq!(
            LanguagePreferences::initial(true).application_mode,
            ApplicationLanguageMode::System
        );
        let fresh = LanguagePreferences::initial(true);
        assert_eq!(
            LanguagePreferences::from_stored(fresh.stored()),
            Some(fresh.clone())
        );
        assert!(LanguagePreferences::from_stored(serde_json::json!({"version": 2})).is_none());
        assert_eq!(
            resolve(&fresh, Some("de-DE"), Some("fr-FR"), true, 0).application_locale,
            "fr-FR"
        );
        assert_eq!(
            resolve(&fresh, None, None, false, 0).application_locale,
            ENGLISH
        );
    }

    #[test]
    fn game_and_manual_modes_and_speech_locale_are_independent() {
        let mut settings = LanguagePreferences::initial(true);
        settings.application_mode = ApplicationLanguageMode::Game;
        assert_eq!(
            resolve(&settings, Some("ru-RU"), Some("fr-FR"), true, 0).application_locale,
            "ru-RU"
        );
        assert_eq!(
            resolve(&settings, None, Some("fr-FR"), true, 0).application_locale,
            "fr-FR"
        );
        settings.application_mode = ApplicationLanguageMode::Manual;
        settings.application_locale = "de-DE".into();
        settings.speech_mode = SpeechLanguageMode::Manual;
        settings.speech_locale = "pt-BR".into();
        let preview = resolve(&settings, Some("ru-RU"), Some("fr-FR"), true, 1);
        assert_eq!(preview.application_locale, "de-DE");
        assert_eq!(preview.speech_locale, "pt-BR");
        assert_eq!(preview.supertonic_code, "pt");
        assert!(preview.speech_implemented);
        // The five translations are released: an ordinary build shows the chosen language too.
        let public = resolve(&settings, None, None, false, 1);
        assert_eq!(public.preferred_locale, "de-DE");
        assert_eq!(public.application_locale, "de-DE");
        assert_eq!(public.speech_locale, "pt-BR");
    }

    #[test]
    fn resolves_each_independent_language_pair_in_preview_and_public_builds() {
        let locales = [
            ("en-GB", "en"),
            ("de-DE", "de"),
            ("fr-FR", "fr"),
            ("es-ES", "es"),
            ("ru-RU", "ru"),
            ("pt-BR", "pt"),
        ];
        let mut settings = LanguagePreferences::initial(false);
        settings.speech_mode = SpeechLanguageMode::Manual;
        for (application, _) in locales {
            settings.application_locale = application.into();
            for (speech, code) in locales {
                settings.speech_locale = speech.into();
                for preview in [false, true] {
                    let state = resolve(&settings, Some("de-DE"), Some("fr-FR"), preview, 1);
                    assert_eq!(state.preferred_locale, application);
                    assert_eq!(state.application_locale, application);
                    assert_eq!(state.speech_locale, speech);
                    assert_eq!(state.supertonic_code, code);
                    assert!(state.speech_implemented);
                }
            }
        }
    }

    #[test]
    fn native_messages_share_the_master_and_keep_typed_arguments() {
        assert_eq!(
            crate::speech_messages::speech_template(ENGLISH, "hull"),
            Some("Hull damage reported.")
        );
        let message = LocalizedMessage::HullIntegrity { percent: 25.0 };
        assert_eq!(
            serde_json::to_value(message).unwrap()["arguments"]["percent"],
            25.0
        );
        assert_eq!(
            LocalizedMessage::LanguageUnsupported.english_error(),
            "Choose a supported language"
        );
        assert_eq!(
            LocalizedMessage::HullTitle.english_error(),
            "notifications:hull.title"
        );
        assert_eq!(
            LocalizedMessage::AiHttp { status: 429 }.english_error(),
            "OpenAI returned HTTP 429. Check model access, API key and account balance."
        );
        assert_eq!(
            LocalizedMessage::ProviderHttp {
                provider: "Spansh".into(),
                status: 503
            }
            .english_error(),
            "Spansh returned HTTP 503"
        );
        assert_eq!(
            LocalizedMessage::SpanshPaused { seconds: 30 }.english_error(),
            "Spansh asked FrameShift Command to slow down; requests resume in about 30 s"
        );
        assert_eq!(
            crate::speech_messages::Utterance::template(
                "mining.core",
                vec![("material", "Tritium {{token}}".into())]
            )
            .english(),
            "Reported asteroid core: Tritium {{token}}."
        );
    }
}
