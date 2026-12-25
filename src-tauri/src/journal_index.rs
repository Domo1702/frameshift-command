//! Durable identity and coverage for the read-only journal source.
use crate::db::{digest, Result};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use std::{
    fs::{File, Metadata},
    io::{self, Read, Seek, SeekFrom},
    time::UNIX_EPOCH,
};

pub(crate) const PARSER_REVISION: u32 = 1;
const ACTIVE: i64 = 0;
const STAGED: i64 = 1;

#[derive(Debug)]
pub(crate) struct Source<'a> {
    pub(crate) scope: &'a str,
    pub(crate) path: &'a str,
    pub(crate) original: &'a str,
    pub(crate) identity: &'a str,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct Stamp {
    pub(crate) size: u64,
    pub(crate) modified: String,
}

impl Stamp {
    pub(crate) fn read(file: &File) -> io::Result<Self> {
        let metadata = file.metadata()?;
        Ok(Self {
            size: metadata.len(),
            modified: metadata
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map_or_else(String::new, |time| time.as_nanos().to_string()),
        })
    }
}

#[cfg(unix)]
pub(crate) fn file_identity(_: &File, metadata: &Metadata) -> String {
    use std::os::unix::fs::MetadataExt;
    if metadata.ino() == 0 {
        return String::new();
    }
    format!("unix:{}:{}", metadata.dev(), metadata.ino())
}

#[cfg(windows)]
pub(crate) fn file_identity(file: &File, _: &Metadata) -> String {
    use std::{mem::MaybeUninit, os::windows::io::AsRawHandle};
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
    };
    let mut information = MaybeUninit::<BY_HANDLE_FILE_INFORMATION>::uninit();
    // SAFETY: File owns the live handle and a successful call initializes the out parameter.
    let result =
        unsafe { GetFileInformationByHandle(file.as_raw_handle(), information.as_mut_ptr()) };
    if result == 0 {
        return String::new();
    }
    // SAFETY: The successful API call filled the struct.
    let info = unsafe { information.assume_init() };
    if info.nFileIndexHigh == 0 && info.nFileIndexLow == 0 {
        return String::new();
    }
    format!(
        "windows:{}:{}:{}:{}:{}",
        info.dwVolumeSerialNumber,
        info.nFileIndexHigh,
        info.nFileIndexLow,
        info.ftCreationTime.dwHighDateTime,
        info.ftCreationTime.dwLowDateTime
    )
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn file_identity(_: &File, _: &Metadata) -> String {
    String::new()
}

#[derive(Debug)]
pub(crate) struct Fingerprint {
    pub(crate) hash: String,
    pub(crate) prefix: String,
    pub(crate) bytes: u64,
}

/// Bound validation to five 256-byte samples of committed data, regardless of archive size.
pub(crate) fn fingerprint(file: &mut (impl Read + Seek), end: u64) -> io::Result<Fingerprint> {
    let width = end.min(256);
    if width == 0 {
        return Ok(Fingerprint {
            hash: String::new(),
            prefix: digest(&[]),
            bytes: 0,
        });
    }
    let span = end - width;
    let offsets = [0, span / 4, span / 2, span - span / 4, span];
    let mut bytes = Vec::with_capacity(1280);
    let mut previous_end = 0;
    let mut prefix = String::new();
    for (index, offset) in offsets.into_iter().enumerate() {
        let start = offset.max(previous_end);
        let stop = offset + width;
        if start >= stop {
            continue;
        }
        file.seek(SeekFrom::Start(start))?;
        let start_in_buffer = bytes.len();
        bytes.resize(start_in_buffer + (stop - start) as usize, 0);
        file.read_exact(&mut bytes[start_in_buffer..])?;
        if index == 0 {
            prefix = digest(&bytes);
        }
        previous_end = stop;
    }
    Ok(Fingerprint {
        hash: digest(&bytes),
        prefix,
        bytes: bytes.len() as u64,
    })
}

#[derive(Debug)]
pub(crate) struct Cursor {
    pub(crate) id: i64,
    pub(crate) source: String,
    pub(crate) path: String,
    pub(crate) identity: String,
    pub(crate) staged: bool,
    pub(crate) position: u64,
    pub(crate) fingerprint: String,
    pub(crate) stamp: Stamp,
    pub(crate) settled: bool,
    pub(crate) missing: bool,
    pub(crate) failed: bool,
    pub(crate) parser_revision: u32,
    pub(crate) revision: i64,
}

impl Cursor {
    pub(crate) fn can_validate(&self, source: &Source<'_>, stamp: &Stamp) -> bool {
        self.parser_revision == PARSER_REVISION
            && (self.identity == source.identity
                || (self.path == source.path && (self.identity.is_empty() || source.identity.is_empty())))
            && stamp.size >= self.position
            // A same-size edit may lie outside sampled windows. Reconcile if its write time changed.
            && (stamp.size != self.stamp.size || stamp.modified == self.stamp.modified || self.position == 0)
    }
}

