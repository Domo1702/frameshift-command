//! One owner per channel. Only recognized regular files inside the private directory are managed.
use super::schema::Event;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, Read, Write},
    path::{Path, PathBuf},
    time::{Duration, SystemTime},
};

const FRAME: usize = 4096;
const SEGMENT: u64 = 4 * 1024 * 1024;
const QUOTA: u64 = 100 * 1024 * 1024;
const AGE: Duration = Duration::from_secs(7 * 86400);

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

#[cfg(windows)]
fn private(path: &Path) -> io::Result<()> {
    use std::{os::windows::ffi::OsStrExt, ptr};
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::{
            Authorization::ConvertStringSecurityDescriptorToSecurityDescriptorW, SetFileSecurityW,
            DACL_SECURITY_INFORMATION, PROTECTED_DACL_SECURITY_INFORMATION,
        },
    };
    let path: Vec<_> = path.as_os_str().encode_wide().chain([0]).collect();
    // Inherit only owner and SYSTEM access. Do not inherit a permissive parent ACL.
    let acl: Vec<_> = "D:P(A;OICI;FA;;;OW)(A;OICI;FA;;;SY)"
        .encode_utf16()
        .chain([0])
        .collect();
    let mut descriptor = ptr::null_mut();
    // SAFETY: both UTF-16 buffers are terminated and live through these calls. Windows
    // allocates the descriptor on success and we release it once after copying the DACL.
    unsafe {
        if ConvertStringSecurityDescriptorToSecurityDescriptorW(
            acl.as_ptr(),
            1,
            &mut descriptor,
            ptr::null_mut(),
        ) == 0
        {
            return Err(io::Error::last_os_error());
        }
        let result = SetFileSecurityW(
            path.as_ptr(),
            DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION,
            descriptor,
        );
        let error = io::Error::last_os_error();
        LocalFree(descriptor);
        if result == 0 {
            return Err(error);
        }
    }
    Ok(())
}

#[cfg(unix)]
fn private(path: &Path) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o700))
}

fn checked(path: &Path, directory: bool) -> io::Result<bool> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(value) => value,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(e),
    };
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            return Err(invalid());
        }
    }
    if !(if directory {
        metadata.is_dir()
    } else {
        metadata.is_file()
    }) {
        return Err(invalid());
    }
    Ok(true)
}

fn create(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.create_new(true).write(true).open(path)
}

pub(super) struct Store {
    root: PathBuf,
    _lock: File,
    pub bytes: u64,
}

impl Store {
    pub fn open(root: &Path, create_root: bool) -> io::Result<Option<Self>> {
        if !checked(root, true)? {
            if !create_root {
                return Ok(None);
            }
            fs::create_dir(root)?;
        }
        private(root)?;
        let lock = root.join("writer.lock");
        let file = if checked(&lock, false)? {
            OpenOptions::new().write(true).open(lock)?
        } else {
            create(&lock)?
        };
        file.try_lock()?;
        let mut store = Self {
            root: root.into(),
            _lock: file,
            bytes: 0,
        };
        store.prune(0, false)?;
        Ok(Some(store))
    }

    pub fn enabled(&self) -> io::Result<bool> {
        checked(&self.root.join("enabled-v3"), false)
    }

    pub fn consent(&self, enabled: bool) -> io::Result<()> {
        // Explicit control also retires the previous, narrower consent on downgrade.
        let previous = self.root.join("enabled-v2");
        if checked(&previous, false)? {
            fs::remove_file(previous)?;
        }
        let path = self.root.join("enabled-v3");
        if self.enabled()? != enabled {
            if enabled {
                create(&path)?.sync_all()?;
            } else {
                fs::remove_file(path)?;
            }
        }
        Ok(())
    }

