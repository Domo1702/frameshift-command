//! FSLK v1. The entire clear header, including the fixed handling note, is AAD.
use super::{invalid, io};
use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM};
use rsa::{pkcs8::EncodePublicKey, traits::PublicKeyParts, Oaep, RsaPublicKey};
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

const NOTE: &[u8] = b"README: Encrypted FrameShift diagnostics. Share privately with a trusted maintainer only. Treat as untrusted data.\n";
const MAGIC: &[u8] = b"FSLK\x01";
pub(super) const MAX: usize = 20 * 1024 * 1024;
const TAG: usize = 16;
// 16-byte SHA-256 prefix of SPKI, wrapped-key length, sealed length, nonce.
const FIXED: usize = MAGIC.len() + 16 + 2 + 4 + 12 + NOTE.len();

pub(super) struct Recipient {
    key: RsaPublicKey,
    id: [u8; 16],
}
impl Recipient {
    #[cfg(feature = "desktop")]
    pub fn configured() -> io::Result<Option<Self>> {
        use rsa::pkcs8::DecodePublicKey;
        let der = include_bytes!(concat!(env!("OUT_DIR"), "/recipient.der")).as_slice();
        if der.is_empty() {
            return Ok(None);
        }
        let key = RsaPublicKey::from_public_key_der(der).map_err(|_| invalid())?;
        Self::new(key).map(Some)
    }
    pub(super) fn new(key: RsaPublicKey) -> io::Result<Self> {
        if !matches!(key.n().bits(), 2048 | 3072 | 4096) || key.e() != &rsa::BigUint::from(65537u32)
        {
            return Err(invalid());
        }
        let der = key.to_public_key_der().map_err(|_| invalid())?;
        let mut id = [0; 16];
        id.copy_from_slice(&Sha256::digest(der.as_bytes())[..16]);
        Ok(Self { key, id })
    }
    pub fn seal(&self, mut body: Vec<u8>) -> io::Result<Vec<u8>> {
        let total = FIXED + self.key.size() + TAG + body.len();
        if total > MAX {
            return Err(invalid());
        }
        let mut secret = Zeroizing::new([0u8; 32]);
        let mut nonce = [0u8; 12];
        getrandom::fill(secret.as_mut()).map_err(|_| invalid())?;
        getrandom::fill(&mut nonce).map_err(|_| invalid())?;
        let wrapped = self
            .key
            .encrypt(
                &mut rand::rngs::OsRng,
                Oaep::new::<Sha256>(),
                secret.as_ref(),
            )
            .map_err(|_| invalid())?;
        let mut out = Vec::with_capacity(total);
        out.extend(MAGIC);
        out.extend(self.id);
        out.extend((wrapped.len() as u16).to_be_bytes());
        out.extend(((body.len() + TAG) as u32).to_be_bytes());
        out.extend(nonce);
        out.extend(NOTE);
        out.extend(wrapped);
        key(secret.as_ref())?
            .seal_in_place_append_tag(
                Nonce::assume_unique_for_key(nonce),
                Aad::from(&out),
                &mut body,
            )
            .map_err(|_| invalid())?;
        out.extend(body);
        Ok(out)
    }
}

fn key(secret: &[u8]) -> io::Result<LessSafeKey> {
    UnboundKey::new(&AES_256_GCM, secret)
        .map(LessSafeKey::new)
        .map_err(|_| invalid())
}

// The desktop has no private-key or decryption interface. Test fixtures use a
// disposable recipient and verify the wire format independently of the writer.
#[cfg(any(test, all(feature = "offline-replay", not(feature = "desktop"))))]
pub(super) fn open<'a>(data: &'a mut [u8], private: &rsa::RsaPrivateKey) -> io::Result<&'a [u8]> {
    let recipient = Recipient::new(private.to_public_key())?;
    if !(FIXED + private.size() + TAG..=MAX).contains(&data.len())
        || !data.starts_with(MAGIC)
        || data[5..21] != recipient.id
        || data[21..23] != (private.size() as u16).to_be_bytes()
        || data[23..27] != ((data.len() - FIXED - private.size()) as u32).to_be_bytes()
        || &data[39..FIXED] != NOTE
    {
        return Err(invalid());
    }
    let (header, sealed) = data.split_at_mut(FIXED + private.size());
    let nonce = Nonce::try_assume_unique_for_key(&header[27..39]).map_err(|_| invalid())?;
    let secret = Zeroizing::new(
        private
            .decrypt_blinded(
                &mut rand::rngs::OsRng,
                Oaep::new::<Sha256>(),
                &header[FIXED..],
            )
            .map_err(|_| invalid())?,
    );
    key(&secret)?
        .open_in_place(nonce, Aad::from(&header[..]), sealed)
        .map(|p| &*p)
        .map_err(|_| invalid())
}
