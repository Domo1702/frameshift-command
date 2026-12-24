use crate::{
    db::{digest, Database, Result},
    journal_fields::{text, timestamp_ms},
    journal_index::{self, FileBatch, Source, Stamp},
};
use chrono::NaiveDateTime;
use serde_json::Value;
use std::{
    fs::{self, File},
    io::{self, BufRead, BufReader, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

#[cfg(test)]
mod index_tests;

#[cfg(windows)]
pub fn default_directory() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").map(PathBuf::from).map(|p| {
        p.join("Saved Games")
            .join("Frontier Developments")
            .join("Elite Dangerous")
    })
}
#[cfg(not(windows))]
pub fn default_directory() -> Option<PathBuf> {
    let home = std::env::var_os("HOME").map(PathBuf::from)?;
    let mut candidates = proton_journal_candidates(&home);
    if let Some(data) = std::env::var_os("XDG_DATA_HOME") {
        let xdg_journal = PathBuf::from(data).join("Steam/steamapps/compatdata/359320/pfx/drive_c/users/steamuser/Saved Games/Frontier Developments/Elite Dangerous");
        if !candidates.contains(&xdg_journal) {
            candidates.insert(0, xdg_journal);
        }
    }
    candidates
        .iter()
        .find(|p| p.is_dir())
        .or(candidates.first())
        .cloned()
}
/// Steam app id of Elite Dangerous; Proton keeps its Windows profile in compatdata/<id>.
#[cfg(not(windows))]
const ELITE_STEAM_APP_ID: &str = "359320";
/// Journal locations under Proton, in preference order: native Steam, then Flatpak Steam,
/// then every extra library listed in each Steam root's libraryfolders.vdf.
#[cfg(not(windows))]
pub fn proton_journal_candidates(home: &Path) -> Vec<PathBuf> {
    let roots = [
        home.join(".local/share/Steam"),
        home.join(".steam/steam"),
        home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
    ];
    let mut libraries: Vec<PathBuf> = roots.to_vec();
    for root in &roots {
        if let Ok(vdf) = fs::read_to_string(root.join("steamapps/libraryfolders.vdf")) {
            libraries.extend(library_paths(&vdf));
        }
    }
    let mut out: Vec<PathBuf> = Vec::new();
    for library in libraries {
        let dir = library
            .join("steamapps/compatdata")
            .join(ELITE_STEAM_APP_ID)
            .join("pfx/drive_c/users/steamuser/Saved Games/Frontier Developments/Elite Dangerous");
        if !out.contains(&dir) {
            out.push(dir);
        }
    }
    out
}
#[cfg(not(windows))]
fn library_paths(vdf: &str) -> Vec<PathBuf> {
    vdf.lines()
        .filter_map(|line| {
            // Lines look like: "path"		"/mnt/games/SteamLibrary"
            let mut quoted = line.split('"').skip(1).step_by(2);
            if quoted.next()? != "path" {
                return None;
            }
            quoted.next().map(PathBuf::from)
        })
        .collect()
}
pub fn journal_files(dir: &Path) -> crate::error::CommandResult<Vec<PathBuf>> {
    if !dir.is_dir() {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::NotFound,
            crate::localization::LocalizedMessage::JournalDirectoryMissing,
        ));
    }
    let mut files = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with("Journal.") && name.ends_with(".log") && entry.path().is_file() {
            files.push(entry.path());
        }
    }
    // WHY: journal time, not text. Old journal names sort after new ones as text.
    files.sort_by_cached_key(|path| (journal_name_order(path), path.clone()));
    Ok(files)
}

/// Half-open SQL range for journal source paths directly in the selected directory.
pub(crate) fn source_range(directory: &Path) -> (String, String) {
    let lo = directory.join("Journal.").to_string_lossy().into_owned();
    let mut hi = lo.clone();
    // WHY: '/' sorts immediately after '.', so every path beginning with the journal prefix is in range.
    hi.pop();
    hi.push('/');
    (lo, hi)
}

/// The time and part in a journal file name. Elite used `Journal.YYMMDDhhmmss.NN.log` until 2022 and
/// `Journal.YYYY-MM-DDThhmmss.NN.log` since. SQL orders stored sources the same way by `source_order`
/// (migration 010).
pub(crate) fn journal_name_order(path: &Path) -> Option<(NaiveDateTime, u32)> {
    let name = path.file_name()?.to_str()?;
    let (stamp, part) = name
        .strip_prefix("Journal.")?
        .strip_suffix(".log")?
        .split_once('.')?;
    let time = match stamp.len() {
        12 => NaiveDateTime::parse_from_str(&format!("20{stamp}"), "%Y%m%d%H%M%S"),
        17 => NaiveDateTime::parse_from_str(stamp, "%Y-%m-%dT%H%M%S"),
        _ => return None,
    };
    Some((time.ok()?, part.parse().ok()?))
}

#[cfg(test)]
pub(crate) fn active_journals(dir: &Path) -> crate::error::CommandResult<Vec<PathBuf>> {
    let mut files = journal_files(dir)?;
    // WHY: the previous writer can still flush its closing events after the new journal exists.
    Ok(files.split_off(files.len().saturating_sub(2)))
}

pub fn import_file(db: &mut Database, path: &Path, historical: bool) -> Result<usize> {
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let scope = parent.canonicalize().map_err(|error| error.to_string())?;
    read_indexed_file(db, &scope, path, historical, &|| false).map(|batch| batch.added)
}

/// File I/O stays outside the desktop database guard. Only cursor reads and atomic batches need it.
pub(crate) trait JournalStore {
    fn access<T>(&mut self, work: impl FnOnce(&mut Database) -> Result<T>) -> Result<T>;
}

impl JournalStore for Database {
    fn access<T>(&mut self, work: impl FnOnce(&mut Database) -> Result<T>) -> Result<T> {
        work(self)
    }
}

#[cfg(any(feature = "desktop", test))]
impl JournalStore for &std::sync::Mutex<Database> {
    fn access<T>(&mut self, work: impl FnOnce(&mut Database) -> Result<T>) -> Result<T> {
        let mut db = self.lock().map_err(|_| "Database lock failed")?;
        work(&mut db)
    }
}

#[derive(Debug, Default)]
pub(crate) struct JournalBatch {
    pub(crate) added: usize,
    pub(crate) committed_bytes: u64,
    pub(crate) incomplete: bool,
    pub(crate) transaction: std::time::Duration,
    pub(crate) writer_wait: std::time::Duration,
    pub(crate) checkpoint_backlog: u64,
    pub(crate) live_stamp_ms: Option<i64>,
    pub(crate) header_changed: bool,
    pub(crate) reconciled: bool,
    pub(crate) files: usize,
    pub(crate) body_bytes: u64,
    pub(crate) fingerprint_bytes: u64,
    pub(crate) parsed_lines: u64,
    pub(crate) enumeration_ms: u64,
    pub(crate) coverage: Option<journal_index::Coverage>,
    pub(crate) live_added: usize,
    pub(crate) pending: bool,
}

#[cfg(feature = "desktop")]
use crate::flight_recorder::trace::{self, Fact};

impl JournalBatch {
    fn merge(&mut self, current: Self) {
        self.added += current.added;
        self.committed_bytes = self.committed_bytes.saturating_add(current.committed_bytes);
        self.incomplete |= current.incomplete;
        self.transaction += current.transaction;
        self.writer_wait += current.writer_wait;
        self.header_changed |= current.header_changed;
        self.reconciled |= current.reconciled;
        self.files += current.files;
        self.body_bytes += current.body_bytes;
        self.fingerprint_bytes += current.fingerprint_bytes;
        self.parsed_lines += current.parsed_lines;
        self.live_added += current.live_added;
        self.pending |= current.pending;
    }
}

/// Bound the reader to the size observed at open. Concurrent appends are left for the next scan.
struct JournalReader {
    file: File,
    position: u64,
    limit: u64,
    bytes_read: u64,
}

impl Read for JournalReader {
    fn read(&mut self, output: &mut [u8]) -> io::Result<usize> {
        let length = (output.len() as u64).min(self.limit.saturating_sub(self.position)) as usize;
        let count = self.file.read(&mut output[..length])?;
        self.position += count as u64;
        self.bytes_read += count as u64;
        Ok(count)
    }
}

