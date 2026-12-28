//! Stylesheets that share a lookup directory agree on one list of its files for each build.
//!
//! The sidecar settles the list for one request. A PostCSS plugin can also write a new file into
//! the directory in each request, so the lists of two requests never agree with the disk
//! together. The rule of one request then holds for the build.

use std::cell::LazyCell;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_css::error::Result;
use mokly_model::material::digest;

use crate::input_stamp::{InputStamp, membership};
use crate::stylesheet_cache::{CachedStylesheets, lock};
use crate::stylesheet_record::Record;

/// The file names of a directory, or none when no list of them holds.
type Names = Option<BTreeSet<PathBuf>>;

impl CachedStylesheets {
    /// Compare each directory that two transforms of this build list with the disk. When it
    /// changed, each record keeps its own list, so the next build compiles the stale ones again.
    /// When each stale stylesheet already had such a build, every record takes the names on the
    /// disk, and no rebuild follows. A build that leaves the directory unchanged ends this rule
    /// for the changes before it.
    pub(super) fn settle_directories(&self) -> Result<BTreeMap<String, BTreeSet<String>>> {
        let compiled = std::mem::take(&mut *lock(&self.compiled));
        let Some(tree) = &self.current_tree else {
            return Ok(BTreeMap::new());
        };
        let records = lock(&self.local).records();
        let mut lists: BTreeMap<&Path, BTreeMap<&String, &Names>> = BTreeMap::new();
        for (key, record) in &records {
            for (path, names) in &record.stamp.memberships {
                lists.entry(path).or_default().insert(key, names);
            }
        }
        let digests = LazyCell::new(|| {
            let digest = |(key, _): &(String, _)| (key.clone(), digest(key.as_bytes()));
            records.iter().map(digest).collect::<BTreeMap<_, _>>()
        });
        let mut shared = lock(&self.shared);
        shared.rebuilt.retain(|path, rebuilt| {
            let lists = lists.get(path.as_path()).into_iter().flatten();
            let listed: BTreeSet<_> = lists.map(|(key, _)| &digests[*key]).collect();
            rebuilt.retain(|key| listed.contains(key));
            !rebuilt.is_empty()
        });
        lists.retain(|_, lists| lists.keys().any(|key| compiled.contains(*key)));
        let current: BTreeMap<_, _> = lists
            .iter()
            .filter(|(_, lists)| lists.len() > 1 || lists.values().any(|names| names.is_none()))
            .map(|(path, _)| (*path, membership(tree.as_ref(), path)))
            .collect();
        let mut settled = BTreeMap::new();
        let mut watched = BTreeMap::new();
        for (path, lists) in lists {
            let Some(current) = current.get(path) else {
                continue;
            };
            let stale: BTreeMap<_, _> = lists
                .into_iter()
                .filter(|(_, names)| *names != current)
                .collect();
            let Some(names) = stale.values().next() else {
                shared.rebuilt.remove(path);
                continue;
            };
            let rebuilt = shared.rebuilt.entry(path.into()).or_default();
            if stale.keys().all(|key| rebuilt.contains(&digests[*key])) {
                watched.insert(path.to_owned(), current.clone());
                settled.insert(path, current);
            } else {
                watched.insert(path.to_owned(), (*names).clone());
                rebuilt.extend(stale.into_keys().map(|key| digests[key].clone()));
            }
        }
        shared.trim_rebuilt();
        drop(shared);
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
