//! Read the facts of directory members that change how esbuild resolves an import.

use std::collections::BTreeMap;
use std::fs::{self, DirEntry};
use std::io::{self, ErrorKind};
use std::path::Path;

use mokly_sidecar::compiled::{PhysicalEntry, PhysicalEntryKind};

use crate::physical_inputs::real_path;

/// The kind of a member and the real target of a link. A link that reaches nothing keeps its place
/// without a target.
pub(crate) fn facts(entry: &DirEntry) -> io::Result<(PhysicalEntryKind, Option<String>)> {
    let kind = entry.file_type()?;
    if kind.is_symlink() {
        let path = entry.path();
        let reached = real_path(&path).and_then(|target| Ok((target, fs::metadata(&path)?)));
        return match reached {
            Ok((target, reached)) if reached.is_dir() => {
                Ok((PhysicalEntryKind::DirectoryLink, Some(target)))
            }
            Ok((target, _)) => Ok((PhysicalEntryKind::Link, Some(target))),
            Err(error)
                if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) =>
            {
                Ok((PhysicalEntryKind::Link, None))
            }
            Err(error) => Err(error),
        };
    }
    let kind = if kind.is_file() {
        PhysicalEntryKind::File
    } else if kind.is_dir() {
        PhysicalEntryKind::Directory
    } else {
        PhysicalEntryKind::Other
    };
    Ok((kind, None))
}

/// The lowercase that esbuild compares, as `foldedName` of the sidecar gives it.
fn folded(name: &str) -> String {
    name.chars()
        .map(|letter| match letter {
            '\u{130}' => "i".to_owned(),
            // Capital letters newer than the Unicode tables of esbuild stay as they are.
            '\u{1c89}'
            | '\u{a7cb}'
            | '\u{a7cc}'
            | '\u{a7ce}'
            | '\u{a7d2}'
            | '\u{a7d4}'
            | '\u{a7da}'
            | '\u{a7dc}'
            | '\u{10d50}'..='\u{10d65}'
            | '\u{16ea0}'..='\u{16eb8}' => letter.to_string(),
            _ => letter.to_lowercase().collect(),
        })
        .collect()
}

/// Whether the same entries still share the spellings of the recorded ones. A record without an
/// entry names a directory that nobody could list.
pub(crate) fn spellings_match(path: &Path, expected: &[PhysicalEntry]) -> io::Result<bool> {
    if Path::new(&real_path(path)?) != path {
        return Ok(false);
    }
    let listing = match fs::read_dir(path) {
        Err(error) if !matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {
            return Ok(expected.is_empty());
        }
        listing => listing?,
    };
    let mut saved: BTreeMap<_, Vec<_>> = BTreeMap::new();
    for entry in expected.iter().rev() {
        saved.entry(folded(&entry.name)).or_default().push(entry);
    }
    for entry in listing {
        let entry = entry?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let Some(entries) = saved.get_mut(&folded(&name)) else {
            continue;
        };
        let (kind, target) = match facts(&entry) {
            Err(_) if entry.file_type()?.is_symlink() => (PhysicalEntryKind::Link, None),
            facts => facts?,
        };
        let matched = entries.pop().is_some_and(|saved| {
            saved.name == name && saved.kind == kind && saved.target == target
        });
        if !matched {
            return Ok(false);
        }
    }
    Ok(!expected.is_empty() && saved.values().all(Vec::is_empty))
}
