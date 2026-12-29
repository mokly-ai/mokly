//! Failures of watches that Serve can miss use the existing observer warning channel.

use std::collections::BTreeSet;
use std::path::PathBuf;

use crate::backend::DirectoryWatch;
use crate::error::{Error, Result};
use crate::observer::Inbox;

/// The advisory directories that the platform refused. Each one gives one warning until it gets
/// its watch.
#[derive(Clone, Default)]
pub(crate) struct Attachment {
    refused: BTreeSet<PathBuf>,
}

impl Attachment {
    /// Add and remove the watches of the first two sets. A failure of a directory in the third
    /// set only warns. When the platform refuses a required watch, those of the third set in
    /// `held` go first, because the platform can limit their number.
    pub(crate) fn update(
        &mut self,
        watcher: &mut dyn DirectoryWatch,
        [add, remove, advisory]: [&BTreeSet<PathBuf>; 3],
        held: &mut BTreeSet<PathBuf>,
        inbox: &Inbox,
    ) -> Result<BTreeSet<PathBuf>> {
        let required_add: BTreeSet<_> = add.difference(advisory).cloned().collect();
        let required_remove: BTreeSet<_> = remove.difference(advisory).cloned().collect();
        let mut attached = if required_add.is_empty() && required_remove.is_empty() {
            BTreeSet::new()
        } else {
            match watcher.update(&required_add, &required_remove) {
                Ok(paths) => paths,
                Err(partial) => {
                    let spare: BTreeSet<_> = held.intersection(advisory).cloned().collect();
                    if spare.is_empty() {
                        return Err(partial.error);
                    }
                    let removed = watcher.update(&BTreeSet::new(), &spare);
                    held.retain(|path| !spare.contains(path));
                    let again =
                        removed.and_then(|_| watcher.update(&required_add, &required_remove));
                    self.refuse(spare, partial.error, inbox);
                    match again {
                        Ok(paths) => paths,
                        Err(partial) => return Err(partial.error),
                    }
                }
            }
        };
        let advisory_add: BTreeSet<_> = add.intersection(advisory).cloned().collect();
        let advisory_remove: BTreeSet<_> = remove.intersection(advisory).cloned().collect();
        self.refused
            .retain(|path| advisory.contains(path) && !required_add.contains(path));
        if advisory_add.is_empty() && advisory_remove.is_empty() {
            return Ok(attached);
        }
        match watcher.update(&advisory_add, &advisory_remove) {
            Ok(paths) => attached.extend(paths),
            Err(partial) => {
                attached.extend(partial.attached);
                let missing = advisory_add.difference(&attached).cloned().collect();
                self.refuse(missing, partial.error, inbox);
            }
        }
        self.refused.retain(|path| !attached.contains(path));
        Ok(attached)
    }

    fn refuse(&mut self, missing: BTreeSet<PathBuf>, error: Error, inbox: &Inbox) {
        if !missing.is_subset(&self.refused) {
            inbox.send(Err(error));
        }
        self.refused.extend(missing);
    }
}

#[cfg(test)]
#[path = "_tests_/native_attachment_tests.rs"]
mod native_attachment_tests;
