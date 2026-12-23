use serde::Deserialize;
use serde_json::Value;
#[cfg(feature = "desktop")]
use std::fmt::Write;

/// The native HUD helper's wire protocol (desktop only, like the helper).
#[cfg(any(feature = "offline-replay", feature = "desktop"))]
pub const PROTOCOL: &str = "2";
#[cfg(feature = "desktop")]
pub const MAX_MESSAGE_BYTES: usize = 4 * 1024 * 1024;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Telemetry {
    pub gui_focus: Option<u8>,
    pub session_ms: i64,
    pub player_supported: bool,
    pub surface: bool,
    pub srv: bool,
    pub hyperspace: bool,
}

impl Telemetry {
    pub fn from_status(status: &Value, session_ms: i64) -> Self {
        let Some(status_ms) = status["timestamp"]
            .as_str()
            .and_then(|stamp| chrono::DateTime::parse_from_rfc3339(stamp).ok())
            .map(|stamp| stamp.timestamp_millis())
        else {
            return Self::default();
        };
        if session_ms == 0 || status_ms < session_ms || status["event"] != "Status" {
            return Self::default();
        }
        let Some(flags) = status["Flags"].as_u64().filter(|n| *n <= u32::MAX as u64) else {
            return Self::default();
        };
        let flags2 = match status.get("Flags2") {
            Some(value) => match value.as_u64() {
                Some(n) => n,
                None => return Self::default(),
            },
            None => 0,
        };
        use crate::status_flags::{any_set, flags as f, flags2 as f2, is_set};
        let in_ship_or_srv = any_set(flags, &[f::IN_MAIN_SHIP, f::IN_FIGHTER, f::IN_SRV]);
        let surface = is_set(flags2, f2::ON_FOOT) && is_set(flags2, f2::ON_FOOT_EXTERIOR);
        let excluded = any_set(
            flags2,
            &[
                f2::IN_TAXI,
                f2::ON_FOOT_IN_HANGAR,
                f2::ON_FOOT_SOCIAL_SPACE,
                f2::TELEPRESENCE_MULTICREW,
                f2::PHYSICAL_MULTICREW,
            ],
        );
        Self {
            gui_focus: status["GuiFocus"]
                .as_u64()
                .and_then(|v| u8::try_from(v).ok())
                .filter(|v| *v <= 11),
            session_ms,
            player_supported: (in_ship_or_srv || surface) && !excluded,
            surface,
            srv: is_set(flags, f::IN_SRV),
            hyperspace: is_set(flags, f::FSD_JUMP) || is_set(flags2, f2::FSD_HYPERDRIVE_CHARGING),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Visibility {
    galaxy: bool,
    system: bool,
    services: bool,
    panels: bool,
    communications: bool,
    scanners: bool,
    other: bool,
    pub inactive: bool,
    hyperspace: bool,
    surface: bool,
    #[serde(default = "allow_srv")]
    srv: bool,
}

fn allow_srv() -> bool {
    true
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Game {
    pub detected: bool,
    pub focused: bool,
    pub minimized: bool,
    pub started_ms: i64,
}

/// Whether the HUD may draw now, and if not, why. `text()` is the wording shown on screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, Deserialize)]
pub enum Decision {
    EmergencyHide,
    FeatureDisabled,
    GameUnavailable,
    StateUnknown,
    WaitingForSession,
    UnsupportedContext,
    CockpitPanels,
    Communications,
    StationServices,
    GalaxyMap,
    SystemMap,
    OrreryOrCodex,
    Scanners,
    Hyperspace,
    GameMinimized,
    GameInactive,
    DisplayModeDisabled,
    Eligible,
    /// Eligible, but the native HUD has not received the frame for this game session yet.
    WaitingForProductionFrame,
}
impl Decision {
    pub const fn text(self) -> &'static str {
        match self {
            Self::EmergencyHide => "Emergency hide is active",
            Self::FeatureDisabled => "Feature disabled",
            Self::GameUnavailable => "Game window unavailable",
            Self::StateUnknown => "Essential game state unknown",
            Self::WaitingForSession => "Waiting for matching game session",
            Self::UnsupportedContext => "Unsupported player context",
            Self::CockpitPanels => "Cockpit panel suppression",
            Self::Communications => "Communications suppression",
            Self::StationServices => "Station services suppression",
            Self::GalaxyMap => "Galaxy map suppression",
            Self::SystemMap => "System map suppression",
            Self::OrreryOrCodex => "Orrery or Codex suppression",
            Self::Scanners => "Scanner suppression",
            Self::Hyperspace => "Hyperspace suppression",
            Self::GameMinimized => "Game minimized",
            Self::GameInactive => "Game inactive",
            Self::DisplayModeDisabled => "Display mode disabled",
            Self::Eligible => "Eligible to render",
            Self::WaitingForProductionFrame => "Waiting for production frame",
        }
    }
}
/// Lets tests assert the on-screen wording directly; production code compares `Decision` values.
#[cfg(test)]
impl PartialEq<&str> for Decision {
    fn eq(&self, other: &&str) -> bool {
        self.text() == *other
    }
}
#[cfg(test)]
impl PartialEq<Decision> for &str {
    fn eq(&self, other: &Decision) -> bool {
        *self == other.text()
    }
}
impl std::fmt::Display for Decision {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.text())
    }
}
#[cfg(feature = "desktop")]
pub fn mirror_gate(mut visibility: Visibility, telemetry: Telemetry, mut game: Game) -> u8 {
    // Match VR focus handling, but keep the desktop live throughout a jump.
    visibility.hyperspace = false;
    visibility.srv = false;
    visibility.surface = false;
    game.focused = true;
    match decision(true, false, false, visibility, telemetry, game) {
        Decision::Eligible => 2,
        Decision::CockpitPanels
        | Decision::Communications
        | Decision::StationServices
        | Decision::GalaxyMap
        | Decision::SystemMap
        | Decision::OrreryOrCodex
        | Decision::Scanners
        | Decision::GameMinimized => 1,
        _ => 0,
    }
}

pub fn decision(
    enabled: bool,
    emergency: bool,
    disabled_mode: bool,
    visibility: Visibility,
    telemetry: Telemetry,
    game: Game,
) -> Decision {
    if emergency {
        return Decision::EmergencyHide;
    }
    if !enabled {
        return Decision::FeatureDisabled;
    }
    if !game.detected {
        return Decision::GameUnavailable;
    }
    let Some(focus) = telemetry.gui_focus else {
        return Decision::StateUnknown;
    };
    if game.started_ms <= 0 || telemetry.session_ms < game.started_ms.saturating_sub(1000) {
        return Decision::WaitingForSession;
    }
    if !telemetry.player_supported
        || (telemetry.surface && !visibility.surface)
        || (telemetry.srv && !visibility.srv)
    {
        return Decision::UnsupportedContext;
    }
    match focus {
        1 | 2 | 4 if visibility.panels => return Decision::CockpitPanels,
        3 if visibility.communications => return Decision::Communications,
        5 if visibility.services => return Decision::StationServices,
        6 if visibility.galaxy => return Decision::GalaxyMap,
        7 if visibility.system => return Decision::SystemMap,
        8 | 11 if visibility.other => return Decision::OrreryOrCodex,
        9 | 10 if visibility.scanners => return Decision::Scanners,
        _ => {}
    }
    if telemetry.hyperspace && visibility.hyperspace {
        return Decision::Hyperspace;
    }
    if game.minimized {
        return Decision::GameMinimized;
    }
    if !game.focused && visibility.inactive {
        return Decision::GameInactive;
    }
    if disabled_mode {
        return Decision::DisplayModeDisabled;
    }
    Decision::Eligible
}

#[cfg(feature = "desktop")]
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Presentation {
    pub enabled: bool,
    #[serde(default)]
    pub configuration: bool,
    #[serde(default)]
    pub configuration_monitor: Option<i32>,
    pub mode: String,
    pub visibility: Visibility,
    pub monitor: i32,
    pub hotkey: String,
    pub fixture_eligible: bool,
    pub fixture_reason: String,
    #[serde(default)]
    pub production_session_ms: i64,
    #[serde(default)]
    pub production_revision: u64,
    #[serde(default)]
    pub adaptive_revision: u64,
    #[serde(default)]
    pub vr: Option<crate::tactical_hud_vr::Spatial>,
    pub cards: Vec<Card>,
    pub fixture_cards: Vec<Card>,
}

#[cfg(feature = "desktop")]
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Card {
    id: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    font: f64,
    border: f64,
    glow: f64,
    accent: String,
    text: String,
    background: String,
    title: String,
    lines: Vec<String>,
    expires_at: u64,
    packed: String,
}

#[cfg(feature = "desktop")]
fn plain(value: &str) -> bool {
    !value.is_empty() && value.len() <= 116 && !value.chars().any(char::is_control)
}
#[cfg(feature = "desktop")]
fn color(v: &str) -> Option<u32> {
    let hex = v.strip_prefix('#')?;
    if hex.len() != 8 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    u32::from_str_radix(hex, 16).ok()
}

#[cfg(feature = "desktop")]
impl Presentation {
    pub fn target(&self) -> crate::tactical_hud_vr::Target {
        self.vr
            .as_ref()
            .map_or_else(Default::default, |vr| vr.target)
    }
    pub fn validate(&self) -> Result<(), String> {
        if ![
            "mining",
            "exobiology",
            "combat",
            "notifications",
            "minimal",
            "disabled",
        ]
        .contains(&self.mode.as_str())
            || !(-1..=31).contains(&self.monitor)
            || self
                .configuration_monitor
                .is_some_and(|monitor| !(-1..=31).contains(&monitor))
            || !plain(&self.fixture_reason)
            || self.vr.as_ref().is_some_and(|vr| !vr.validates())
        {
            return Err("Invalid Tactical HUD mode, monitor or visibility state".into());
        }
        if !self.hotkey.is_empty()
            && !self
                .hotkey
                .strip_prefix("Ctrl+Shift+F")
                .and_then(|f| f.parse::<u8>().ok())
                .is_some_and(|f| (1..=12).contains(&f))
        {
            return Err("Invalid Tactical HUD shortcut".into());
        }
        for (test, cards) in [(false, &self.cards), (true, &self.fixture_cards)] {
            // WHY: "demo" is the reserved semantic provider marker. Its title and artwork
            // are localized display content, and the two scene vectors remain isolated.
            let markers = cards
                .iter()
                .filter(|c| c.id.eq_ignore_ascii_case("demo"))
                .count();
            let valid_marker = cards.iter().any(|c| c.id == "demo" && c.expires_at == 0);
            if cards.len() > 18
                || (!test && markers != 0)
                || (test && !cards.is_empty() && (markers != 1 || !valid_marker))
                || (test && (self.enabled || self.configuration) && cards.is_empty())
                || (!test && !cards.is_empty() && self.production_session_ms <= 0)
            {
                return Err("Invalid Tactical HUD provider or scene size".into());
            }
            for c in cards {
                let in_bounds = (0.0..=1.0).contains(&c.x)
                    && (0.0..=1.0).contains(&c.y)
                    && (0.01..=1.000001 - c.x).contains(&c.width)
                    && (0.01..=1.000001 - c.y).contains(&c.height);
                let edge = c.x + c.width <= 0.227001 || c.x >= 0.772999;
                let strip = c.y + c.height <= 0.110001 || c.y >= 0.864999;
                let toast = c.height <= 0.069 && (c.x + c.width <= 0.27 || c.x >= 0.73);
                if !in_bounds
                    || !(edge || strip || toast)
                    || c.height > 0.46
                    || !plain(&c.id)
                    || !(0.003..=0.045).contains(&c.font)
                    || !(0.0001..=0.01).contains(&c.border)
                    || !(0.0..=1.0).contains(&c.glow)
                    || !plain(&c.title)
                    || c.lines.len() > 12
                    || c.lines.iter().any(|line| !plain(line))
                    || c.packed.is_empty()
                    || c.packed.len() % 4 != 0
                    || c.packed.len() > 2 * 1024 * 1024
                    || !c
                        .packed
                        .bytes()
                        .all(|v| v.is_ascii_alphanumeric() || matches!(v, b'+' | b'/' | b'='))
                    || [&c.accent, &c.text, &c.background]
                        .iter()
                        .any(|v| color(v).is_none())
                {
                    return Err("Invalid or obstructive Tactical HUD card".into());
                }
            }
            self.encode(1, test, true, 0)?;
        }
        Ok(())
    }
    pub fn encode(
        &self,
        id: u64,
        test: bool,
        visible: bool,
        game_started_ms: i64,
    ) -> Result<String, String> {
        self.encode_filtered(id, test, visible, game_started_ms, true)
    }
    pub fn encode_filtered(
        &self,
        id: u64,
        test: bool,
        visible: bool,
        game_started_ms: i64,
        transients: bool,
    ) -> Result<String, String> {
        self.encode_target(id, test, visible, game_started_ms, transients, false)
    }
    pub fn encode_target(
        &self,
        id: u64,
        test: bool,
        visible: bool,
        game_started_ms: i64,
        transients: bool,
        vr_visible: bool,
    ) -> Result<String, String> {
        let cards = if test {
            &self.fixture_cards
        } else {
            &self.cards
        };
        let cards: Vec<_> = cards
            .iter()
            .filter(|card| test || transients || card.expires_at == 0)
            .collect();
        let spatial = self.vr.as_ref().filter(|vr| {
            !self.configuration && vr.target != crate::tactical_hud_vr::Target::Desktop
        });
        let mut parts = vec![
            "HUD".into(),
            PROTOCOL.into(),
            id.to_string(),
            if spatial.is_some() {
                "VrFrame".into()
            } else {
                "Frame".into()
            },
        ];
        if let Some(vr) = spatial {
            vr.fields(vr_visible, &mut parts);
        }
        parts.extend([
            u8::from(test).to_string(),
            u8::from(visible).to_string(),
            u8::from(!self.visibility.inactive).to_string(),
            game_started_ms.max(0).to_string(),
            self.configuration_monitor
                .filter(|_| self.configuration)
                .unwrap_or(self.monitor)
                .to_string(),
            self.hotkey.clone(),
            cards.len().to_string(),
        ]);
        let mut line = parts.join("\t");
        for card in cards {
            parts.clear();
            if spatial.is_some() {
                let slot = if card.expires_at > 0 {
                    2
                } else {
                    match card.id.as_str() {
                        "left" => 0,
                        "right" => 1,
                        "bottom" => 3,
                        _ => -1,
                    }
                };
                parts.push(slot.to_string());
            }
            parts.extend(
                [
                    card.x,
                    card.y,
                    card.width,
                    card.height,
                    card.font,
                    card.border,
                    card.glow,
                ]
                .map(|v| format!("{v:.7}")),
            );
            for value in [&card.accent, &card.text, &card.background] {
                parts.push(
                    color(value)
                        .ok_or("Invalid Tactical HUD colour")?
                        .to_string(),
                );
            }
            parts.extend([
                card.expires_at.to_string(),
                // Transient cards are rendered from artwork. The helper uses this field and
                // expiry to retain the animation when the same notice is repainted.
                if card.expires_at > 0 {
                    card.id.clone()
                } else {
                    card.title.clone()
                },
                card.lines.len().to_string(),
            ]);
            parts.extend(card.lines.iter().cloned());
            write!(&mut line, "\t{}\t{}", parts.join("\t"), card.packed)
                .expect("writing to a String");
        }
        if line.len() > MAX_MESSAGE_BYTES {
            return Err("Tactical HUD message too large".into());
        }
        line.push('\n');
        Ok(line)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn visibility() -> Visibility {
        serde_json::from_value(json!({"galaxy":true,"system":true,"services":true,"panels":true,
            "communications":true,"scanners":true,"other":true,"inactive":true,"hyperspace":true,"surface":false})).unwrap()
    }
    fn game() -> Game {
        Game {
            detected: true,
            focused: true,
            started_ms: 5000,
            ..Game::default()
        }
    }
    fn telemetry(focus: u8) -> Telemetry {
        Telemetry {
            gui_focus: Some(focus),
            session_ms: 10000,
            player_supported: true,
            ..Telemetry::default()
        }
    }

    #[cfg(feature = "desktop")]
    #[test]
    fn mirror_preserves_suppression_except_hyperspace() {
        let mut pilot = telemetry(0);
        pilot.hyperspace = true;
        assert_eq!(
            decision(true, false, false, visibility(), pilot, game()),
            Decision::Hyperspace
        );
        assert_eq!(mirror_gate(visibility(), pilot, game()), 2);
        for focus in [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] {
            pilot.gui_focus = Some(focus);
            assert_eq!(mirror_gate(visibility(), pilot, game()), 1);
            pilot.gui_focus = Some(0);
            assert_eq!(mirror_gate(visibility(), pilot, game()), 2);
        }
        pilot.gui_focus = Some(6);
        assert_eq!(mirror_gate(visibility(), pilot, game()), 1);
        pilot.srv = true;
        assert_eq!(mirror_gate(visibility(), pilot, game()), 0);
    }

    #[cfg(feature = "desktop")]
    fn marker(title: &str) -> Card {
        Card {
            id: "demo".into(),
            x: 0.8,
            y: 0.06,
            width: 0.1,
            height: 0.03,
            font: 0.014,
            border: 0.001,
            glow: 0.25,
            accent: "#ffad58ff".into(),
            text: "#fff1dcff".into(),
            background: "#00000000".into(),
            title: title.into(),
            lines: vec![],
            expires_at: 0,
            packed: "AQABAAAAAP//".into(),
        }
    }

    #[cfg(feature = "desktop")]
    fn presentation(title: &str) -> Presentation {
        Presentation {
            enabled: true,
            configuration: false,
            configuration_monitor: None,
            mode: "notifications".into(),
            visibility: visibility(),
            monitor: -1,
            hotkey: String::new(),
            fixture_eligible: true,
            fixture_reason: "Eligible to render".into(),
            production_session_ms: 10000,
            production_revision: 1,
            adaptive_revision: 1,
            vr: None,
            cards: vec![],
            fixture_cards: vec![marker(title)],
        }
    }

    #[cfg(feature = "desktop")]
    #[test]
    fn localized_demo_marker_is_accepted_and_never_encoded_in_production() {
        for catalogue in [
            include_str!("../../src/localization/locales/en-GB/overlay.json"),
            include_str!("../../src/localization/locales/ru-RU/overlay.json"),
            include_str!("../../src/localization/locales/de-DE/overlay.json"),
            include_str!("../../src/localization/locales/fr-FR/overlay.json"),
            include_str!("../../src/localization/locales/es-ES/overlay.json"),
            include_str!("../../src/localization/locales/pt-BR/overlay.json"),
        ] {
            let catalogue: Value = serde_json::from_str(catalogue).unwrap();
            let title = catalogue["liveHud"]["demoData"].as_str().unwrap();
            let frame = presentation(title);
            assert!(frame.validate().is_ok(), "{title}");
            assert!(frame.encode(1, true, true, 0).unwrap().contains(title));
            assert!(!frame
                .encode(2, false, true, 10_000)
                .unwrap()
                .contains(title));
        }
    }

    #[cfg(feature = "desktop")]
    #[test]
    fn rejects_missing_duplicate_expiring_and_live_demo_markers() {
        let frame = presentation("DEMODATEN");
        let mut invalid = frame.clone();
        invalid.fixture_cards.clear();
        assert!(invalid.validate().is_err());
        invalid = frame.clone();
        invalid.fixture_cards.push(marker("DEMOSTRACIÓN"));
        assert!(invalid.validate().is_err());
        invalid = frame.clone();
        invalid.fixture_cards[0].expires_at = 100;
        assert!(invalid.validate().is_err());
        invalid = frame.clone();
        invalid.fixture_cards[0].id = "Demo".into();
        assert!(invalid.validate().is_err());
        invalid = frame.clone();
        invalid.cards.push(marker("Localized text"));
        assert!(invalid.validate().is_err());
        invalid = frame.clone();
        invalid.fixture_cards[0].width = 0.9;
        assert!(invalid.validate().is_err());
        invalid = frame.clone();
        invalid.fixture_cards[0].packed = "invalid!".into();
        assert!(invalid.validate().is_err());
        invalid = frame;
        invalid.enabled = false;
        invalid.fixture_cards.clear();
        assert!(invalid.validate().is_ok());
        invalid.configuration = true;
        assert!(invalid.validate().is_err());
        invalid.fixture_cards.push(marker("Vorschau"));
        assert!(invalid.validate().is_ok());
    }
    #[test]
    fn defaults_hide_every_documented_interface_and_restore_on_return() {
        for value in 1..=11 {
            assert_ne!(
                decision(true, false, false, visibility(), telemetry(value), game()),
                "Eligible to render"
            );
        }
        assert_eq!(
            decision(true, false, false, visibility(), telemetry(0), game()),
            "Eligible to render"
        );
    }
    #[test]
    fn precedence_and_matching_session_fail_closed() {
        assert_eq!(
            decision(
                false,
                true,
                true,
                visibility(),
                Telemetry::default(),
                Game::default()
            ),
            "Emergency hide is active"
        );
        assert_eq!(
            decision(false, false, false, visibility(), telemetry(0), game()),
            "Feature disabled"
        );
        assert_eq!(
            decision(
                true,
                false,
                false,
                visibility(),
                telemetry(0),
                Game::default()
            ),
            "Game window unavailable"
        );
        assert_eq!(
            decision(
                true,
                false,
                false,
                visibility(),
                Telemetry::default(),
                game()
            ),
            "Essential game state unknown"
        );
        let mut current = game();
        current.started_ms = 20000;
        assert_eq!(
            decision(true, false, false, visibility(), telemetry(0), current),
            "Waiting for matching game session"
        );
        current = Game {
            minimized: true,
            ..game()
        };
        assert_eq!(
            decision(true, false, false, visibility(), telemetry(6), current),
            "Galaxy map suppression"
        );
        assert_eq!(
            decision(true, false, false, visibility(), telemetry(0), current),
            "Game minimized"
        );
        assert_eq!(
            decision(true, false, true, visibility(), telemetry(0), game()),
            "Display mode disabled"
        );
        assert_eq!(
            decision(
                true,
                false,
                false,
                visibility(),
                telemetry(0),
                Game {
                    focused: false,
                    ..game()
                }
            ),
            "Game inactive"
        );
    }
    #[test]
    fn pinned_hud_only_overrides_focus_loss() {
        let mut pinned = visibility();
        pinned.inactive = false;
        let inactive = Game {
            focused: false,
            ..game()
        };
        assert_eq!(
            decision(true, false, false, pinned, telemetry(0), inactive),
            Decision::Eligible
        );
        assert_eq!(
            decision(true, false, false, pinned, telemetry(6), inactive),
            Decision::GalaxyMap
        );
        assert_eq!(
            decision(
                true,
                false,
                false,
                pinned,
                telemetry(0),
                Game {
                    minimized: true,
                    ..inactive
                }
            ),
            Decision::GameMinimized
        );
        assert_eq!(
            decision(true, true, false, pinned, telemetry(0), inactive),
            Decision::EmergencyHide
        );
    }
    #[test]
    fn reads_status_flags_and_rejects_stale_session_or_unknown_interface() {
        let status = json!({"event":"Status","timestamp":"2026-11-28T12:00:00Z","GuiFocus":0,"Flags":16777216,"Flags2":524288});
        let snapshot = Telemetry::from_status(&status, 10);
        assert!(snapshot.player_supported && snapshot.hyperspace);
        assert_eq!(snapshot.gui_focus, Some(0));
        assert_eq!(Telemetry::from_status(&status, i64::MAX).gui_focus, None);
        let mut unknown = status;
        unknown["GuiFocus"] = json!(42);
        assert_eq!(Telemetry::from_status(&unknown, 10).gui_focus, None);
        unknown["GuiFocus"] = json!(0);
        unknown["Flags2"] = json!((1 << 0) | (1 << 15));
        assert!(Telemetry::from_status(&unknown, 10).surface);
    }
}