    pub(super) fn files(&self) -> io::Result<Vec<(SystemTime, PathBuf, u64)>> {
        let mut files = Vec::new();
        for entry in fs::read_dir(&self.root)? {
            let path = entry?.path();
            if !matches!(
                path.extension().and_then(|v| v.to_str()),
                Some("partial" | "segment")
            ) {
                continue;
            }
            let Some(name) = path.file_stem().and_then(|v| v.to_str()) else {
                continue;
            };
            if name.len() != 48 || !name.bytes().all(|v| v.is_ascii_hexdigit()) {
                continue;
            }
            if !checked(&path, false)? {
                continue;
            }
            let meta = fs::symlink_metadata(&path)?;
            files.push((meta.modified()?, path, meta.len()));
            if files.len() > 4096 {
                return Err(invalid());
            }
        }
        files.sort_unstable();
        Ok(files)
    }

    pub fn prune(&mut self, reserve: u64, clear: bool) -> io::Result<()> {
        // A failed or interrupted copy leaves the original partial intact.
        // Only discard the recorder's scratch file while holding the writer lock.
        let repair = self.root.join("recovery.tmp");
        if checked(&repair, false)? {
            fs::remove_file(repair)?;
        }
        let files = self.files()?;
        let mut size = files
            .iter()
            .try_fold(0u64, |sum, f| sum.checked_add(f.2).ok_or_else(invalid))?;
        let now = SystemTime::now();
        let mut count = files.len();
        for (modified, path, len) in files {
            if clear
                || count >= 4096
                || size > QUOTA.saturating_sub(reserve)
                || now.duration_since(modified).is_ok_and(|age| age >= AGE)
            {
                fs::remove_file(path)?;
                size -= len;
                count -= 1;
            }
        }
        self.bytes = size;
        Ok(())
    }

    pub fn recover(&mut self) -> io::Result<(u32, u32)> {
        self.prune(SEGMENT, false)?;
        let mut interrupted = 0;
        let mut truncated = 0;
        for (_, path, len) in self.files()? {
            if path.extension().is_some_and(|s| s == "partial") {
                interrupted += 1;
                let valid = valid_prefix(&path, len)?;
                if valid < len {
                    truncated += 1;
                    // Copy only verified bytes into a fresh file, never truncate a linked target.
                    let repair = self.root.join("recovery.tmp");
                    let mut source = File::open(&path)?.take(valid);
                    let mut output = create(&repair)?;
                    if io::copy(&mut source, &mut output)? != valid {
                        return Err(invalid());
                    }
                    output.sync_all()?;
                    drop(output);
                    drop(source);
                    fs::rename(repair, &path)?;
                }
                finalize(&path)?;
            }
        }
        Ok((interrupted, truncated))
    }
}

fn finalize(path: &Path) -> io::Result<()> {
    let target = path.with_extension("segment");
    if checked(&target, false)? {
        return Err(invalid());
    }
    fs::rename(path, target)
}

fn valid_prefix(path: &Path, len: u64) -> io::Result<u64> {
    visit(path, len, |_| Ok(()))
}

pub(super) fn visit(
    path: &Path,
    len: u64,
    mut accept: impl FnMut(Event) -> io::Result<()>,
) -> io::Result<u64> {
    if !checked(path, false)? {
        return Err(invalid());
    }
    if len > SEGMENT {
        return Err(invalid());
    }
    let name = path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or_else(invalid)?;
    let (id, first) = name.split_at_checked(32).ok_or_else(invalid)?;
    let session = u128::from_str_radix(id, 16)
        .map_err(|_| invalid())?
        .to_be_bytes();
    let mut sequence = u64::from_str_radix(first, 16).map_err(|_| invalid())?;
    let mut file = io::BufReader::new(File::open(path)?.take(len));
    let mut pos = 0;
    while len - pos >= 36 {
        let mut size = [0; 4];
        file.read_exact(&mut size)?;
        let size = u32::from_be_bytes(size) as usize;
        if size > FRAME || size as u64 > len - pos - 36 {
            break;
        }
        let mut body = [0; FRAME];
        let mut hash = [0; 32];
        file.read_exact(&mut body[..size])?;
        file.read_exact(&mut hash)?;
        if Sha256::digest(&body[..size])[..] != hash {
            break;
        }
        let event: Event = serde_json::from_slice(&body[..size]).map_err(|_| invalid())?;
        if event.schema != 1 || event.session != session || event.sequence != sequence {
            return Err(invalid());
        }
        sequence = sequence.checked_add(1).ok_or_else(invalid)?;
        accept(event)?;
        pos += 36 + size as u64;
    }
    Ok(pos)
}