impl Seek for JournalReader {
    fn seek(&mut self, position: SeekFrom) -> io::Result<u64> {
        self.position = self.file.seek(position)?;
        Ok(self.position)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Origin {
    Compatibility(bool),
    Live,
    CurrentSession,
    Recent,
    History,
    Rebuild,
    RebuildTail,
}

impl Origin {
    pub(crate) fn code(self) -> i64 {
        match self {
            Self::Compatibility(_) => 0,
            Self::Live => 1,
            Self::CurrentSession => 2,
            Self::Recent => 3,
            Self::History => 4,
            Self::Rebuild | Self::RebuildTail => 5,
        }
    }

    pub(crate) fn deferred(self) -> bool {
        matches!(
            self,
            Self::Recent | Self::History | Self::Rebuild | Self::RebuildTail
        )
    }

    pub(crate) fn historical(self) -> bool {
        !matches!(self, Self::Live | Self::Compatibility(false))
    }
}

#[derive(Debug)]
pub(crate) struct TailCut {
    identity: String,
    extent: u64,
}

impl TailCut {
    pub(crate) fn capture(path: &Path) -> Result<Self> {
        let file = File::open(path).map_err(|error| error.to_string())?;
        let metadata = file.metadata().map_err(|error| error.to_string())?;
        Ok(Self {
            identity: journal_index::file_identity(&file, &metadata),
            extent: metadata.len(),
        })
    }

    pub(crate) fn still_matches(&self, path: &Path) -> bool {
        File::open(path)
            .and_then(|file| {
                let metadata = file.metadata()?;
                Ok(metadata.len() >= self.extent
                    && journal_index::file_identity(&file, &metadata) == self.identity)
            })
            .unwrap_or(false)
    }
}

#[derive(Debug, Clone, Copy)]
pub(crate) enum ReadPlan<'a> {
    Compatibility(bool),
    Tail(&'a TailCut, i64),
    Backfill(Origin, ReadBudget),
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct ReadBudget {
    pub(crate) records: usize,
    pub(crate) bytes: u64,
    pub(crate) millis: u128,
}

impl ReadBudget {
    pub(crate) const LIVE: Self = Self {
        records: 256,
        bytes: 128 * 1024,
        millis: 12,
    };

    fn for_file(self, size: u64) -> Self {
        // A large contiguous import can repeatedly cross SQLite's WAL checkpoint boundary.
        // Retain the proven smaller write quantum when many batches advance the same file.
        if size >= 4 * 1024 * 1024 {
            Self {
                records: self.records.min(Self::LIVE.records),
                bytes: self.bytes.min(Self::LIVE.bytes),
                millis: self.millis.min(Self::LIVE.millis),
            }
        } else {
            self
        }
    }
}

fn read_file(
    db: &mut impl JournalStore,
    scope: &Path,
    path: &Path,
    plan: ReadPlan<'_>,
    cancelled: &impl Fn() -> bool,
) -> Result<JournalBatch> {
    let mut file = match File::open(path) {
        Ok(file) => file,
        // WHY: a live file can roll over or be briefly locked between directory listing and open.
        Err(e)
            if matches!(plan, ReadPlan::Tail(..) | ReadPlan::Compatibility(false))
                && (e.kind() == io::ErrorKind::NotFound || sharing_violation(&e)) =>
        {
            return Ok(JournalBatch::default());
        }
        Err(e) => return Err(e.to_string()),
    };
    let name = path.file_name().ok_or("Journal path has no file name")?;
    let normalized = scope.join(name);
    let stamp = Stamp::read(&file).map_err(|error| error.to_string())?;
    let source = Source {
        scope: &scope.to_string_lossy(),
        path: &normalized.to_string_lossy(),
        original: &path.to_string_lossy(),
        identity: &journal_index::file_identity(
            &file,
            &file.metadata().map_err(|error| error.to_string())?,
        ),
    };
    let mut batch = JournalBatch {
        files: 1,
        ..JournalBatch::default()
    };
    let archival = matches!(
        plan,
        ReadPlan::Backfill(Origin::Recent | Origin::History, _)
    );
    let mut observed = db.access(|db| journal_index::find(&db.connection, &source))?;
    if let Some(cursor) = observed.as_mut() {
        // A path may be reused while the previous file is still present under a different name.
        if cursor.path == source.path
            && cursor.identity != source.identity
            && !cursor.identity.is_empty()
        {
            if let Some(alias) = relocated_file(scope, path, &cursor.identity)? {
                if !db.access(|db| {
                    journal_index::bind_path(&db.connection, cursor, &alias.to_string_lossy())
                })? {
                    return Ok(batch);
                }
                observed = db.access(|db| journal_index::find(&db.connection, &source))?;
            }
        }
    }
    let compatible = if let Some(cursor) = observed
        .as_ref()
        .filter(|cursor| cursor.can_validate(&source, &stamp))
    {
        let evidence = journal_index::fingerprint(&mut file, cursor.position)
            .map_err(|error| error.to_string())?;
        batch.fingerprint_bytes += evidence.bytes;
        evidence.hash == cursor.fingerprint
    } else {
        false
    };
    if cancelled() {
        return Ok(batch);
    }
    let mut cursor = if compatible {
        let mut cursor = observed.expect("validated generation");
        let moved = cursor.path != source.path
            && !path_has_identity(Path::new(&cursor.path), source.identity);
        let binding = if moved {
            source.path.to_owned()
        } else {
            cursor.path.clone()
        };
        if (moved || cursor.missing || cursor.failed)
            && !db.access(|db| journal_index::bind_path(&db.connection, &mut cursor, &binding))?
        {
            return Ok(batch);
        }
        // WHY: an archive file whose last record has no line ending stopped short of its end.
        // Read that record again, so a version that accepts it can finish the file.
        let unfinished_archive = archival && cursor.position < stamp.size;
        if cursor.settled && cursor.stamp == stamp && !unfinished_archive {
            if archival {
                #[cfg(feature = "desktop")]
                trace::record(Fact::Unchanged {
                    cursor: cursor.position,
                });
                batch.incomplete =
                    cursor.position < stamp.size || has_rejected_lines(db, cursor.id)?;
            }
            return Ok(batch);
        }
        cursor
    } else {
        if observed.is_none() {
            let (low, high) = source_range(scope);
            let (original_low, original_high) = source_range(path.parent().unwrap_or(scope));
            let (matched, legacy) = db.access(|db| {
                journal_index::legacy_paths(
                    &db.connection,
                    &source,
                    (&low, &high),
                    (&original_low, &original_high),
                )
            })?;
            if !matched && legacy.iter().any(|old| !Path::new(old).is_file()) {
                return Err("Older journal files could not be matched. Restore their original names in the journal folder or recover from a database backup before indexing new files.".into());
            }
            let unverifiable =
                db.access(|db| journal_index::unverifiable_paths(&db.connection, &source))?;
            if unverifiable.iter().any(|old| !Path::new(old).is_file()) {
                return Err("A missing journal has no verifiable file identity. Restore its original name before indexing new files in this folder.".into());
            }
        }
        let Some(cursor) =
            db.access(|db| journal_index::reserve(&mut db.connection, &source, observed.as_ref()))?
        else {
            return Ok(batch);
        };
        cursor
    };
    let mut offset = cursor.position;
    batch.checkpoint_backlog = stamp.size.saturating_sub(offset);
    file.seek(SeekFrom::Start(offset))
        .map_err(|error| error.to_string())?;
    let mut reader = BufReader::new(JournalReader {
        file,
        position: offset,
        limit: stamp.size,
        bytes_read: 0,
    });
    let mut complete_lines = 0;
    let mut newest_stamp_ms = None;
    let sliced = !matches!(plan, ReadPlan::Compatibility(_));
    let is_append = !matches!(plan, ReadPlan::Compatibility(true) | ReadPlan::Backfill(..))
        && !cursor.staged
        && cursor.position > 0;
    let budget = match plan {
        ReadPlan::Backfill(_, budget) => budget.for_file(stamp.size),
        _ => ReadBudget::LIVE,
    };
    let slice_start = std::time::Instant::now();
    loop {
        let mut lines = Vec::new();
        let mut errors = Vec::new();
        let batch_start = offset;
        let origin = match plan {
            ReadPlan::Compatibility(historical) => Origin::Compatibility(historical),
            ReadPlan::Backfill(origin, _) => origin,
            ReadPlan::Tail(cut, _)
                if !cursor.staged
                    && !cut.identity.is_empty()
                    && cut.identity == source.identity
                    && offset >= cut.extent =>
            {
                Origin::Live
            }
            ReadPlan::Tail(..) if cursor.staged => Origin::Rebuild,
            ReadPlan::Tail(..) => Origin::CurrentSession,
        };
        let split_at = match plan {
            ReadPlan::Tail(cut, _)
                if origin == Origin::CurrentSession
                    && cut.identity == source.identity
                    && offset < cut.extent =>
            {
                Some(cut.extent)
            }
            _ => None,
        };
        let settled = loop {
            if offset == stamp.size {
                break true;
            }
            let (n, complete, bytes) = match journal_line(&mut reader, cancelled) {
                Ok(line) => line,
                // WHY: leave this batch's checkpoint intact so the next live read retries it.
                Err(e) if !origin.historical() && sharing_violation(&e) => return Ok(batch),
                Err(e) => return Err(e.to_string()),
            };
            let line = bytes.as_deref().map(journal_record);
            // WHY: Elite can close a journal without a final line ending. Archive reads only reach
            // files the game has finished with, so a whole record at the end of one is accepted.
            let finished_tail = archival
                && offset + n == stamp.size
                && matches!(line, Some(JournalLine::Record(_) | JournalLine::Padding));
            if !complete && !finished_tail {
                break true;
            }
            let position = offset;
            offset += n;
            batch.parsed_lines += 1;
            // Complete malformed lines are quarantined; JSON-fragment tails wait for newline.
            match line {
                Some(JournalLine::Record(v)) => {
                    complete_lines += 1;
                    if is_append && complete_lines <= 2 {
                        newest_stamp_ms =
                            newest_stamp_ms.max(v["timestamp"].as_str().and_then(timestamp_ms));
                    }
                    lines.push((position, v))
                }
                Some(JournalLine::Padding) => {}
                Some(JournalLine::Invalid(error)) => {
                    complete_lines += 1;
                    errors.push((position, error));
                }
                None => {
                    complete_lines += 1;
                    errors.push((position, "Journal line exceeds 8 MiB".into()));
                }
            }
            let yield_slice = sliced
                && (offset - batch_start >= budget.bytes
                    || lines.len() + errors.len() >= budget.records
                    || slice_start.elapsed().as_millis() >= budget.millis);
            if yield_slice
                || split_at.is_some_and(|cut| offset >= cut)
                || offset - batch_start >= 1024 * 1024
                || errors.len() >= 1024
            {
                break offset == stamp.size;
            }
        };
        if cancelled() {
            break;
        }
        let file = &mut reader.get_mut().file;
        let after = Stamp::read(file).map_err(|error| error.to_string())?;
        if after.size < stamp.size || (after.size == stamp.size && after.modified != stamp.modified)
        {
            return Err("Journal changed while it was being read. The committed checkpoint was kept for retry.".into());
        }
        // A replaced pathname must not let a delayed reader republish the old handle.
        if !source.identity.is_empty() && !path_has_identity(path, source.identity) {
            return Err("The journal path changed during import. Its last committed checkpoint was retained.".into());
        }
        let evidence =
            journal_index::fingerprint(file, offset).map_err(|error| error.to_string())?;
        batch.fingerprint_bytes += evidence.bytes;
        #[cfg(feature = "desktop")]
        trace::parent(None);
        #[cfg(feature = "desktop")]
        trace::parent(trace::record(Fact::Batch {
            origin: origin.code(),
            cursor: batch_start,
            parsed: lines.len(),
            invalid: errors.len(),
            staged: cursor.staged,
        }));
        let requested = std::time::Instant::now();
        let outcome = db.access(|db| {
            let started = std::time::Instant::now();
            let commit = db.commit_journal_batch(
                &FileBatch {
                    cursor: &cursor,
                    end: offset,
                    evidence: &evidence,
                    stamp: &stamp,
                    settled,
                    lines: &lines,
                    errors: &errors,
                },
                origin,
                match plan {
                    ReadPlan::Tail(_, correction) => correction,
                    _ => 0,
                },
                cancelled,
            )?;
            Ok((commit, started - requested, started.elapsed()))
        });
        #[cfg(feature = "desktop")]
        {
            let fact = match &outcome {
                Ok((Some(commit), _, elapsed)) => Fact::Commit {
                    end: offset,
                    added: commit.added,
                    live: commit.live_added,
                    reconciled: commit.reconciled,
                    elapsed_us: trace::micros(*elapsed),
                },
                _ => Fact::Rejected {
                    failed: outcome.is_err(),
                },
            };
            trace::parent(trace::record(fact));
        }
        let (commit, writer_wait, transaction) = outcome?;
        batch.writer_wait += writer_wait;
        batch.transaction += transaction;
        let Some(commit) = commit else {
            batch.pending = sliced;
            break;
        };
        batch.added += commit.added;
        batch.committed_bytes += offset - batch_start;
        batch.checkpoint_backlog = stamp.size.saturating_sub(offset);
        batch.live_added += commit.live_added;
        batch.reconciled |= commit.reconciled;
        batch.header_changed |= commit.reconciled
            || (commit.added > 0
                && lines.iter().any(|(_, event)| {
                    matches!(
                        event["event"].as_str(),
                        Some("Fileheader" | "FileHeader" | "fileheader")
                    )
                }));
        if settled {
            if archival {
                batch.incomplete = offset < stamp.size || has_rejected_lines(db, cursor.id)?;
            }
            break;
        }
        if sliced {
            batch.pending = true;
            break;
        }
        cursor.position = offset;
        cursor.revision += 1;
        reader
            .seek(SeekFrom::Start(offset))
            .map_err(|error| error.to_string())?;
    }
    batch.body_bytes = reader.get_ref().bytes_read;
    if is_append && (1..=2).contains(&complete_lines) && batch.added == complete_lines {
        batch.live_stamp_ms = newest_stamp_ms;
    }
    Ok(batch)
}

fn has_rejected_lines(db: &mut impl JournalStore, generation: i64) -> Result<bool> {
    db.access(|db| {
        db.connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM diagnostics WHERE file_generation=?1)",
                [generation],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())
    })
}

fn sharing_violation(error: &io::Error) -> bool {
    cfg!(windows) && matches!(error.raw_os_error(), Some(32 | 33))
}

fn path_has_identity(path: &Path, identity: &str) -> bool {
    !identity.is_empty()
        && File::open(path)
            .and_then(|file| Ok(journal_index::file_identity(&file, &file.metadata()?) == identity))
            .unwrap_or(false)
}

fn relocated_file(scope: &Path, old_path: &Path, identity: &str) -> Result<Option<PathBuf>> {
    // This recovery probe reports diagnostic text; the watcher presents directory errors separately.
    Ok(journal_files(scope)
        .map_err(|error| error.message)?
        .into_iter()
        .find(|candidate| {
            candidate.file_name() != old_path.file_name() && path_has_identity(candidate, identity)
        }))
}
#[derive(Debug, PartialEq)]
enum JournalLine {
    Record(Value),
    /// Blank or zero-filled. A crash can leave NUL bytes where the game had not yet written.
    Padding,
    Invalid(String),
}

fn journal_record(line: &[u8]) -> JournalLine {
    if line
        .iter()
        .all(|&byte| byte == 0 || byte.is_ascii_whitespace())
    {
        return JournalLine::Padding;
    }
    let parsed = match serde_json::from_slice::<Value>(line) {
        Err(_) if line.first() == Some(&0) => {
            // WHY: crash damage seen in real 2021 journals leaves a single NUL where the opening
            // brace was. The record is kept only if it is a whole journal record with the brace back.
            let mut repaired = line.to_vec();
            repaired[0] = b'{';
            serde_json::from_slice::<Value>(&repaired)
        }
        parsed => parsed,
    };
    match parsed {
        Ok(v) if v.is_object() && v["event"].is_string() && v["timestamp"].is_string() => {
            JournalLine::Record(v)
        }
        Ok(_) => JournalLine::Invalid("Missing journal event or timestamp".into()),
        Err(e) => JournalLine::Invalid(format!("Malformed complete JSON line: {e}")),
    }
}

fn journal_line(
    reader: &mut impl BufRead,
    cancelled: &impl Fn() -> bool,
) -> std::io::Result<(u64, bool, Option<Vec<u8>>)> {
    const LIMIT: u64 = 8 * 1024 * 1024;
    let mut length = 0;
    let mut bytes = Some(Vec::new());
    while !cancelled() {
        let chunk = reader.fill_buf()?;
        if chunk.is_empty() {
            return Ok((length, false, bytes));
        }
        let newline = chunk.iter().position(|&b| b == b'\n');
        let count = newline.map_or(chunk.len(), |n| n + 1);
        length += count as u64;
        if length > LIMIT {
            bytes = None;
        }
        if let Some(line) = &mut bytes {
            line.extend_from_slice(&chunk[..count]);
        }
        reader.consume(count);
        if newline.is_some() {
            return Ok((length, true, bytes));
        }
    }
    Ok((length, false, None))
}
pub fn scan(db: &mut Database, dir: &Path, historical: bool) -> Result<usize> {
    scan_cancellable(db, dir, historical, &|| false)
}

#[derive(Debug, serde::Serialize)]
pub struct ScanMetrics {
    pub files: usize,
    pub accepted: usize,
    pub body_bytes: u64,
    pub fingerprint_bytes: u64,
    pub parsed_lines: u64,
    pub enumeration_ms: u64,
    pub committed_bytes: u64,
}

pub fn scan_with_metrics(db: &mut Database, dir: &Path) -> Result<ScanMetrics> {
    let batch = scan_batch(db, dir, true, &|| false)?;
    Ok(ScanMetrics {
        files: batch.files,
        accepted: batch.added,
        body_bytes: batch.body_bytes,
        fingerprint_bytes: batch.fingerprint_bytes,
        parsed_lines: batch.parsed_lines,
        enumeration_ms: batch.enumeration_ms,
        committed_bytes: batch
            .coverage
            .map_or(0, |coverage| coverage.committed_bytes),
    })
}

pub(crate) fn scan_cancellable(
    db: &mut impl JournalStore,
    dir: &Path,
    historical: bool,
    cancelled: &impl Fn() -> bool,
) -> Result<usize> {
    scan_batch(db, dir, historical, cancelled).map(|scan| scan.added)
}

pub(crate) fn scan_batch(
    db: &mut impl JournalStore,
    dir: &Path,
    historical: bool,
    cancelled: &impl Fn() -> bool,
) -> Result<JournalBatch> {
    let enumerating = std::time::Instant::now();
    // The compatibility scan exposes diagnostic text to core callers.
    let files = journal_files(dir).map_err(|error| error.message)?;
    let scope = dir.canonicalize().map_err(|error| error.to_string())?;
    let present = files
        .iter()
        .filter_map(|path| path.file_name())
        .map(|name| scope.join(name).to_string_lossy().into_owned())
        .collect();
    let mut batch = JournalBatch {
        enumeration_ms: enumerating.elapsed().as_millis() as u64,
        ..JournalBatch::default()
    };
    let mut failed = None;
    for file in files {
        if cancelled() {
            break;
        }
        match read_indexed_file(db, &scope, &file, historical, cancelled) {
            Ok(current) => batch.merge(current),
            Err(error) if !cancelled() => {
                failed.get_or_insert(error);
            }
            Err(_) => break,
        }
    }
    if !cancelled() {
        batch.coverage = Some(db.access(|db| {
            let scope = scope.to_string_lossy();
            journal_index::record_missing(&mut db.connection, &scope, &present)?;
            journal_index::coverage(&db.connection, &scope)
        })?);
    }
    if let Some(error) = failed {
        return Err(error);
    }
    Ok(batch)
}
/// Read only files named by the watcher, in journal order. Initial import and
/// periodic recovery still use `scan`, including missed events and late history.
pub fn scan_changed(db: &mut Database, dir: &Path, paths: &[PathBuf]) -> Result<usize> {
    scan_changed_with_sample(db, dir, paths, None, &|| false).map(|batch| batch.added)
}

pub(crate) fn scan_changed_with_sample(
    db: &mut impl JournalStore,
    dir: &Path,
    paths: &[PathBuf],
    active: Option<&Path>,
    cancelled: &impl Fn() -> bool,
) -> Result<JournalBatch> {
    if paths.is_empty() || paths.iter().any(|path| path == dir) {
        return scan_batch(db, dir, false, cancelled);
    }
    let files: std::collections::BTreeSet<_> = paths
        .iter()
        .filter(|path| {
            path.parent() == Some(dir)
                && path.is_file()
                && path
                    .file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| name.starts_with("Journal.") && name.ends_with(".log"))
        })
        .collect();
    let mut batch = JournalBatch::default();
    if files.is_empty() {
        return Ok(batch);
    }
    let scope = dir.canonicalize().map_err(|error| error.to_string())?;
    for file in files {
        if cancelled() {
            break;
        }
        let current = read_indexed_file(db, &scope, file, false, cancelled)?;
        if active == Some(file.as_path()) {
            batch.live_stamp_ms = current.live_stamp_ms;
        }
        batch.merge(current);
    }
    Ok(batch)
}

