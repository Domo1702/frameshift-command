//! Fixed, uncompressed inner container. No filenames or extraction.
use super::{envelope, invalid, io, BundleRange, Symptom};
#[cfg(feature = "desktop")]
use super::{Inventory, PathBuf};
#[cfg(feature = "desktop")]
use crate::flight_recorder::storage;
use crate::flight_recorder::{
    trace::{Boundary, Fact, Operation, Projection},
    Component, Event, Payload,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
#[cfg(feature = "desktop")]
use std::io::Read;

const MANIFEST_LIMIT: usize = 4096;
const LIMIT: usize = envelope::MAX - 1024 - MANIFEST_LIMIT;
const COUNT: u32 = 65536;

#[derive(Default, Serialize, Deserialize, ts_rs::TS, PartialEq, Debug)]
#[serde(deny_unknown_fields)]
#[ts(export, rename = "BundleSummary")]
pub(crate) struct Summary {
    pub(super) events: u32,
    journal: u32,
    hud: u32,
    helper: u32,
    snapshot: u32,
    intel: u32,
    checkpoints: u32,
    pub(super) gaps: u32,
    recovered: u32,
    helper_identified: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    extra: Option<ActivityCounts>,
}

#[derive(Default, Serialize, Deserialize, ts_rs::TS, PartialEq, Debug)]
#[serde(deny_unknown_fields)]
#[ts(export)]
pub(crate) struct ActivityCounts {
    navigation: u32,
    providers: u32,
    mining: u32,
    exobiology: u32,
    combat: u32,
    playback: u32,
    vr: u32,
    recovery: u32,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Environment {
    release: String,
    revision: Option<String>,
    preview: bool,
    os: String,
    arch: String,
    protocol: String,
    helper_sha256: Option<[u8; 32]>,
}
#[cfg(feature = "desktop")]
impl Environment {
    pub fn new(release: String, revision: Option<&str>, helper: Option<PathBuf>) -> Self {
        Self {
            release,
            revision: revision.map(String::from),
            preview: cfg!(feature = "preview"),
            os: std::env::consts::OS.into(),
            arch: std::env::consts::ARCH.into(),
            protocol: crate::tactical_hud::PROTOCOL.to_string(),
            helper_sha256: helper.and_then(|path| {
                let file = std::fs::File::open(path).ok()?;
                if !file.metadata().ok()?.is_file() {
                    return None;
                }
                let mut hash = Sha256::new();
                let cap = 128 * 1024 * 1024;
                let size = io::copy(&mut file.take(cap + 1), &mut hash).ok()?;
                (size <= cap).then(|| hash.finalize().into())
            }),
        }
    }
}

#[derive(Serialize, Deserialize, PartialEq, Debug, Default)]
#[serde(deny_unknown_fields)]
struct Evidence {
    summary: Summary,
    last_checkpoint: Option<[u8; 32]>,
    hud_report: Option<HudReport>,
}
#[derive(Serialize, Deserialize, PartialEq, Debug)]
#[serde(deny_unknown_fields)]
struct HudReport {
    detected: bool,
    focused: bool,
    minimized: bool,
    visible: bool,
    empty: bool,
    hotkey: bool,
}

impl Evidence {
    fn add(&mut self, event: &Event) -> io::Result<()> {
        let s = &mut self.summary;
        if event.schema != 1 || event.sequence == 0 || s.events >= COUNT {
            return Err(invalid());
        }
        s.events += 1;
        match event.observation.payload {
            Payload::Checkpoint { scope, digest } => {
                if Sha256::digest(serde_json::to_vec(&scope)?)[..] != digest {
                    return Err(invalid());
                }
                s.checkpoints += 1;
                self.last_checkpoint = Some(digest);
            }
            Payload::Gap { count } => {
                s.gaps = s.gaps.saturating_add(count.try_into().unwrap_or(u32::MAX))
            }
            Payload::Recovered { interrupted, .. } => {
                s.recovered = s.recovered.saturating_add(interrupted)
            }
            Payload::Trace { fact } => {
                match fact {
                    Fact::Operation { kind, .. } => {
                        let counts = s.extra.get_or_insert_default();
                        match kind {
                            Operation::WebViewReload => counts.recovery += 1,
                            Operation::Canonn
                            | Operation::RouteSystems
                            | Operation::Edsm
                            | Operation::Markets
                            | Operation::Spansh => counts.providers += 1,
                            _ => counts.navigation += 1,
                        }
                    }
                    Fact::Projection { kind, .. } => {
                        let counts = s.extra.get_or_insert_default();
                        match kind {
                            Projection::Mining => counts.mining += 1,
                            Projection::Combat => counts.combat += 1,
                            Projection::Exobiology => counts.exobiology += 1,
                        }
                    }
                    Fact::Vr { .. } => s.extra.get_or_insert_default().vr += 1,
                    Fact::Playback { .. } => s.extra.get_or_insert_default().playback += 1,
                    Fact::Boundary(Boundary::Intel { .. }) | Fact::LocalFallback => s.intel += 1,
                    Fact::Boundary(Boundary::Snapshot { .. }) => s.snapshot += 1,
                    Fact::Boundary(Boundary::Loss { count }) => {
                        s.gaps = s.gaps.saturating_add(count)
                    }
                    _ => match event.observation.component {
                        Component::Hud => s.hud += 1,
                        Component::Helper => s.helper += 1,
                        Component::Journal | Component::State => s.journal += 1,
                        Component::Snapshot => s.snapshot += 1,
                        _ => (),
                    },
                }
                if let Fact::Status {
                    detected,
                    focused,
                    minimized,
                    visible,
                    empty,
                    hotkey,
                } = fact
                {
                    self.hud_report = Some(HudReport {
                        detected,
                        focused,
                        minimized,
                        visible,
                        empty,
                        hotkey,
                    });
                }
            }
            _ => (),
        }
        Ok(())
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    schema: u8,
    environment: Environment,
    range: BundleRange,
    session: Option<[u8; 16]>,
    through_ms: i64,
    description: Option<Symptom>,
    evidence: Evidence,
    events_sha256: [u8; 32],
    // Retention, an unfinished writer or bridge loss can leave invisible gaps.
    completeness_verified: bool,
}
fn selected(event: &Event, range: BundleRange, session: Option<[u8; 16]>, at: i64) -> bool {
    let t = event.observation.arrival_utc_ms;
    t <= at
        && match range {
            BundleRange::Quarter => t >= at.saturating_sub(900_000),
            BundleRange::Hour => t >= at.saturating_sub(3_600_000),
            BundleRange::Session => session == Some(event.session),
        }
}

#[cfg(feature = "desktop")]
pub(super) fn build(
    inventory: Inventory,
    range: BundleRange,
    description: Option<Symptom>,
    environment: Environment,
) -> io::Result<(Vec<u8>, Summary)> {
    let mut evidence = Evidence::default();
    evidence.summary.helper_identified = environment.helper_sha256.is_some();
    let mut events = Vec::new();
    let session = if matches!(range, BundleRange::Session) {
        Some(inventory.session.ok_or_else(invalid)?)
    } else {
        None
    };
    // Each export has its own session names and time origin. Select using local
    // values first so overlapping windows preserve their original membership.
    let mut sessions = std::collections::BTreeMap::new();
    let mut remaining = 100 * 1024 * 1024u64;
    for (_, path, len) in inventory.files {
        remaining = remaining.checked_sub(len).ok_or_else(invalid)?;
        let read = storage::visit(&path, len, |mut event| {
            if selected(&event, range, session, inventory.at) {
                let alias = sessions.entry(event.session);
                event.session = match alias {
                    std::collections::btree_map::Entry::Occupied(id) => *id.get(),
                    std::collections::btree_map::Entry::Vacant(slot) => {
                        let mut id = [0; 16];
                        getrandom::fill(&mut id).map_err(|_| invalid())?;
                        *slot.insert(id)
                    }
                };
                let observation = &mut event.observation;
                observation.arrival_utc_ms =
                    observation.arrival_utc_ms.saturating_sub(inventory.at);
                observation.context.source_utc_ms = None;
                evidence.add(&event)?;
                let body = serde_json::to_vec(&event)?;
                if body.len() > 4096 || events.len() + body.len() + 1 > LIMIT {
                    return Err(invalid());
                }
                events.extend(body);
                events.push(b'\n');
            }
            Ok(())
        })?;
        if read != len {
            return Err(invalid());
        }
    }
    if events.is_empty() {
        return Err(invalid());
    }
    encode(
        environment,
        range,
        session.and_then(|id| sessions.get(&id).copied()),
        0,
        description,
        evidence,
        events,
    )
}

#[cfg(any(feature = "desktop", test))]
fn encode(
    environment: Environment,
    range: BundleRange,
    session: Option<[u8; 16]>,
    through_ms: i64,
    description: Option<Symptom>,
    evidence: Evidence,
    events: Vec<u8>,
) -> io::Result<(Vec<u8>, Summary)> {
    let manifest = Manifest {
        schema: 1,
        environment,
        range,
        session,
        through_ms,
        description,
        evidence,
        events_sha256: Sha256::digest(&events).into(),
        completeness_verified: false,
    };
    let header = serde_json::to_vec(&manifest)?;
    if header.len() > MANIFEST_LIMIT {
        return Err(invalid());
    }
    // Leave room for the authentication tag without reallocating the full body.
    let mut body = Vec::with_capacity(4 + header.len() + events.len() + 16);
    body.extend((header.len() as u32).to_be_bytes());
    body.extend(header);
    body.extend(events);
    Ok((body, manifest.evidence.summary))
}

#[cfg(all(test, not(feature = "desktop")))]
pub(super) fn sample(events: Vec<Event>) -> Vec<u8> {
    let mut evidence = Evidence::default();
    let mut lines = Vec::new();
    for event in events {
        evidence.add(&event).unwrap();
        serde_json::to_writer(&mut lines, &event).unwrap();
        lines.push(b'\n');
    }
    let environment = Environment {
        release: "1.0.1".into(),
        revision: Some(env!("FSC_REVISION").into()),
        os: "windows".into(),
        arch: "x86_64".into(),
        protocol: "2".into(),
        preview: false,
        helper_sha256: None,
    };
    encode(
        environment,
        BundleRange::Hour,
        None,
        1000,
        None,
        evidence,
        lines,
    )
    .unwrap()
    .0
}

#[cfg(all(feature = "desktop", test))]
pub(super) fn validate(data: &[u8]) -> io::Result<()> {
    visit(data, |_, _| Ok(()))
}
#[cfg(any(test, not(feature = "desktop")))]
pub(super) fn visit(
    data: &[u8],
    mut consume: impl FnMut(&str, Event) -> io::Result<()>,
) -> io::Result<()> {
    if !(5..=envelope::MAX).contains(&data.len()) {
        return Err(invalid());
    }
    let len = u32::from_be_bytes(data[..4].try_into().map_err(|_| invalid())?) as usize;
    if len > MANIFEST_LIMIT || 4 + len >= data.len() || data.last() != Some(&b'\n') {
        return Err(invalid());
    }
    let header = &data[4..4 + len];
    let manifest: Manifest = serde_json::from_slice(header)?;
    let events = &data[4 + len..];
    let env = &manifest.environment;
    if !env
        .revision
        .as_ref()
        .is_some_and(|r| r.len() == 40 && r.bytes().all(|b| b.is_ascii_hexdigit()))
        || env.release.is_empty()
        || env.release.len() > 64
        || !env
            .release
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'+'))
        || !matches!(env.os.as_str(), "windows" | "linux" | "macos")
        || !matches!(env.arch.as_str(), "x86_64" | "aarch64" | "x86" | "arm")
        || env.protocol != crate::tactical_hud::PROTOCOL
        || serde_json::to_vec(&manifest)? != header
        || manifest.schema != 1
        || manifest.completeness_verified
        || matches!(manifest.range, BundleRange::Session) != manifest.session.is_some()
        || events.len() > LIMIT
        || Sha256::digest(events)[..] != manifest.events_sha256
    {
        return Err(invalid());
    }
    let mut evidence = Evidence::default();
    evidence.summary.helper_identified = manifest.environment.helper_sha256.is_some();
    for line in events[..events.len() - 1].split(|b| *b == b'\n') {
        if line.len() > 4096 {
            return Err(invalid());
        }
        let event: Event = serde_json::from_slice(line)?;
        if serde_json::to_vec(&event)? != line
            || !selected(
                &event,
                manifest.range,
                manifest.session,
                manifest.through_ms,
            )
        {
            return Err(invalid());
        }
        evidence.add(&event)?;
        consume(env.revision.as_deref().ok_or_else(invalid)?, event)?;
    }
    if evidence != manifest.evidence {
        return Err(invalid());
    }
    Ok(())
}
