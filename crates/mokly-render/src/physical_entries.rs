//! Read the facts of directory members that change how esbuild resolves an import.

use std::collections::BTreeMap;
use std::fs::{self, DirEntry};
use std::io;
use std::path::Path;

use mokly_sidecar::compiled::{PhysicalEntry, PhysicalEntryKind};

use crate::physical_inputs::real_path;

/// The kind of a member and the real target of a link.
pub(crate) fn facts(entry: &DirEntry) -> io::Result<(PhysicalEntryKind, Option<String>)> {
    let kind = entry.file_type()?;
    if kind.is_symlink() {
        let path = entry.path();
        let target = real_path(&path)?;
        let kind = if fs::metadata(&path)?.is_dir() {
            PhysicalEntryKind::DirectoryLink
        } else {
            PhysicalEntryKind::Link
        };
        return Ok((kind, Some(target)));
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

/// A key that is equal for each two names that esbuild cannot tell apart, as `spelling` of the
/// sidecar gives it.
fn spelling(name: &str) -> String {
    name.chars()
        .map(|letter| match letter {
            '\u{212a}' => 'k',
            '\u{130}' => 'i',
            letter if letter.is_ascii() => letter.to_ascii_lowercase(),
            _ => char::REPLACEMENT_CHARACTER,
        })
        .collect()
}

/// Whether the same entries still share the spellings of the recorded ones.
pub(crate) fn spellings_match(path: &Path, expected: &[PhysicalEntry]) -> io::Result<bool> {
    let mut saved: BTreeMap<_, Vec<_>> = BTreeMap::new();
    for entry in expected.iter().rev() {
        saved.entry(spelling(&entry.name)).or_default().push(entry);
    }
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let Some(entries) = saved.get_mut(&spelling(&name)) else {
            continue;
        };
        let (kind, target) = facts(&entry)?;
        let matched = entries.pop().is_some_and(|saved| {
            saved.name == name && saved.kind == kind && saved.target == target
        });
        if !matched {
            return Ok(false);
        }
    }
    Ok(saved.values().all(Vec::is_empty) && Path::new(&real_path(path)?) == path)
}