fn read_cursor(row: &rusqlite::Row<'_>) -> rusqlite::Result<Cursor> {
    Ok(Cursor {
        id: row.get(0)?,
        source: row.get(1)?,
        path: row.get(2)?,
        identity: row.get(3)?,
        staged: row.get::<_, i64>(4)? == STAGED,
        position: row.get(5)?,
        fingerprint: row.get(6)?,
        stamp: Stamp {
            size: row.get(7)?,
            modified: row.get(8)?,
        },
        settled: row.get(9)?,
        missing: row.get(10)?,
        parser_revision: row.get(11)?,
        revision: row.get(12)?,
        failed: row.get(13)?,
    })
}

pub(crate) fn find(connection: &Connection, source: &Source<'_>) -> Result<Option<Cursor>> {
    connection.query_row(
        "SELECT id,source,path,identity,phase,position,fingerprint,size,modified,settled,missing,parser_revision,revision,last_error IS NOT NULL
         FROM journal_files WHERE scope=?1 AND phase<>2 AND (path=?2 OR (identity=?3 AND ?3<>''))
         ORDER BY (identity<>?3 OR ?3=''),phase DESC,id DESC LIMIT 1",
        params![source.scope, source.path, source.identity],
        read_cursor,
    ).optional().map_err(|error| error.to_string())
}

/// Mark every file in `scope` with rejected lines for a fresh read by the current parser,
/// so lines an older version rejected are read again. The next read stages a new generation.
pub(crate) fn reparse_rejected(connection: &Connection, scope: &str) -> Result<usize> {
    connection
        .execute(
            "UPDATE journal_files SET parser_revision=0,revision=revision+1
             WHERE scope=?1 AND phase=?2
               AND EXISTS(SELECT 1 FROM diagnostics WHERE file_generation=journal_files.id)",
            params![scope, ACTIVE],
        )
        .map_err(|error| error.to_string())
}

/// Reserve a cursor before parsing. Reservations carry no committed bytes.
pub(crate) fn reserve(
    connection: &mut Connection,
    source: &Source<'_>,
    observed: Option<&Cursor>,
) -> Result<Option<Cursor>> {
    let tx = connection
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|error| error.to_string())?;
    let current = find(&tx, source)?;
    let version = |item: &Cursor| (item.id, item.revision);
    if current.as_ref().map(version) != observed.map(version) {
        return Ok(None);
    }
    let legacy: Option<String> = tx
        .query_row(
            "SELECT source FROM checkpoints WHERE source IN (?1,?2)
         AND NOT EXISTS(SELECT 1 FROM journal_files WHERE source=checkpoints.source)
         ORDER BY source=?1 DESC LIMIT 1",
            params![source.original, source.path],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;
    let phase = if observed.is_some() || legacy.is_some() {
        STAGED
    } else {
        ACTIVE
    };
    if let Some(cursor) = observed.filter(|cursor| cursor.staged) {
        tx.execute(
            "DELETE FROM journal_staged_events WHERE generation=?1",
            [cursor.id],
        )
        .map_err(|error| error.to_string())?;
        tx.execute("UPDATE journal_files SET phase=2 WHERE id=?1", [cursor.id])
            .map_err(|error| error.to_string())?;
    }
    let mut key = observed
        .map(|cursor| cursor.source.as_str())
        .or(legacy.as_deref())
        .unwrap_or(source.original)
        .to_owned();
    if phase == ACTIVE {
        let occupied: bool = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM journal_files WHERE source=?1)",
                [&key],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?;
        if occupied {
            let suffix: i64 = tx
                .query_row(
                    "SELECT COALESCE(MAX(id),0)+1 FROM journal_files",
                    [],
                    |row| row.get(0),
                )
                .map_err(|error| error.to_string())?;
            key = format!("{key}#{suffix}");
        }
    }
    tx.execute(
        "INSERT INTO journal_files(scope,path,source,identity,phase,parser_revision) VALUES(?1,?2,?3,?4,?5,?6)",
        params![source.scope, source.path, key, source.identity, phase, PARSER_REVISION],
    ).map_err(|error| error.to_string())?;
    let cursor = tx.query_row(
        "SELECT id,source,path,identity,phase,position,fingerprint,size,modified,settled,missing,parser_revision,revision,last_error IS NOT NULL
         FROM journal_files WHERE id=?1",
        [tx.last_insert_rowid()],
        read_cursor,
    ).map_err(|error| error.to_string())?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(Some(cursor))
}

