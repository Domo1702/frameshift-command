fn main() {
    #[cfg(feature = "desktop")]
    {
        use base64::{engine::general_purpose::STANDARD, Engine};
        use rsa::pkcs8::{DecodePublicKey, EncodePublicKey};
        tauri_build::build();
        // Only re-encoded public SubjectPublicKeyInfo can enter the client.
        println!("cargo:rerun-if-env-changed=FSC_SUPPORT_PUBLIC_SPKI");
        println!("cargo:rerun-if-changed=support-public.spki");
        let value = std::env::var_os("FSC_SUPPORT_PUBLIC_SPKI")
            .unwrap_or_else(|| include_str!("support-public.spki").trim().into());
        let public = {
            let value = value
                .to_str()
                .filter(|v| v.len() <= 1024)
                .expect("Invalid recipient SPKI");
            let der = STANDARD.decode(value).expect("Invalid recipient encoding");
            let key = rsa::RsaPublicKey::from_public_key_der(&der)
                .expect("Expected recipient public key");
            key.to_public_key_der()
                .expect("Invalid recipient key")
                .as_bytes()
                .to_vec()
        };
        let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
        std::fs::write(out.join("recipient.der"), public).expect("Cannot write public recipient");
    }
    #[cfg(any(feature = "desktop", feature = "offline-replay"))]
    {
        // Track the checked-out ref as well as detached builds. Source archives
        // without a verifiable revision cannot produce support exports.
        let git = |args: &[&str]| {
            let out = std::process::Command::new("git").args(args).output().ok()?;
            out.status
                .success()
                .then(|| String::from_utf8_lossy(&out.stdout).trim().to_owned())
        };
        for name in ["HEAD", "packed-refs"]
            .into_iter()
            .map(String::from)
            .chain(git(&["symbolic-ref", "-q", "HEAD"]))
        {
            if let Some(path) = git(&["rev-parse", "--git-path", &name]) {
                if std::path::Path::new(&path).exists() {
                    println!("cargo:rerun-if-changed={path}");
                }
            }
        }
        if let Some(hash) = git(&["rev-parse", "HEAD"])
            .filter(|s| s.len() == 40 && s.bytes().all(|b| b.is_ascii_hexdigit()))
        {
            println!("cargo:rustc-env=FSC_REVISION={hash}");
        }
    }
}