fn read_indexed_file(
    db: &mut impl JournalStore,
    scope: &Path,
    path: &Path,
    historical: bool,
    cancelled: &impl Fn() -> bool,
) -> Result<JournalBatch> {
    read_slice(
        db,
        scope,
        path,
        ReadPlan::Compatibility(historical),
        cancelled,
    )
}

pub(crate) fn read_slice(
    db: &mut impl JournalStore,
    scope: &Path,
    path: &Path,
    plan: ReadPlan<'_>,
    cancelled: &impl Fn() -> bool,
) -> Result<JournalBatch> {
    let result = read_file(db, scope, path, plan, cancelled);
    if let Err(error) = &result {
        if !cancelled() {
            if let Some(name) = path.file_name() {
                let path = scope.join(name);
                if let Err(record_error) = db.access(|db| {
                    journal_index::record_error(
                        &db.connection,
                        &scope.to_string_lossy(),
                        &path.to_string_lossy(),
                        error,
                    )
                }) {
                    tracing::debug!(error = %record_error, "Could not record the journal coverage error");
                }
            }
        }
    }
    result
}
pub const COMPANION_FILES: &[&str] = &[
    "Status.json",
    "Market.json",
    "Outfitting.json",
    "Shipyard.json",
    "Cargo.json",
    "ModulesInfo.json",
    "Backpack.json",
    "ShipLocker.json",
    "NavRoute.json",
];

