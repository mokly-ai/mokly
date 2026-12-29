//! Admitted dependency-parent failures use the existing observer warning channel. So do those of
//! the folders of template imports, which also give their watches up for each other directory.

use std::collections::BTreeSet;
use std::path::PathBuf;

use notify::ErrorKind;

use crate::backend::{Attachment, DirectoryWatch};
use crate::error::{Error, Result};
use crate::observer::Inbox;

/// The changes of one registration.
pub(crate) struct Batch<'a> {
    pub(crate) add: &'a BTreeSet<PathBuf>,
    pub(crate) remove: &'a BTreeSet<PathBuf>,
    /// The directories whose failure only warns.
    pub(crate) advisory: &'a BTreeSet<PathBuf>,
    /// The directories that only template imports need. Their failure warns one time.
    pub(crate) optional: &'a BTreeSet<PathBuf>,
}

/// Update the required directories, then the advisory ones, then the optional ones. `held` loses
/// each optional watch that made room, and `refused` keeps each optional directory without one.
pub(crate) fn update(
    watcher: &mut dyn DirectoryWatch,
    batch: &Batch<'_>,
    held: &mut BTreeSet<PathBuf>,
    refused: &mut BTreeSet<PathBuf>,
    inbox: &Inbox,
) -> Result<BTreeSet<PathBuf>> {
    let before = held.clone();
    let required = |path: &PathBuf| !batch.advisory.contains(path) && !optional(batch, path);
    let mut attached = match update_first(watcher, batch, held, required) {
        Ok(paths) => paths,
        Err(partial) => return Err(partial.error),
    };
    match update_first(watcher, batch, held, |path| batch.advisory.contains(path)) {
        Ok(paths) => attached.extend(paths),
        Err(partial) => {
            attached.extend(partial.attached);
            inbox.send(Err(partial.error));
        }
    }
    let (mut add, remove) = select(batch, |path| optional(batch, path));
    add.extend(&(&before - held) - batch.remove);
    match change(watcher, &add, &remove) {
        Ok(paths) => attached.extend(paths),
        Err(partial) => {
            attached.extend(partial.attached);
            let missing = &add - &attached;
            if !missing.is_subset(refused) {
                inbox.send(Err(partial.error));
            }
            refused.extend(missing);
        }
    }
    refused.retain(|path| batch.optional.contains(path) && !attached.contains(path));
    Ok(attached)
}

/// Remove the watches of `optional` that `held` names. A failed removal keeps the others.
pub(crate) fn release(
    watcher: &mut dyn DirectoryWatch,
    optional: &BTreeSet<PathBuf>,
    held: &mut BTreeSet<PathBuf>,
) {
    let spare: BTreeSet<_> = held.intersection(optional).cloned().collect();
    let kept = match watcher.update(&BTreeSet::new(), &spare) {
        Ok(_) => BTreeSet::new(),
        Err(partial) => partial.attached,
    };
    held.retain(|path| !spare.contains(path) || kept.contains(path));
}

fn optional(batch: &Batch<'_>, path: &PathBuf) -> bool {
    batch.optional.contains(path)
}

/// The additions and the removals that `takes` accepts.
fn select(
    batch: &Batch<'_>,
    takes: impl Fn(&PathBuf) -> bool,
) -> (BTreeSet<PathBuf>, BTreeSet<PathBuf>) {
    let part =
        |paths: &BTreeSet<PathBuf>| paths.iter().filter(|path| takes(path)).cloned().collect();
    (part(batch.add), part(batch.remove))
}

/// Update the directories that `takes` accepts. When the platform has no watch left, the optional
/// ones make room for another try.
fn update_first(
    watcher: &mut dyn DirectoryWatch,
    batch: &Batch<'_>,
    held: &mut BTreeSet<PathBuf>,
    takes: impl Fn(&PathBuf) -> bool,
) -> Attachment {
    let (add, remove) = select(batch, takes);
    match change(watcher, &add, &remove) {
        Err(partial) if full(&partial.error) && !held.is_disjoint(batch.optional) => {
            release(watcher, batch.optional, held);
            change(watcher, &add, &remove)
        }
        attached => attached,
    }
}

fn change(
    watcher: &mut dyn DirectoryWatch,
    add: &BTreeSet<PathBuf>,
    remove: &BTreeSet<PathBuf>,
) -> Attachment {
    if add.is_empty() && remove.is_empty() {
        return Ok(BTreeSet::new());
    }
    watcher.update(add, remove)
}

/// Whether fewer watches can help.
fn full(error: &Error) -> bool {
    let Error::Observer { source } = error else {
        return false;
    };
    matches!(
        source.kind,
        ErrorKind::MaxFilesWatch | ErrorKind::WatchStartFailed
    )
}

#[cfg(test)]
#[path = "_tests_/native_attachment_tests.rs"]
mod native_attachment_tests;
