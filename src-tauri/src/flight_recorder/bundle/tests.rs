use super::*;
use crate::flight_recorder::{
    storage::{Segment, Store},
    Component, Event, Observation, Payload,
};
use std::fs;

fn sample(root: &Path, range: BundleRange) -> Vec<u8> {
    let mut store = Store::open(root, true).unwrap().unwrap();
    let mut segment = Segment::open(&mut store, [7; 16], 1).unwrap();
    let at = 10_000_000;
    for (i, payload) in [
        Payload::Enabled,
        Payload::Gap { count: 3 },
        Payload::checkpoint(3).unwrap(),
    ]
    .into_iter()
    .enumerate()
    {
        let mut observation = Observation::new(Instant::now(), Component::Recorder, payload);
        observation.context.source_utc_ms = Some(1734567890123);
        observation.arrival_utc_ms = at - [3_700_000, 920_000, 0][i];
        segment
            .write(
                &mut store,
                &Event {
                    schema: 1,
                    session: [7; 16],
                    sequence: i as u64 + 1,
                    observation,
                },
            )
            .unwrap();
    }
    fs::write(root.join("unrelated"), b"SECRET_CANARY").unwrap();
    let (data, summary) = package::build(
        Inventory {
            files: store.files().unwrap(),
            session: Some([7; 16]),
            at,
        },
        range,
        Some(Symptom::MissingHud),
        package::Environment::new("1.0.1".into(), Some(&"a".repeat(40)), None),
    )
    .unwrap();
    assert_eq!(
        summary.events,
        match range {
            BundleRange::Quarter => 1,
            BundleRange::Hour => 2,
            BundleRange::Session => 3,
        }
    );
    assert_eq!(
        summary.gaps,
        if matches!(range, BundleRange::Quarter) {
            0
        } else {
            3
        }
    );
    package::validate(&data).unwrap();
    let size = u32::from_be_bytes(data[..4].try_into().unwrap()) as usize;
    let header: serde_json::Value = serde_json::from_slice(&data[4..4 + size]).unwrap();
    assert_eq!(header["through_ms"], 0);
    for line in data[4 + size..]
        .split(|b| *b == b'\n')
        .filter(|l| !l.is_empty())
    {
        let event: Event = serde_json::from_slice(line).unwrap();
        assert_ne!(event.session, [7; 16]);
        assert!(event.observation.arrival_utc_ms <= 0);
        assert!(event.observation.context.source_utc_ms.is_none());
    }
    data
}

#[test]
fn expanded_review_counts_are_typed_and_omit_empty_extensions() {
    use crate::flight_recorder::trace::{Fact, Operation, Outcome, Playback, Projection};
    let dir = tempfile::tempdir().unwrap();
    let mut store = Store::open(dir.path(), true).unwrap().unwrap();
    let mut segment = Segment::open(&mut store, [8; 16], 1).unwrap();
    for (i, fact) in [
        Fact::Playback {
            stage: Playback::Failed,
            test: false,
        },
        Fact::Projection {
            kind: Projection::Mining,
            present: true,
            notifications: Some(false),
        },
        Fact::Operation {
            kind: Operation::Edsm,
            outcome: Outcome::Succeeded,
            elapsed_us: 11,
        },
    ]
    .into_iter()
    .enumerate()
    {
        let observation = Observation::new(Instant::now(), Component::Hud, Payload::Trace { fact });
        segment
            .write(
                &mut store,
                &Event {
                    schema: 1,
                    session: [8; 16],
                    sequence: i as u64 + 1,
                    observation,
                },
            )
            .unwrap();
    }
    let (body, summary) = package::build(
        Inventory {
            files: store.files().unwrap(),
            session: Some([8; 16]),
            at: chrono::Utc::now().timestamp_millis(),
        },
        BundleRange::Session,
        None,
        package::Environment::new("2.0.0".into(), Some(&"b".repeat(40)), None),
    )
    .unwrap();
    package::validate(&body).unwrap();
    let counts = serde_json::to_value(summary).unwrap();
    for key in ["playback", "mining", "providers"] {
        assert_eq!(counts["extra"][key], 1);
    }
    assert!(serde_json::to_value(package::Summary::default())
        .unwrap()
        .get("extra")
        .is_none());
}

