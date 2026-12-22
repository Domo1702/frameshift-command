//! Maintainer-only offline tool. The input file is selected by the operator.
#[cfg(feature = "desktop")]
fn main() {
    eprintln!("Build flight-replay without desktop features");
    std::process::exit(2);
}

#[cfg(not(feature = "desktop"))]
fn main() {
    std::panic::set_hook(Box::new(|_| eprintln!("Offline replay stopped")));
    match run() {
        Ok(report) => println!("{report}"),
        Err(_) => {
            eprintln!("Replay refused. Check the FSLK file, redirected PKCS#8 DER key and format version.");
            std::process::exit(2)
        }
    }
}

#[cfg(not(feature = "desktop"))]
fn run() -> std::io::Result<String> {
    use frameshift_command_core::flight_recorder::{fixture, inspect, MAX_BYTES, MAX_KEY_BYTES};
    use std::io::{self, IsTerminal, Read};
    let mut args = std::env::args_os().skip(1);
    let invalid = || io::Error::from(io::ErrorKind::InvalidInput);
    let command = args.next().ok_or_else(invalid)?;
    if command == "fixture" && args.next().is_none() {
        return fixture();
    }
    if command != "inspect" || io::stdin().is_terminal() {
        return Err(invalid());
    }
    let path = std::path::PathBuf::from(args.next().ok_or_else(invalid)?);
    let include = match args.next() {
        None => false,
        Some(flag) if flag == "--include-gate" && args.next().is_none() => true,
        _ => return Err(invalid()),
    };
    // Reject UNC, device paths and Windows alternate streams before any lookup.
    let name = path.to_str().ok_or_else(invalid)?;
    if name.starts_with(['/', '\\']) && (cfg!(windows) || name.starts_with("//"))
        || path.components().any(|c|matches!(c,std::path::Component::Normal(part) if part.to_string_lossy().contains(':')))
        || path.extension().is_none_or(|v|v!="fslk"){return Err(invalid())}
    let meta = path.symlink_metadata()?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return Err(invalid());
        }
    }
    if !meta.is_file() || meta.len() > MAX_BYTES as u64 {
        return Err(invalid());
    }
    let mut encrypted = Vec::with_capacity(meta.len() as usize);
    std::fs::File::open(path)?
        .take(MAX_BYTES as u64 + 1)
        .read_to_end(&mut encrypted)?;
    if encrypted.len() != meta.len() as usize {
        return Err(invalid());
    }
    let mut key = zeroize::Zeroizing::new(Vec::with_capacity(MAX_KEY_BYTES + 1));
    io::stdin()
        .lock()
        .take(MAX_KEY_BYTES as u64 + 1)
        .read_to_end(&mut key)?;
    inspect(encrypted, std::mem::take(&mut *key), include)
}
