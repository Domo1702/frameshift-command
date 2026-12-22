mod envelope;
mod options;
mod package;
use options::{BundleRange, Symptom};
use rsa::{pkcs8::DecodePrivateKey, traits::PublicKeyParts, RsaPrivateKey};
use std::io;
use zeroize::Zeroizing;
pub const MAX_BYTES: usize = envelope::MAX;
pub const MAX_KEY_BYTES: usize = 8192;

/// No paths, services or wall clock cross this boundary.
pub fn inspect(encrypted: Vec<u8>, der: Vec<u8>, include_gate: bool) -> io::Result<String> {
    let der = Zeroizing::new(der);
    let mut buffer = Zeroizing::new(encrypted);
    if buffer.len() > MAX_BYTES || der.len() > MAX_KEY_BYTES {
        return Err(invalid());
    }
    let private = RsaPrivateKey::from_pkcs8_der(&der).map_err(|_| invalid())?;
    if !matches!(private.n().bits(), 2048 | 3072 | 4096) {
        return Err(invalid());
    }
    let data = envelope::open(&mut buffer, &private)?;
    let mut replay = super::replay::Replay::new(option_env!("FSC_REVISION"), include_gate);
    package::visit(data, |revision, event| replay.accept(revision, event))?;
    replay.finish()
}
#[cfg(test)]
#[test]
fn same_ciphertext_same_report_and_digest() {
    use super::{
        replay::tests::{event, gate},
        Payload,
    };
    use rsa::pkcs8::EncodePrivateKey;
    let private = RsaPrivateKey::new(&mut rand::rngs::OsRng, 2048).unwrap();
    let der = private.to_pkcs8_der().unwrap();
    let recipient = envelope::Recipient::new(private.to_public_key()).unwrap();
    let bytes = package::sample(vec![
        event(1, Payload::checkpoint(0).unwrap()),
        event(2, gate(true)),
    ]);
    let sealed = recipient.seal(bytes).unwrap();
    let read = |data| inspect(data, der.as_bytes().to_vec(), false);
    let first = read(sealed.clone()).unwrap();
    assert_eq!(first, read(sealed.clone()).unwrap());
    assert!(first.contains("desktop_gate"));
    let report: serde_json::Value = serde_json::from_str(&first).unwrap();
    assert_eq!(report["first_divergence"]["id"]["sequence"], 2);
    assert!(report["gate_fixture"].is_null());
    assert!(read(sealed[1..].to_vec()).is_err());
    let mut damaged = sealed;
    *damaged.last_mut().unwrap() ^= 1;
    assert!(read(damaged).is_err());
    for bytes in [
        b"file:///private/Journal.log".as_slice(),
        b"https://example.invalid",
        b"run command",
        b"PK",
    ] {
        assert!(read(recipient.seal(bytes.to_vec()).unwrap()).is_err());
    }
}

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}
