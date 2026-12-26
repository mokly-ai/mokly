//! Stylesheets that share a lookup directory agree on one list of its files for each build.
//!
//! The sidecar settles the list for one request. A PostCSS plugin can also write a new file into
//! the directory in each request, so the lists of two requests never agree with the disk
//! together. The rule of one request then holds for the build.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_css::error::Result;

use crate::input_stamp::{InputStamp, membership};
use crate::stylesheet_cache::{CachedStylesheets, lock};
use crate::stylesheet_record::Record;

/// The file names of a directory, or none when no list of them holds.
type Names = Option<BTreeSet<PathBuf>>;

impl CachedStylesheets {
    /// Compare each directory that two transforms of this build list with the disk. When it
    /// changed, each record keeps its own list, so the next build compiles the stale ones again.
    /// When it also changed during the last such build, every record takes the names on the disk,
    /// and no rebuild follows.
    pub(super) fn settle_directories(&self) -> Result<BTreeMap<String, BTreeSet<String>>> {
        let compiled = std::mem::take(&mut *lock(&self.compiled));
        let Some(tree) = &self.current_tree else {
            return Ok(BTreeMap::new());
        };
        let records = lock(&self.local).records();
        let mut lists: BTreeMap<&Path, Vec<&Names>> = records
            .iter()
            .filter(|(key, _)| compiled.contains(key))
            .flat_map(|(_, record)| record.stamp.memberships.keys())
            .map(|path| (path.as_path(), Vec::new()))
            .collect();
        if lists.is_empty() {
            return Ok(BTreeMap::new());
        }
        for (path, names) in records
            .iter()
            .flat_map(|(_, record)| &record.stamp.memberships)
        {
            if let Some(lists) = lists.get_mut(path.as_path()) {
                lists.push(names);
            }
        }
        let current: BTreeMap<_, _> = lists
            .iter()
            .filter(|(_, lists)| lists.len() > 1 || lists.contains(&&None))
            .map(|(path, _)| (*path, membership(tree.as_ref(), path)))
            .collect();
        let mut settled = BTreeMap::new();
        let mut watched = BTreeMap::new();
        {
            let mut shared = lock(&self.shared);
            for (path, lists) in lists {
                let changed = current.get(path).and_then(|current| {
                    let stale = lists.into_iter().find(|names| *names != current)?;
                    Some((stale, current))
                });
                let Some((stale, current)) = changed else {
                    shared.changed_directories.remove(path);
                    continue;
                };
                if shared.changed_directories.insert(path.into()) {
                    watched.insert(path.to_owned(), stale.clone());
                } else {
                    watched.insert(path.to_owned(), current.clone());
                    settled.insert(path, current);
                }
            }
        }
        for (key, record) in &records {
            self.replace_names(key, record, &settled);
        }
        if watched.is_empty() {
            return Ok(BTreeMap::new());
        }
        let watched = InputStamp {
            memberships: watched,
            ..InputStamp::default()
        };
        let directories = watched.directory_names(&self.root);
        Ok(self.inner.watch_directories(directories)?.directories)
    }

    /// Give the stored record of `key` the settled names of its directories.
    fn replace_names(&self, key: &str, record: &Arc<Record>, settled: &BTreeMap<&Path, &Names>) {
        let old: Vec<_> = settled
            .iter()
            .filter(|(path, names)| {
                let kept = record.stamp.memberships.get(**path);
                kept.is_some_and(|kept| kept != **names)
            })
            .collect();
        if old.is_empty() {
            return;
        }
        let mut replaced = record.as_ref().clone();
        replaced.bytes -= replaced.stamp.retained_bytes();
        for (path, names) in old {
            let names = (*names).clone();
            replaced.stamp.memberships.insert(path.to_path_buf(), names);
        }
        replaced.bytes += replaced.stamp.retained_bytes();
        let replaced = Arc::new(replaced);
        let mut shared = lock(&self.shared);
        if shared
            .record(key)
            .is_some_and(|held| Arc::ptr_eq(&held, record))
        {
            shared.insert(key.into(), replaced.clone());
        }
        lock(&self.local).insert(key.into(), replaced);
    }
}