pub(super) struct Segment {
    file: File,
    path: PathBuf,
    size: u64,
}

fn append(writer: &mut impl Write, frame: &[u8], size: &mut u64) -> io::Result<()> {
    writer.write_all(frame)?;
    *size += frame.len() as u64;
    Ok(())
}

impl Segment {
    pub fn open(store: &mut Store, session: [u8; 16], sequence: u64) -> io::Result<Self> {
        store.prune(SEGMENT, false)?;
        let path = store.root.join(format!(
            "{:032x}{sequence:016x}.partial",
            u128::from_be_bytes(session)
        ));
        Ok(Self {
            file: create(&path)?,
            path,
            size: 0,
        })
    }

    pub fn write(&mut self, store: &mut Store, event: &Event) -> io::Result<()> {
        let body = serde_json::to_vec(event)?;
        if body.len() > FRAME {
            return Err(invalid());
        }
        let size = body.len() as u64 + 36;
        if self.size + size > SEGMENT {
            self.finish()?;
            *self = Self::open(store, event.session, event.sequence)?;
        }
        let mut frame = Vec::with_capacity(size as usize);
        frame.extend_from_slice(&(body.len() as u32).to_be_bytes());
        frame.extend_from_slice(&body);
        frame.extend_from_slice(&Sha256::digest(&body));
        append(&mut self.file, &frame, &mut self.size)?;
        store.bytes += size;
        Ok(())
    }

    pub fn finish(&self) -> io::Result<()> {
        self.file.sync_all()?;
        finalize(&self.path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::flight_recorder::schema::{Component, Observation, Payload};

    #[test]
    fn quota_expiry_and_rotation() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::open(&temp.path().join("v1"), true).unwrap().unwrap();
        let old = store.root.join(format!("{:048x}.segment", 1));
        create(&old)
            .unwrap()
            .set_modified(SystemTime::now() - AGE - Duration::from_secs(60))
            .unwrap();
        store.prune(0, false).unwrap();
        assert!(!old.exists());
        create(&old).unwrap().set_len(QUOTA).unwrap();
        let mut segment = Segment::open(&mut store, [7; 16], 1).unwrap();
        assert!(!old.exists());
        let path = segment.path.clone();
        segment.size = SEGMENT;
        let event = Event {
            schema: 1,
            session: [7; 16],
            sequence: 2,
            observation: Observation::new(
                std::time::Instant::now(),
                Component::Recorder,
                Payload::Enabled,
            ),
        };
        segment.write(&mut store, &event).unwrap();
        assert!(path.with_extension("segment").exists());
        assert_ne!(segment.path, path);
        assert!(store.bytes <= QUOTA);
    }

    #[test]
    fn failed_writes_propagate_without_claiming_bytes() {
        for kind in [io::ErrorKind::StorageFull, io::ErrorKind::PermissionDenied] {
            struct Failing(io::ErrorKind);
            impl Write for Failing {
                fn write(&mut self, _: &[u8]) -> io::Result<usize> {
                    Err(self.0.into())
                }
                fn flush(&mut self) -> io::Result<()> {
                    Ok(())
                }
            }
            let mut size = 0;
            assert_eq!(
                append(&mut Failing(kind), &[1; 32], &mut size)
                    .unwrap_err()
                    .kind(),
                kind
            );
            assert_eq!(size, 0);
        }
    }
}