#[test]
fn ranges_and_strict_manifest() {
    for range in [
        BundleRange::Quarter,
        BundleRange::Hour,
        BundleRange::Session,
    ] {
        let dir = tempfile::tempdir().unwrap();
        let data = sample(dir.path(), range);
        let len = u32::from_be_bytes(data[..4].try_into().unwrap()) as usize;
        let header = std::str::from_utf8(&data[4..4 + len]).unwrap();
        for field in [
            r#""entry":"../file","#,
            r#""symlink":"file","#,
            r#""schema":1,"#,
            r#""zip":"PK","#,
            r#""other":[[[[1]]]],"#,
        ] {
            let h = format!("{{{field}{}", &header[1..]);
            let mut changed = (h.len() as u32).to_be_bytes().to_vec();
            changed.extend(h.as_bytes());
            changed.extend(&data[4 + len..]);
            assert!(package::validate(&changed).is_err());
        }
        let mut unknown = data.clone();
        unknown[4..4 + len].copy_from_slice(
            header
                .replacen("\"schema\":1", "\"schema\":2", 1)
                .as_bytes(),
        );
        assert!(package::validate(&unknown).is_err());
        assert!(package::validate(&data[..data.len() - 1]).is_err());
        assert!(package::validate(&[255; 8]).is_err());
    }
}

#[test]
fn one_shot_and_clear() {
    let cache = Cache::default();
    let put = |age| {
        *cache.pending.lock().unwrap() = Some(Pending {
            token: "a".into(),
            created: Instant::now() - Duration::from_secs(age),
            sealed: vec![],
        })
    };
    put(0);
    assert!(cache.take("b").is_err());
    assert!(cache.take("a").is_ok());
    assert!(cache.take("a").is_err());
    put(301);
    assert!(cache.take("a").is_err());
    put(0);
    cache.invalidate();
    assert!(cache.take("a").is_err());
}

#[test]
fn encrypted_roundtrip_and_atomic_save() {
    let dir = tempfile::tempdir().unwrap();
    let data = sample(&dir.path().join("SECRET_CANARY"), BundleRange::Session);
    let generate = || rsa::RsaPrivateKey::new(&mut rand::rngs::OsRng, 2048).unwrap();
    if let Some(configured) = envelope::Recipient::configured().unwrap() {
        let fixture = configured.seal(data.clone()).unwrap();
        assert!(fixture.starts_with(b"FSLK"));
        eprintln!("Verified configured public recipient on synthetic data");
    }
    let private = generate();
    let recipient = envelope::Recipient::new(private.to_public_key()).unwrap();
    let start = Instant::now();
    let sealed = recipient.seal(data.clone()).unwrap();
    eprintln!(
        "FSLK synthetic {} bytes -> {} bytes in {:?}",
        data.len(),
        sealed.len(),
        start.elapsed()
    );
    assert_ne!(sealed, recipient.seal(data.clone()).unwrap());
    assert!(recipient.seal(vec![0; envelope::MAX]).is_err());
    let large = vec![0; envelope::MAX - 1024];
    let begin = Instant::now();
    let large_sealed = recipient.seal(large).unwrap();
    eprintln!(
        "FSLK near cap {} sealed bytes in {:?}",
        large_sealed.len(),
        begin.elapsed()
    );
    assert!(large_sealed.len() <= envelope::MAX);
    drop(large_sealed);
    assert!(envelope::open(&mut sealed.clone(), &generate()).is_err());
    for index in [
        0,
        4,
        5,
        21,
        23,
        27,
        39,
        180,
        sealed.len() - 17,
        sealed.len() - 1,
    ] {
        let mut bad = sealed.clone();
        bad[index] ^= 1;
        assert!(envelope::open(&mut bad, &private).is_err());
    }
    for n in [0, 39, sealed.len() - 1] {
        assert!(envelope::open(&mut sealed[..n].to_vec(), &private).is_err());
    }
    assert!(envelope::open(&mut vec![0; envelope::MAX + 1], &private).is_err());
    let file = dir.path().join("test.fslk");
    assert!(persist(&file, &sealed, std::iter::once(dir.path().into())).is_err());
    assert!(persist(&file.with_extension("log"), &sealed, std::iter::empty()).is_err());
    persist(&file, &sealed, std::iter::empty()).unwrap();
    assert!(persist(&file, b"replacement", std::iter::empty()).is_err());
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
    let mut saved = fs::read(file).unwrap();
    assert_eq!(saved, sealed);
    assert!(!String::from_utf8_lossy(&saved).contains("MissingHud"));
    let plain = envelope::open(&mut saved, &private).unwrap();
    package::validate(plain).unwrap();
    assert_eq!(plain, data);
    // Authentication alone cannot establish that the producer is trustworthy.
    let mut forged = recipient.seal(b"PK\x03\x04../untrusted".to_vec()).unwrap();
    assert!(package::validate(envelope::open(&mut forged, &private).unwrap()).is_err());
    assert!(!String::from_utf8_lossy(plain).contains("SECRET_CANARY"));
}