#[derive(Debug, PartialEq, Eq)]
enum CompanionRead {
    Bytes(Vec<u8>),
    Missing,
    Unreadable,
}

impl CompanionRead {
    fn read(path: &Path) -> Self {
        match fs::read(path) {
            Ok(bytes) => Self::Bytes(bytes),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Self::Missing,
            // WHY: a sharing or access error during replacement does not establish that the game stopped.
            Err(_) => Self::Unreadable,
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct CompanionFiles(Vec<CompanionRead>);

impl CompanionFiles {
    pub(crate) fn read(dir: &Path, previous: Option<&Self>, retry_status: bool) -> Self {
        Self(
            COMPANION_FILES
                .iter()
                .enumerate()
                .map(|(index, name)| {
                    let path = dir.join(name);
                    let mut read = CompanionRead::read(&path);
                    if retry_status && *name == "Status.json" {
                        // WHY: notify can arrive during an in-place write. Backup polls already retry
                        // on their next tick. Preserve the short retry on startup and the notify path.
                        for _ in 0..2 {
                            let CompanionRead::Bytes(bytes) = &read else {
                                break;
                            };
                            if previous.is_some_and(|last| last.0[index] == read)
                                || serde_json::from_slice::<Value>(bytes).is_ok()
                            {
                                break;
                            }
                            std::thread::sleep(std::time::Duration::from_millis(12));
                            read = CompanionRead::read(&path);
                        }
                    }
                    read
                })
                .collect(),
        )
    }

    #[cfg(feature = "desktop")]
    pub(crate) fn status_missing(&self) -> bool {
        COMPANION_FILES
            .iter()
            .zip(&self.0)
            .any(|(name, read)| *name == "Status.json" && *read == CompanionRead::Missing)
    }

    #[cfg(feature = "desktop")]
    pub(crate) fn advancing_status_stamp(&self, previous: &Value) -> Option<i64> {
        let index = COMPANION_FILES
            .iter()
            .position(|name| *name == "Status.json")?;
        let CompanionRead::Bytes(bytes) = &self.0[index] else {
            return None;
        };
        // WHY: incomplete snapshots are normal during a write and cannot provide clock evidence.
        let current: Value = serde_json::from_slice(bytes).ok()?;
        if current["event"].as_str() != Some("Status")
            || previous["event"].as_str() != Some("Status")
        {
            return None;
        }
        let stamp = timestamp_ms(current["timestamp"].as_str()?)?;
        let previous = timestamp_ms(previous["timestamp"].as_str()?)?;
        (stamp > previous).then_some(stamp)
    }
}

pub fn reconcile_companions_with_status(
    db: &mut Database,
    dir: &Path,
) -> Result<(bool, Option<Value>)> {
    let files = CompanionFiles::read(dir, None, true);
    reconcile_read_companions(db, dir, &files, chrono::Utc::now())
}

pub(crate) fn reconcile_read_companions(
    db: &mut Database,
    dir: &Path,
    files: &CompanionFiles,
    game_now: chrono::DateTime<chrono::Utc>,
) -> Result<(bool, Option<Value>)> {
    let Some(active) = db.state.active.clone() else {
        return Ok((false, None));
    };
    let mut hud_status = None;
    let mut next = None;
    let mut changed = false;
    let mut hashes = Vec::new();
    for (name, read) in COMPANION_FILES.iter().zip(&files.0) {
        let path = dir.join(name);
        // WHY: a missing file is normal (the game writes each one only when it is relevant). Only Status.json's
        // absence means something: the game is not running, so its last reading is marked unavailable.
        let CompanionRead::Bytes(bytes) = read else {
            if *name == "Status.json" && *read == CompanionRead::Missing {
                let status = next
                    .as_ref()
                    .unwrap_or(&db.state)
                    .commanders
                    .get(&active)
                    .and_then(|c| c.companion.status.as_ref());
                if status.is_some_and(|s| s.frameshift_available != Some(false)) {
                    let state = next.get_or_insert_with(|| db.state.clone());
                    state
                        .commanders
                        .get_mut(&active)
                        .unwrap()
                        .companion
                        .status
                        .as_mut()
                        .expect("checked above")
                        .frameshift_available = Some(false);
                    changed = true;
                }
            }
            continue;
        };
        // WHY: an unparsable file is usually one the game is rewriting; it is read again on the next pass.
        let Ok(mut event) = serde_json::from_slice::<Value>(bytes) else {
            continue;
        };
        if *name == "Status.json" {
            hud_status = Some(event.clone());
        }
        // Some game versions call the companion event Route. The journal marker
        // contains no waypoints; normalize only the read-only companion file.
        if *name == "NavRoute.json" && event["Route"].is_array() {
            event["event"] = serde_json::json!("NavRoute");
        }
        // WHY: without a valid timestamp a file cannot be attributed to the current session, so it is not trusted.
        let stamp = text(&event, "timestamp");
        if stamp.is_empty() {
            continue;
        }
        let c = &next.as_ref().unwrap_or(&db.state).commanders[&active];
        // Reject stale files left by another game session/commander. A journal session is
        // the only available attribution because these files have no FID.
        let last = c.last_event.as_deref().unwrap_or("");
        let Ok(t) = chrono::DateTime::parse_from_rfc3339(&stamp) else {
            continue;
        };
        let Ok(j) = chrono::DateTime::parse_from_rfc3339(last) else {
            continue;
        };
        if *name != "NavRoute.json" && t < j - chrono::Duration::seconds(5) {
            continue;
        }
        if *name == "NavRoute.json" {
            let known = &c.explorer.route_updated;
            let same = stamp == *known && c.explorer.route.is_some();
            let session = c
                .companion
                .surface_session
                .as_ref()
                .map(|s| s.timestamp.as_str())
                .unwrap_or("");
            if (!same && stamp.as_str() < session) || (!known.is_empty() && stamp < *known) {
                continue;
            }
        }
        if ["Status.json", "Cargo.json", "Market.json"].contains(name)
            && c.companion
                .surface_session
                .as_ref()
                .map(|s| s.timestamp.as_str())
                .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
                .is_some_and(|session| t < session)
        {
            continue;
        }
        let observed = match *name {
            "Backpack.json" => c
                .backpack
                .as_ref()
                .and_then(|b| b.evidence.as_ref())
                .map(|e| e.observed_at.as_str()),
            "ShipLocker.json" => c
                .companion
                .ship_locker
                .as_ref()
                .and_then(|l| l.evidence.as_ref())
                .map(|e| e.observed_at.as_str()),
            _ => None,
        };
        if let Some(observed) = observed.and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
        {
            if t < observed {
                continue;
            }
        }
        let key = format!("companion:{active}:{name}");
        let hash = digest(bytes);
        if db.get_pref(&key)?.as_ref().and_then(Value::as_str) == Some(hash.as_str())
            && !(*name == "Status.json"
                && c.companion
                    .status
                    .as_ref()
                    .is_some_and(|s| s.frameshift_available == Some(false)))
        {
            continue;
        }
        let historical = t.with_timezone(&chrono::Utc) < game_now - chrono::Duration::minutes(2);
        next.get_or_insert_with(|| db.state.clone()).apply(
            &event,
            &path.to_string_lossy(),
            historical,
        );
        hashes.push((key, serde_json::json!(hash)));
        changed = true;
    }
    if changed {
        db.save_state_and_prefs(next.expect("changed companion state"), &hashes)?;
    }
    Ok((changed, hud_status))
}

/// Test shorthand for [`reconcile_companions_with_status`] when only the "changed" flag matters.
#[cfg(test)]
pub fn reconcile_companions(db: &mut Database, dir: &Path) -> Result<bool> {
    reconcile_companions_with_status(db, dir).map(|(changed, _)| changed)
}

#[cfg(test)]
mod tests {
    #[test]
    fn journal_records_tolerate_padding_and_a_nul_in_place_of_the_opening_brace() {
        use super::*;

        let record = r#"{ "timestamp":"2021-06-27T20:09:07Z", "event":"Cargo" }"#;
        assert!(matches!(
            journal_record(format!("{record}\r\n").as_bytes()),
            JournalLine::Record(_)
        ));
        let damaged = format!("\0{}\r\n", &record[1..]);
        assert!(matches!(
            journal_record(damaged.as_bytes()),
            JournalLine::Record(v) if v["event"] == "Cargo"
        ));
        assert_eq!(journal_record(b"\r\n"), JournalLine::Padding);
        assert_eq!(journal_record(b"\0\0\0\0"), JournalLine::Padding);
        assert!(matches!(
            journal_record(format!("\0\0{}", &record[1..]).as_bytes()),
            JournalLine::Invalid(_)
        ));
        assert!(matches!(
            journal_record(br#"{ "event":"Cargo" }"#),
            JournalLine::Invalid(_)
        ));
    }

    #[test]
    fn stored_source_order_matches_journal_file_name_order() {
        use super::*;

        let names = [
            "Journal.220522151929.01.log",
            "Journal.2026-12-24T101010.01.log",
            "Journal.2022-05-22T151930.01.log",
            "Journal.170107155203.02.log",
            "Journal.170107155203.01.log",
            "Journal.2014-12-16T120000.01.log",
        ];
        let directory = Path::new("/journals");
        let mut by_name: Vec<_> = names.iter().map(|name| directory.join(name)).collect();
        by_name.sort_by_cached_key(|path| journal_name_order(path));
        let db = Database::memory().unwrap();
        for path in &by_name {
            db.connection
                .execute_batch(&format!(
                    "INSERT INTO checkpoints(source,position,prefix) VALUES('{0}',0,'');
                     INSERT INTO journal_events(source,position,digest,timestamp,event,data)
                       VALUES('{0}',0,'','','','{{}}');
                     INSERT INTO journal_files(scope,path,source,identity,phase,parser_revision)
                       VALUES('/journals','{0}','{0}','',0,1);",
                    path.display()
                ))
                .unwrap();
        }
        let differing: i64 = db
            .connection
            .query_row(
                "SELECT count(*) FROM checkpoints AS c JOIN journal_events AS e USING(source)
                 JOIN journal_files AS f ON f.source=c.source
                 WHERE c.source_order<>e.source_order OR c.source_order<>f.source_order",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(differing, 0);
        let by_sql: Vec<PathBuf> = db
            .connection
            .prepare("SELECT source FROM checkpoints ORDER BY source_order")
            .unwrap()
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .map(|source| PathBuf::from(source.unwrap()))
            .collect();
        assert_eq!(by_sql, by_name);
        assert_eq!(
            by_name.first().unwrap().file_name().unwrap(),
            "Journal.2014-12-16T120000.01.log"
        );
        assert_eq!(
            by_name.last().unwrap().file_name().unwrap(),
            "Journal.2026-12-24T101010.01.log"
        );
    }

    #[test]
    fn empty_many_and_missing_directories_keep_an_explicit_scan_result() {
        use super::*;

        let directory = tempfile::tempdir().unwrap();
        let db = std::sync::Mutex::new(Database::memory().unwrap());
        let mut store = &db;
        assert_eq!(
            scan_cancellable(&mut store, directory.path(), true, &|| false).unwrap(),
            0
        );
        let missing = directory.path().join("missing");
        assert!(scan_cancellable(&mut store, &missing, true, &|| false).is_err());
        for file in 0..96 {
            let path = directory
                .path()
                .join(format!("Journal.2026-01-01T120000.{file:02}.log"));
            fs::write(path, format!("{}\n", serde_json::json!({"timestamp":"2026-01-01T12:00:00Z","event":"SendText","Message":file}))).unwrap();
        }
        assert_eq!(
            scan_cancellable(&mut store, directory.path(), true, &|| false).unwrap(),
            96
        );
        assert_eq!(
            scan_cancellable(&mut store, directory.path(), true, &|| false).unwrap(),
            0
        );
    }

    #[test]
    fn a_large_file_releases_the_database_between_batches_and_resumes_after_cancel() {
        use super::*;
        use std::{
            sync::{
                atomic::{AtomicBool, Ordering},
                mpsc, Mutex,
            },
            time::Duration,
        };

        struct PausingStore<'a> {
            db: &'a Mutex<Database>,
            paused: bool,
            arrived: mpsc::Sender<()>,
            resume: mpsc::Receiver<()>,
        }

        impl JournalStore for PausingStore<'_> {
            fn access<T>(&mut self, work: impl FnOnce(&mut Database) -> Result<T>) -> Result<T> {
                let (result, have_batch) = self.db.access(|db| {
                    let result = work(db)?;
                    let have_batch = db
                        .connection
                        .query_row(
                            "SELECT EXISTS(SELECT 1 FROM checkpoints WHERE position>0)",
                            [],
                            |row| row.get::<_, bool>(0),
                        )
                        .unwrap();
                    Ok((result, have_batch))
                })?;
                if have_batch && !self.paused {
                    self.paused = true;
                    self.arrived.send(()).unwrap();
                    self.resume.recv_timeout(Duration::from_secs(3)).unwrap();
                }
                Ok(result)
            }
        }

        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("Journal.2026-01-01T000000.01.log");
        let line = format!(
            "{}\n",
            serde_json::json!({"timestamp":"2026-01-01T00:00:00Z","event":"ReceiveText","Message":"J".repeat(350)})
        );
        let rows = 4_000;
        fs::write(&path, line.repeat(rows)).unwrap();
        let db = Mutex::new(Database::memory().unwrap());
        let cancelled = AtomicBool::new(false);
        let directory = directory.path();
        let imported = std::thread::scope(|scope| {
            let (arrived, checkpoint) = mpsc::channel();
            let (release, resume) = mpsc::channel();
            let mut store = PausingStore {
                db: &db,
                paused: false,
                arrived,
                resume,
            };
            let stop = &cancelled;
            let worker = scope.spawn(move || {
                scan_cancellable(&mut store, directory, true, &|| {
                    stop.load(Ordering::Acquire)
                })
                .unwrap()
            });
            checkpoint.recv_timeout(Duration::from_secs(3)).unwrap();
            let db = db
                .try_lock()
                .expect("the batch committed and released the database");
            db.set_pref("ui:synthetic", &serde_json::json!(true))
                .unwrap();
            drop(db);
            cancelled.store(true, Ordering::Release);
            release.send(()).unwrap();
            worker.join().unwrap()
        });
        assert!(imported > 0 && imported < rows);
        let mut db = db.into_inner().unwrap();
        assert_eq!(scan(&mut db, directory, true).unwrap(), rows - imported);
        assert_eq!(scan(&mut db, directory, true).unwrap(), 0);
        assert_eq!(
            db.get_pref("ui:synthetic").unwrap(),
            Some(serde_json::json!(true))
        );
    }

    use super::*;
    use std::io::Write;
    #[cfg(not(windows))]
    #[test]
    fn proton_candidates_include_extra_steam_libraries_and_prefer_existing() {
        let home = tempfile::tempdir().unwrap();
        let steam = home.path().join(".local/share/Steam/steamapps");
        fs::create_dir_all(&steam).unwrap();
        let library = home.path().join("games/SteamLibrary");
        fs::write(
            steam.join("libraryfolders.vdf"),
            format!("\"libraryfolders\"\n{{\n\t\"1\"\n\t{{\n\t\t\"path\"\t\t\"{}\"\n\t\t\"label\"\t\t\"\"\n\t}}\n}}\n", library.display()),
        )
        .unwrap();
        let tail = "steamapps/compatdata/359320/pfx/drive_c/users/steamuser/Saved Games/Frontier Developments/Elite Dangerous";
        let candidates = proton_journal_candidates(home.path());
        assert_eq!(
            candidates[0],
            home.path().join(".local/share/Steam").join(tail)
        );
        assert!(candidates.contains(&library.join(tail)));
        assert_eq!(
            candidates
                .iter()
                .filter(|c| **c == library.join(tail))
                .count(),
            1
        );
        fs::create_dir_all(library.join(tail)).unwrap();
        assert_eq!(
            candidates.iter().find(|p| p.is_dir()),
            Some(&library.join(tail))
        );
    }
    #[test]
    fn oversized_and_incomplete_records_leave_following_complete_records_available() {
        let mut data = vec![b'x'; 8 * 1024 * 1024 + 1];
        data.extend_from_slice(b"\n{}\n{");
        let mut reader = BufReader::new(data.as_slice());
        let (offset, complete, line) = journal_line(&mut reader, &|| false).unwrap();
        assert_eq!(offset, 8 * 1024 * 1024 + 2);
        assert!(complete && line.is_none());
        let (n, complete, line) = journal_line(&mut reader, &|| false).unwrap();
        assert_eq!(
            (n, complete, line.as_deref()),
            (3, true, Some(b"{}\n".as_slice()))
        );
        assert_eq!(
            journal_line(&mut reader, &|| false).unwrap(),
            (1, false, Some(b"{".to_vec()))
        );
    }

    #[test]
    fn checkpoint_detects_truncation_with_an_unchanged_prefix() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Journal.2026-10-11T000000.01.log");
        let source = path.to_str().unwrap();
        let retained = event(
            "Fileheader",
            &format!(",\"Padding\":\"{}\"", "x".repeat(300)),
        );
        let removed = event("Location", &format!(",\"Padding\":\"{}\"", "y".repeat(300)));
        fs::write(&path, retained.clone() + &removed).unwrap();
        let mut db = Database::memory().unwrap();
        assert_eq!(import_file(&mut db, &path, false).unwrap(), 2);
        let checkpoint = db.checkpoint(source).unwrap();
        let changes = db.connection.total_changes();
        assert_eq!(import_file(&mut db, &path, false).unwrap(), 0);
        assert_eq!(db.connection.total_changes(), changes);

        fs::write(&path, &retained).unwrap();
        assert_eq!(import_file(&mut db, &path, false).unwrap(), 0);
        let (position, digest) = db.checkpoint(source).unwrap();
        assert_eq!((position, digest), (retained.len() as u64, checkpoint.1));

        let replacement = event("Docked", ",\"StationName\":\"Synthetic Hub\"");
        fs::write(&path, retained + &replacement).unwrap();
        assert_eq!(import_file(&mut db, &path, false).unwrap(), 1);
        assert!(db.checkpoint(source).unwrap().0 < checkpoint.0);
    }

    #[test]
    fn poll_catches_a_silent_append_and_a_late_write_after_rollover() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("Journal.220914123456.01.log");
        let previous = dir.path().join("Journal.2026-10-11T000000.2.log");
        let active = dir.path().join("Journal.2026-10-11T000000.10.log");
        fs::write(&old, "").unwrap();
        fs::write(&previous, fixture()).unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        fs::write(&active, event("Fileheader", ",\"part\":10")).unwrap();
        let tail = active_journals(dir.path()).unwrap();
        assert_eq!(tail, [previous.clone(), active]);
        assert_eq!(scan_changed(&mut db, dir.path(), &tail).unwrap(), 1);
        let changes = db.connection.total_changes();
        assert_eq!(scan_changed(&mut db, dir.path(), &tail).unwrap(), 0);
        assert_eq!(db.connection.total_changes(), changes);

        let mut late = fs::OpenOptions::new().append(true).open(previous).unwrap();
        late.write_all(event("Shutdown", "").as_bytes()).unwrap();
        assert_eq!(scan_changed(&mut db, dir.path(), &tail).unwrap(), 1);
        assert_eq!(scan_changed(&mut db, dir.path(), &tail).unwrap(), 0);
    }

    #[test]
    fn clock_samples_come_from_small_appends_to_the_active_file_only() {
        let dir = tempfile::tempdir().unwrap();
        let previous = dir.path().join("Journal.2026-10-10T000000.01.log");
        let active = dir.path().join("Journal.2026-10-11T000000.01.log");
        let append = |file: &Path, event: &str| {
            fs::OpenOptions::new()
                .append(true)
                .open(file)
                .unwrap()
                .write_all(event.as_bytes())
                .unwrap();
        };
        let mut db = Database::memory().unwrap();
        fs::write(&previous, event("Fileheader", ",\"part\":1")).unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        fs::write(&active, event("Fileheader", ",\"part\":2")).unwrap();
        let paths = active_journals(dir.path()).unwrap();
        let read = |db: &mut Database| {
            scan_changed_with_sample(db, dir.path(), &paths, Some(&active), &|| false).unwrap()
        };
        assert_eq!(read(&mut db).live_stamp_ms, None);

        append(&previous, &event("Docked", ",\"StationName\":\"Previous\""));
        let older = read(&mut db);
        assert_eq!(older.added, 1);
        assert_eq!(older.live_stamp_ms, None);
        append(
            &active,
            &(event("Market", "") + &event("Cargo", "") + &event("ShipLocker", "")),
        );
        let backlog = read(&mut db);
        assert_eq!(backlog.added, 3);
        assert_eq!(backlog.live_stamp_ms, None);

        append(&active, &event("FSDJump", ",\"StarSystem\":\"Synthetic\""));
        assert!(read(&mut db).live_stamp_ms.is_some());
        append(&active, &event("Docked", ",\"StationName\":\"Recovery\""));
        let recovery =
            scan_changed_with_sample(&mut db, dir.path(), &[], Some(&active), &|| false).unwrap();
        assert_eq!(recovery.added, 1);
        assert_eq!(recovery.live_stamp_ms, None);
    }
    #[test]
    fn surface_status_replacement_partial_write_removal_recovery_and_sessions() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(
            dir.path().join("Journal.1.log"),
            fixture() + &event("Location", ",\"StarSystem\":\"HIP 36601\""),
        )
        .unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        let path = dir.path().join("Status.json");
        let status = serde_json::json!({"timestamp":"2026-10-11T00:00:01Z","event":"Status","BodyName":"HIP 36601 C 1 A","Latitude":1.0,"Longitude":2.0,"Heading":90,"PlanetRadius":1000000,"Flags":2097152});
        fs::write(&path, status.to_string()).unwrap();
        assert!(reconcile_companions(&mut db, dir.path()).unwrap());
        assert_eq!(
            db.state.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .frameshift_system
                .as_deref(),
            Some("HIP 36601")
        );
        assert!(!reconcile_companions(&mut db, dir.path()).unwrap());
        fs::write(&path, "{\"timestamp\":").unwrap();
        assert!(!reconcile_companions(&mut db, dir.path()).unwrap());
        assert_eq!(
            db.state.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .heading,
            Some(90.0)
        );
        let mut files = CompanionFiles::read(dir.path(), None, false);
        files.0[0] = CompanionRead::Unreadable;
        assert!(
            !reconcile_read_companions(&mut db, dir.path(), &files, chrono::Utc::now())
                .unwrap()
                .0
        );
        fs::remove_file(&path).unwrap();
        assert!(reconcile_companions(&mut db, dir.path()).unwrap());
        assert_eq!(
            db.state.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .frameshift_available,
            Some(false)
        );
        fs::write(&path, status.to_string()).unwrap();
        assert!(reconcile_companions(&mut db, dir.path()).unwrap());
        assert_eq!(
            db.state.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .frameshift_available,
            Some(true)
        );
        let mut updated = status.clone();
        updated["Heading"] = serde_json::json!(180);
        updated["timestamp"] = serde_json::json!("2026-10-11T00:00:02Z");
        let temp = dir.path().join("Status.tmp");
        fs::write(&temp, updated.to_string()).unwrap();
        fs::remove_file(&path).unwrap();
        fs::rename(&temp, &path).unwrap();
        assert!(reconcile_companions(&mut db, dir.path()).unwrap());
        assert_eq!(
            db.state.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .heading,
            Some(180.0)
        );
        db.state.apply(&serde_json::json!({"event":"LoadGame","FID":"F2","Commander":"Second","timestamp":"2026-10-11T00:00:03Z"}),"live",false);
        assert!(!reconcile_companions(&mut db, dir.path()).unwrap());
        assert!(!db.state.commanders["F2:Live"].companion.status.is_some());
    }
    fn event(name: &str, extra: &str) -> String {
        format!("{{\"timestamp\":\"2026-10-11T00:00:00Z\",\"event\":\"{name}\"{extra}}}\n")
    }
    fn fixture() -> String {
        event("LoadGame", ",\"FID\":\"F1\",\"Commander\":\"Test\"")
            + &event("Materials", ",\"Raw\":[{\"Name\":\"iron\",\"Count\":10}]")
    }
    fn count(db: &Database) -> i64 {
        db.state.commanders["F1:Live"].materials["iron"].count as i64
    }
    #[test]
    fn changed_scan_skips_untouched_history_and_recovery_reads_missed_appends() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("Journal.1.log");
        let live = dir.path().join("Journal.2.log");
        fs::write(&old, fixture()).unwrap();
        fs::write(&live, fixture()).unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        let old_checkpoint = db.checkpoint(&old.to_string_lossy()).unwrap();
        fs::OpenOptions::new()
            .append(true)
            .open(&old)
            .unwrap()
            .write_all(b"malformed\n")
            .unwrap();
        let delta = event(
            "MaterialCollected",
            ",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":1",
        );
        fs::OpenOptions::new()
            .append(true)
            .open(&live)
            .unwrap()
            .write_all(delta.as_bytes())
            .unwrap();
        assert_eq!(
            scan_changed(&mut db, dir.path(), &[live.clone(), live]).unwrap(),
            1
        );
        assert_eq!(count(&db), 11);
        assert_eq!(
            db.checkpoint(&old.to_string_lossy()).unwrap(),
            old_checkpoint
        );
        assert!(db.diagnostics().unwrap().is_empty());
        scan_changed(&mut db, dir.path(), &[]).unwrap();
        assert_eq!(db.diagnostics().unwrap().len(), 1);
    }
    #[test]
    fn changed_scan_keeps_newline_safety_and_reads_rotated_files_in_order() {
        let dir = tempfile::tempdir().unwrap();
        let first = dir.path().join("Journal.1.log");
        let second = dir.path().join("Journal.2.log");
        fs::write(&first, fixture()).unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        let delta = event(
            "MaterialCollected",
            ",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":1",
        );
        fs::OpenOptions::new()
            .append(true)
            .open(&first)
            .unwrap()
            .write_all(delta.trim_end().as_bytes())
            .unwrap();
        assert_eq!(
            scan_changed(&mut db, dir.path(), std::slice::from_ref(&first)).unwrap(),
            0
        );
        fs::OpenOptions::new()
            .append(true)
            .open(&first)
            .unwrap()
            .write_all(b"\n")
            .unwrap();
        fs::write(
            &second,
            event("Materials", ",\"Raw\":[{\"Name\":\"iron\",\"Count\":42}]"),
        )
        .unwrap();
        assert_eq!(
            scan_changed(&mut db, dir.path(), &[second, first]).unwrap(),
            2
        );
        assert_eq!(count(&db), 42);
        assert!(db.diagnostics().unwrap().is_empty());
    }
    #[test]
    fn companion_changes_do_not_scan_journals_or_import_unrelated_logs() {
        let dir = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let journal = dir.path().join("Journal.1.log");
        fs::write(&journal, fixture()).unwrap();
        let other = outside.path().join("Journal.2.log");
        fs::write(&other, fixture()).unwrap();
        let status = dir.path().join("Status.json");
        fs::write(&status, "{}").unwrap();
        let mut db = Database::memory().unwrap();
        assert_eq!(
            scan_changed(&mut db, dir.path(), &[status, other]).unwrap(),
            0
        );
        assert!(db.state.commanders.is_empty());
        assert_eq!(
            scan_changed(&mut db, dir.path(), &[dir.path().to_path_buf()]).unwrap(),
            2
        );
    }
    #[test]
    fn failed_commit_rolls_back_events_state_and_offset() {
        let mut db = Database::memory().unwrap();
        db.connection.execute_batch("CREATE TRIGGER fail_projection BEFORE INSERT ON projection BEGIN SELECT RAISE(ABORT,'simulated interrupted import'); END;").unwrap();
        let value = serde_json::json!({"event":"LoadGame","timestamp":"2026-10-11T12:00:00Z","FID":"F1","Commander":"Test"});
        assert!(db
            .ingest(
                "Journal.1.log",
                10,
                "prefix",
                &[(0, value.clone())],
                &[],
                true
            )
            .is_err());
        assert_eq!(db.checkpoint("Journal.1.log").unwrap().0, 0);
        assert_eq!(db.state.events_processed, 0);
        let records: u64 = db
            .connection
            .query_row("SELECT COUNT(*) FROM journal_events", [], |r| r.get(0))
            .unwrap();
        assert_eq!(records, 0);
        db.connection
            .execute_batch("DROP TRIGGER fail_projection")
            .unwrap();
        assert_eq!(
            db.ingest("Journal.1.log", 10, "prefix", &[(0, value)], &[], true)
                .unwrap(),
            1
        );
    }
    #[test]
    fn stale_companion_files_do_not_overwrite_newer_session() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("Journal.1.log"), fixture()).unwrap();
        fs::write(dir.path().join("Cargo.json"),r#"{"event":"Cargo","timestamp":"2026-10-10T00:00:00Z","Inventory":[{"Name":"gold","Count":99}]}"#).unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        assert!(!reconcile_companions(&mut db, dir.path()).unwrap());
        assert!(db.state.commanders["F1:Live"].cargo.is_none());
    }
    #[test]
    fn incomplete_append_idempotence_and_restart() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Journal.1.log");
        let db_path = dir.path().join("test.db");
        fs::write(
            &path,
            fixture() + "{\"timestamp\":\"2026-10-11T00:00:01Z\",\"event\":\"MaterialCollected\"",
        )
        .unwrap();
        let mut db = Database::open(&db_path).unwrap();
        assert_eq!(scan(&mut db, dir.path(), true).unwrap(), 2);
        assert_eq!(count(&db), 10);
        File::options()
            .append(true)
            .open(&path)
            .unwrap()
            .write_all(b",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":2}\n")
            .unwrap();
        assert_eq!(scan(&mut db, dir.path(), false).unwrap(), 1);
        assert_eq!(count(&db), 12);
        assert_eq!(scan(&mut db, dir.path(), false).unwrap(), 0);
        drop(db);
        let db = Database::open(&db_path).unwrap();
        assert_eq!(count(&db), 12);
    }
    #[test]
    fn rotation_and_truncation_do_not_double_count() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Journal.1.log");
        fs::write(&path, fixture()).unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        let p2 = dir.path().join("Journal.2.log");
        fs::write(
            &p2,
            event(
                "MaterialCollected",
                ",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":3",
            ),
        )
        .unwrap();
        scan(&mut db, dir.path(), false).unwrap();
        assert_eq!(count(&db), 13);
        fs::write(&path, fixture()).unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        assert_eq!(count(&db), 13);
    }
    #[test]
    fn malformed_line_does_not_block_future_events() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(
            dir.path().join("Journal.1.log"),
            fixture()
                + "invalid\n"
                + &event(
                    "MaterialCollected",
                    ",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":1",
                ),
        )
        .unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        assert_eq!(count(&db), 11);
        assert_eq!(db.diagnostics().unwrap().len(), 1);
    }
    #[test]
    fn late_history_rebuilds_before_newer_snapshot() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("Journal.2.log"), fixture()).unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        fs::write(
            dir.path().join("Journal.1.log"),
            event("LoadGame", ",\"FID\":\"F1\",\"Commander\":\"Test\"")
                + &event(
                    "MaterialCollected",
                    ",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":99",
                ),
        )
        .unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        assert_eq!(count(&db), 10);
    }
    #[test]
    fn identical_legitimate_events_at_distinct_offsets_both_count() {
        let dir = tempfile::tempdir().unwrap();
        let delta = event(
            "MaterialCollected",
            ",\"Name\":\"iron\",\"Category\":\"Raw\",\"Count\":1",
        );
        fs::write(
            dir.path().join("Journal.1.log"),
            fixture() + &delta + &delta,
        )
        .unwrap();
        let mut db = Database::memory().unwrap();
        scan(&mut db, dir.path(), true).unwrap();
        assert_eq!(count(&db), 12);
    }
    use serde_json::json;
    #[test]
    fn cargo_and_market_files_cannot_cross_a_commander_session_boundary() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::memory().unwrap();
        db.state.apply(&json!({"event":"LoadGame","FID":"FIRST","Commander":"First","ShipID":1,"timestamp":"2026-10-16T08:00:00Z"}),"synthetic",false);
        fs::write(dir.path().join("Cargo.json"),json!({"event":"Cargo","Vessel":"Ship","timestamp":"2026-10-16T08:00:01Z","Inventory":[{"Name":"gold","Count":10}]}).to_string()).unwrap();
        fs::write(dir.path().join("Market.json"),json!({"event":"Market","timestamp":"2026-10-16T08:00:01Z","MarketID":42,"Items":[{"Name":"gold","BuyPrice":100}]}).to_string()).unwrap();
        reconcile_companions(&mut db, dir.path()).unwrap();
        assert_eq!(
            db.state.commanders["FIRST:Live"]
                .cargo
                .as_ref()
                .unwrap()
                .inventory[0]
                .count,
            10
        );
        db.state.apply(&json!({"event":"LoadGame","FID":"SECOND","Commander":"Second","ShipID":2,"timestamp":"2026-10-16T08:00:02Z"}),"synthetic",false);
        reconcile_companions(&mut db, dir.path()).unwrap();
        assert!(db.state.commanders["SECOND:Live"].cargo.is_none());
        assert!(!db.state.commanders["SECOND:Live"]
            .companion
            .market
            .is_some());
    }
    #[test]
    fn companion_data_survives_a_late_older_journal_rebuild() {
        // Finding 23: an older journal arriving after newer ones replays history from journal_events,
        // which never held companion-file contents.
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::memory().unwrap();
        let newer = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","ShipID":1,"timestamp":"2026-10-16T08:00:00Z"}),
            json!({"event":"Docked","StationName":"Hub","MarketID":42,"timestamp":"2026-10-16T08:00:05Z"}),
        ];
        let rows = newer
            .into_iter()
            .enumerate()
            .map(|(i, e)| (i as u64, e))
            .collect::<Vec<_>>();
        db.ingest(
            "Journal.2026-10-16T080000.01.log",
            2,
            "p",
            &rows,
            &[],
            false,
        )
        .unwrap();
        fs::write(dir.path().join("Market.json"),json!({"event":"Market","timestamp":"2026-10-16T08:00:06Z","MarketID":42,"Items":[{"Name":"gold","BuyPrice":100}]}).to_string()).unwrap();
        fs::write(dir.path().join("ShipLocker.json"),json!({"event":"ShipLocker","timestamp":"2026-10-16T08:00:06Z","Items":[{"Name":"chemicalsample","Count":3}],"Components":[],"Consumables":[],"Data":[]}).to_string()).unwrap();
        fs::write(dir.path().join("Cargo.json"),json!({"event":"Cargo","Vessel":"Ship","timestamp":"2026-10-16T08:00:06Z","Inventory":[{"Name":"gold","Count":10}]}).to_string()).unwrap();
        fs::write(dir.path().join("NavRoute.json"),json!({"event":"NavRoute","timestamp":"2026-10-16T08:00:06Z","Route":[{"StarSystem":"Hub","SystemAddress":1},{"StarSystem":"Far","SystemAddress":2}]}).to_string()).unwrap();
        assert!(reconcile_companions(&mut db, dir.path()).unwrap());
        let before = db.state.commanders["F1:Live"].clone();
        assert!(before.cargo.is_some());
        assert!(before.explorer.route.is_some());
        assert!(before.companion.market.is_some());
        assert!(before.companion.ship_locker.is_some());

        let older = [(
            0,
            json!({"event":"Fileheader","part":1,"timestamp":"2026-10-15T08:00:00Z"}),
        )];
        db.ingest(
            "Journal.2026-10-15T080000.01.log",
            1,
            "q",
            &older,
            &[],
            true,
        )
        .unwrap();
        reconcile_companions(&mut db, dir.path()).unwrap();
        let after = &db.state.commanders["F1:Live"];
        assert_eq!(
            after.companion.market.as_ref(),
            before.companion.market.as_ref()
        );
        assert_eq!(
            after.companion.ship_locker.as_ref(),
            before.companion.ship_locker.as_ref()
        );
        assert_eq!(after.cargo, before.cargo);
        assert_eq!(after.explorer.route, before.explorer.route);
    }
}
