use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Target {
    #[default]
    Desktop,
    Headset,
    Automatic,
    Both,
    Disabled,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Panel {
    enabled: bool,
    yaw: f32,
    pitch: f32,
    distance: f32,
    angle: f32,
    roll: f32,
    opacity: f32,
}
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Spatial {
    pub target: Target,
    #[serde(default)]
    pub mirror: bool,
    #[serde(default)]
    pub mirror_key: u8,
    #[serde(default)]
    pub mirror_alongside: bool,
    #[serde(default = "default_mirror_panel")]
    mirror_layout: [f32; 8],
    #[serde(default = "seated_default")]
    seated: bool,
    calibration: u32,
    exclusion_yaw: f32,
    exclusion_pitch: f32,
    panels: [Panel; 4],
}
fn seated_default() -> bool {
    true
}
fn default_mirror_panel() -> [f32; 8] {
    [0.86, -0.1, 1.23, 35., -4., 0., 1., 1.]
}
impl Spatial {
    pub fn mirror_fields(&self) -> String {
        self.mirror_layout
            .iter()
            .map(f32::to_string)
            .collect::<Vec<_>>()
            .join("\t")
    }
    pub fn validates(&self) -> bool {
        self.mirror_key <= 12
            && self.mirror_layout[..3]
                .iter()
                .all(|v| (-5.0..=5.0).contains(v))
            && self.mirror_layout[3..6]
                .iter()
                .all(|v| (-180.0..=180.0).contains(v))
            && (0.1..=5.0).contains(&self.mirror_layout[6])
            && (0.05..=1.0).contains(&self.mirror_layout[7])
            && (12.0..=24.0).contains(&self.exclusion_yaw)
            && (9.0..=20.0).contains(&self.exclusion_pitch)
            && self.panels.iter().all(|p| {
                (-65.0..=65.0).contains(&p.yaw)
                    && (-48.0..=48.0).contains(&p.pitch)
                    && (1.2..=3.5).contains(&p.distance)
                    && (6.0..=22.0).contains(&p.angle)
                    && (-15.0..=15.0).contains(&p.roll)
                    && (0.3..=1.0).contains(&p.opacity)
            })
    }

    pub fn fields(&self, permitted: bool, parts: &mut Vec<String>) {
        let target: u8 = match self.target {
            Target::Desktop => 0,
            Target::Headset => 1,
            Target::Automatic => 2,
            Target::Both => 3,
            Target::Disabled => 4,
        };
        parts.extend([
            target.to_string(),
            u8::from(permitted).to_string(),
            u8::from(self.seated).to_string(),
            self.calibration.to_string(),
            self.exclusion_yaw.to_string(),
            self.exclusion_pitch.to_string(),
        ]);
        for panel in &self.panels {
            parts.push(u8::from(panel.enabled).to_string());
            parts.extend(
                [
                    panel.yaw,
                    panel.pitch,
                    panel.distance,
                    panel.angle,
                    panel.roll,
                    panel.opacity,
                ]
                .map(|v| v.to_string()),
            );
        }
    }
}

#[derive(Clone, Serialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
#[ts(rename = "HudVrStatus")]
pub struct Status {
    pub reason: String,
    pub mirror_reason: String,
    pub headset: bool,
    pub tracking: bool,
    pub dashboard: bool,
    pub game_scene: bool,
    pub visible: bool,
    pub calibrated: bool,
    pub upload_ms: f64,
    pub uploads: u32,
}
impl Default for Status {
    fn default() -> Self {
        Self {
            reason: "disabled".into(),
            mirror_reason: "disabled".into(),
            headset: false,
            tracking: false,
            dashboard: false,
            game_scene: false,
            visible: false,
            calibrated: false,
            upload_ms: 0.0,
            uploads: 0,
        }
    }
}
impl Status {
    pub(super) fn observation(&self) -> crate::flight_recorder::trace::Fact {
        use crate::flight_recorder::trace::{Fact, VrState as V};
        let state = match self.reason.as_str() {
            "disabled" => V::Disabled,
            "headset-unavailable" => V::HeadsetUnavailable,
            "tracking-unavailable" => V::TrackingUnavailable,
            "dashboard" => V::Dashboard,
            "unverified-scene" => V::UnverifiedScene,
            "parent-suppressed" => V::Suppressed,
            "calibration-required" => V::Calibration,
            "submission-failed" => V::SubmissionFailed,
            "layout-obstructed" => V::Obstructed,
            "visible" => V::Visible,
            "empty-scene" => V::Empty,
            _ => V::RuntimeUnavailable,
        };
        Fact::Vr {
            state,
            headset: self.headset,
            tracking: self.tracking,
            game_scene: self.game_scene,
            visible: self.visible,
            calibrated: self.calibrated,
        }
    }
    pub fn parse(fields: &[&str]) -> Option<Self> {
        let (fields, extra) = fields.split_at_checked(9)?;
        let mirror = match extra {
            [] => "disabled",
            [reason] => *reason,
            _ => return None,
        };
        let [reason, headset, tracking, dashboard, scene, visible, calibrated, time, uploads] =
            fields
        else {
            return None;
        };
        let flag = |value: &str| match value {
            "0" => Some(false),
            "1" => Some(true),
            _ => None,
        };
        let reasons = [
            "disabled",
            "runtime-unavailable",
            "loader-unavailable",
            "incompatible-runtime",
            "runtime-not-installed",
            "runtime-inactive",
            "initialization-failed",
            "headset-unavailable",
            "tracking-unavailable",
            "dashboard",
            "unverified-scene",
            "parent-suppressed",
            "calibration-required",
            "submission-failed",
            "layout-obstructed",
            "visible",
            "empty-scene",
            "mirror-ineligible",
            "mirror-hidden",
            "mirror-key-busy",
            "mirror-stalled",
            "mirror-resizing",
            "mirror-starting",
            "mirror-source",
            "mirror-failed",
        ];
        if !reasons.contains(reason) || !reasons.contains(&mirror) {
            return None;
        }
        let upload_ms: f64 = time.parse().ok()?;
        if !upload_ms.is_finite() || upload_ms < 0.0 {
            return None;
        }
        Some(Self {
            reason: reason.to_string(),
            mirror_reason: mirror.to_string(),
            headset: flag(headset)?,
            tracking: flag(tracking)?,
            dashboard: flag(dashboard)?,
            game_scene: flag(scene)?,
            visible: flag(visible)?,
            calibrated: flag(calibrated)?,
            upload_ms,
            uploads: uploads.parse().ok()?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_the_native_readout() {
        let fields = ["visible", "1", "1", "0", "1", "1", "0", "1.25", "2"];
        let good = Status::parse(&fields).unwrap();
        assert!(good.visible && good.game_scene && !good.dashboard);
        assert_eq!(good.upload_ms, 1.25);
        let mut bad = fields;
        bad[7] = "NaN";
        assert!(Status::parse(&bad).is_none());
        bad[7] = "0.1";
        bad[0] = "untrusted";
        assert!(Status::parse(&bad).is_none());
    }
}