pub(crate) fn bind_path(connection: &Connection, cursor: &mut Cursor, path: &str) -> Result<bool> {
    let changed = connection
        .execute(
            "UPDATE journal_files SET path=?1,missing=0,last_error=NULL,revision=revision+1
         WHERE id=?2 AND revision=?3 AND phase<>2
         AND NOT EXISTS(SELECT 1 FROM journal_files other
             WHERE other.scope=journal_files.scope AND other.path=?1
             AND other.phase=journal_files.phase AND other.id<>journal_files.id)",
            params![path, cursor.id, cursor.revision],
        )
        .map_err(|error| error.to_string())?;
    if changed == 1 {
        cursor.path = path.into();
        cursor.missing = false;
        cursor.failed = false;
        cursor.revision += 1;
    }
    Ok(changed == 1)
}

pub(crate) fn legacy_paths(
    db: &Connection,
    source: &Source<'_>,
    canonical: (&str, &str),
    original: (&str, &str),
) -> Result<(bool, Vec<String>)> {
    let mut statement = db
        .prepare_cached(
            "SELECT source FROM journal_legacy_sources WHERE source>=?1 AND source<?2
         UNION SELECT source FROM journal_legacy_sources WHERE source>=?3 AND source<?4",
        )
        .map_err(|error| error.to_string())?;
    let paths = statement
        .query_map(
            params![canonical.0, canonical.1, original.0, original.1],
            |row| row.get::<_, String>(0),
        )
        .map_err(|error| error.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|error| error.to_string())?;
    Ok((
        paths
            .iter()
            .any(|path| path == source.path || path == source.original),
        paths,
    ))
}

pub(crate) fn unverifiable_paths(db: &Connection, source: &Source<'_>) -> Result<Vec<String>> {
    let mut statement = db
        .prepare_cached(
            "SELECT path FROM journal_files WHERE scope=?1 AND phase=0 AND (identity='' OR ?2='')",
        )
        .map_err(|error| error.to_string())?;
    let paths = statement
        .query_map(params![source.scope, source.identity], |row| {
            row.get::<_, String>(0)
        })
        .map_err(|error| error.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|error| error.to_string())?;
    Ok(paths)
}

pub(crate) fn record_error(db: &Connection, scope: &str, path: &str, error: &str) -> Result<()> {
    let message: String = error.chars().take(240).collect();
    db.execute(
        "UPDATE journal_files SET last_error=?3 WHERE scope=?1 AND path=?2 AND phase<>2
         AND last_error IS NOT ?3",
        params![scope, path, message],
    )
    .map(|_| ())
    .map_err(|error| error.to_string())
}

pub(crate) fn record_missing(
    connection: &mut Connection,
    scope: &str,
    present: &std::collections::BTreeSet<String>,
) -> Result<()> {
    let mut query = connection
        .prepare(
            "SELECT id,path,revision FROM journal_files WHERE scope=?1 AND phase<>2 AND missing=0",
        )
        .map_err(|error| error.to_string())?;
    let missing = query
        .query_map([scope], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, i64>(2)?,
            ))
        })
        .map_err(|error| error.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|error| error.to_string())?;
    drop(query);
    if missing.iter().all(|(_, path, _)| present.contains(path)) {
        return Ok(());
    }
    let tx = connection
        .transaction()
        .map_err(|error| error.to_string())?;
    for (id, path, revision) in missing {
        if !present.contains(&path) {
            tx.execute(
                "UPDATE journal_files SET missing=1,revision=revision+1 WHERE id=? AND revision=? AND phase<>2",
                params![id, revision],
            ).map_err(|error| error.to_string())?;
        }
    }
    tx.commit().map_err(|error| error.to_string())
}

#[derive(Debug, serde::Serialize)]
pub(crate) struct Coverage {
    pub files: u64,
    pub staged: u64,
    pub missing: u64,
    pub failed: u64,
    pub committed_bytes: u64,
}

pub(crate) fn coverage(db: &Connection, scope: &str) -> Result<Coverage> {
    db.query_row(
        "SELECT count(*),coalesce(sum(phase=1),0),coalesce(sum(missing),0),
           coalesce(sum(last_error IS NOT NULL),0),coalesce(sum(CASE WHEN phase=0 THEN position ELSE 0 END),0)
         FROM journal_files WHERE scope=?1 AND phase<>2",
        [scope],
        |row| Ok(Coverage { files: row.get(0)?, staged: row.get(1)?, missing: row.get(2)?, failed: row.get(3)?,
            committed_bytes: row.get(4)? }),
    ).map_err(|error| error.to_string())
}

#[derive(Debug)]
pub(crate) struct FileBatch<'a> {
    pub(crate) cursor: &'a Cursor,
    pub(crate) end: u64,
    pub(crate) evidence: &'a Fingerprint,
    pub(crate) stamp: &'a Stamp,
    pub(crate) settled: bool,
    pub(crate) lines: &'a [(u64, serde_json::Value)],
    pub(crate) errors: &'a [(u64, String)],
}
