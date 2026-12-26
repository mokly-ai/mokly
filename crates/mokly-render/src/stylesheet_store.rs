//! A byte-bounded store of stylesheet records, their context entries, and the reasons for the
//! keys whose records it could not keep.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::Arc;

use mokly_model::material::digest;

use crate::stylesheet_record::{ContextEvidence, Record};

/// Why the cache could not serve a stylesheet: the `cache` field of its `css.bundle` span.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum Miss {
    /// No record for the key exists.
    NoRecord,
    /// The byte bound removed the record or kept it out.
    Evicted,
    /// An input of the record changed.
    StampMismatch,
    /// The read evidence of the earlier bundle disagreed, so its record stayed in its attempt.
    InconsistentEvidence,
}

enum Charge<'a> {
    Record {
        key: &'a String,
        record: &'a Record,
    },
    Context(&'a ContextEvidence),
    Miss(&'a String),
    Rebuilt {
        directory: &'a PathBuf,
        digests: &'a BTreeSet<String>,
    },
}

impl Miss {
    pub(crate) fn as_str(self) -> &'static str {
        match self {
            Self::NoRecord => "no-record",
            Self::Evicted => "evicted",
            Self::StampMismatch => "stamp-mismatch",
            Self::InconsistentEvidence => "inconsistent-evidence",
        }
    }
}

pub(crate) struct StylesheetCache {
    records: BTreeMap<String, Arc<Record>>,
    /// The distinct context entries of the records. The store charges each entry once.
    contexts: Vec<Arc<ContextEvidence>>,
    misses: BTreeMap<String, Miss>,
    /// The key digests of the stylesheets that compile again because one of their shared lookup
    /// directories changed during a build, by directory.
    pub(crate) rebuilt: BTreeMap<PathBuf, BTreeSet<String>>,
    limit: usize,
    /// A lost record prevents early context retirement for the rest of this store's lifetime.
    dropped: bool,
}

impl Default for StylesheetCache {
    fn default() -> Self {
        Self::new(64 * 1024 * 1024)
    }
}

impl StylesheetCache {
    pub(crate) fn new(limit: usize) -> Self {
        Self {
            records: BTreeMap::new(),
            contexts: Vec::new(),
            misses: BTreeMap::new(),
            rebuilt: BTreeMap::new(),
            limit,
            dropped: false,
        }
    }

    pub(crate) fn empty_peer(&self) -> Self {
        Self::new(self.limit)
    }

    /// The byte limit of this store and its empty peers.
    pub(super) fn limit(&self) -> usize {
        self.limit
    }

    /// Every inserted record remains available to this attempt.
    pub(crate) fn kept_every_record(&self) -> bool {
        !self.dropped
    }

    /// An empty store has no records, context entries, or remembered miss reasons.
    pub(crate) fn is_empty(&self) -> bool {
        self.records.is_empty() && self.contexts.is_empty() && self.misses.is_empty()
    }

    pub(crate) fn record(&self, key: &str) -> Option<Arc<Record>> {
        self.records.get(key).cloned()
    }

    pub(crate) fn records(&self) -> Vec<(String, Arc<Record>)> {
        self.records
            .iter()
            .map(|(key, record)| (key.clone(), record.clone()))
            .collect()
    }

    /// Retained PostCSS roots with this attempt's complete stylesheet settings.
    pub(crate) fn postcss_keys(&self, settings: &str) -> Vec<String> {
        let prefix = format!("{settings}:");
        self.records
            .iter()
            .filter(|(key, record)| key.starts_with(&prefix) && record.context.is_some())
            .map(|(key, _)| key.clone())
            .collect()
    }

    /// A stored context entry with this evidence digest.
    pub(crate) fn context(&self, digest: &str) -> Option<Arc<ContextEvidence>> {
        self.contexts
            .iter()
            .find(|context| context.digest == digest)
            .cloned()
    }

    pub(crate) fn contexts(&self) -> Vec<Arc<ContextEvidence>> {
        self.contexts.clone()
    }

    /// The reason that a lookup of `key` without a record reports.
    pub(crate) fn miss(&self, key: &str) -> Miss {
        self.misses
            .get(&digest(key.as_bytes()))
            .copied()
            .unwrap_or(Miss::NoRecord)
    }

    /// Remember that the record of `key` stayed in its attempt.
    pub(crate) fn reject(&mut self, key: String) {
        self.dropped |= self.records.remove(&key).is_some();
        self.prune();
        self.misses
            .insert(digest(key.as_bytes()), Miss::InconsistentEvidence);
        self.trim_misses();
    }

    pub(crate) fn insert(&mut self, key: String, record: Arc<Record>) {
        self.records.remove(&key);
        let miss_key = digest(key.as_bytes());
        self.misses.remove(&miss_key);
        self.prune();
        let alone = Self::charge(Charge::Record {
            key: &key,
            record: &record,
        }) + record
            .context
            .as_ref()
            .map_or(0, |context| self.context_chain_charge(context, false));
        if alone > self.limit {
            self.dropped = true;
            self.misses.insert(miss_key, Miss::Evicted);
        } else {
            if self.retained() + self.record_charge(&key, &record) > self.limit {
                self.evict();
            }
            if let Some(context) = &record.context {
                self.retain_chain(context);
            }
            self.records.insert(key, record);
        }
        self.trim_misses();
    }

    /// The bytes that a record adds: its key, itself, and its context entry when not yet held.
    /// A record also fits after an eviction, because `insert` checks it with its entry first.
    fn record_charge(&self, key: &String, record: &Record) -> usize {
        Self::charge(Charge::Record { key, record })
            + record
                .context
                .as_ref()
                .map_or(0, |context| self.context_chain_charge(context, true))
    }

    fn charge(owner: Charge<'_>) -> usize {
        match owner {
            Charge::Record { key, record } => size_of::<String>() + key.capacity() + record.bytes,
            Charge::Context(context) => context.bytes,
            Charge::Miss(key) => size_of::<(String, Miss)>() + key.capacity(),
            Charge::Rebuilt { directory, digests } => {
                let digests = digests
                    .iter()
                    .map(|key| size_of::<String>() + key.capacity());
                size_of::<(PathBuf, BTreeSet<String>)>()
                    + directory.capacity()
                    + digests.sum::<usize>()
            }
        }
    }

    fn holds(&self, context: &Arc<ContextEvidence>) -> bool {
        self.contexts.iter().any(|held| Arc::ptr_eq(held, context))
    }

    fn context_chain_charge(&self, context: &Arc<ContextEvidence>, skip_held: bool) -> usize {
        ContextEvidence::chain_arcs(context)
            .into_iter()
            .filter(|entry| !skip_held || !self.holds(entry))
            .map(|entry| Self::charge(Charge::Context(entry.as_ref())))
            .sum()
    }

    fn retain_chain(&mut self, context: &Arc<ContextEvidence>) {
        for entry in ContextEvidence::chain_arcs(context) {
            if !self.holds(&entry) {
                self.contexts.push(entry);
            }
        }
    }

    /// Remove every record and context entry, and remember the removed keys.
    fn evict(&mut self) {
        self.dropped = true;
        let removed = std::mem::take(&mut self.records);
        self.contexts.clear();
        self.rebuilt.clear();
        self.misses.extend(
            removed
                .into_keys()
                .map(|key| (digest(key.as_bytes()), Miss::Evicted)),
        );
    }

    /// Drop the context entries that no record uses.
    fn prune(&mut self) {
        let records = &self.records;
        self.contexts.retain(|context| {
            records.values().any(|record| {
                record.context.as_ref().is_some_and(|used| {
                    used.entries()
                        .any(|entry| std::ptr::eq(entry, context.as_ref()))
                })
            })
        });
    }

    /// Forget every miss reason when the reasons no longer fit beside the records.
    fn trim_misses(&mut self) {
        if self.retained() > self.limit {
            self.misses.clear();
        }
    }

    /// Forget the rebuilt stylesheets when they do not fit beside the records.
    pub(crate) fn trim_rebuilt(&mut self) {
        self.trim_misses();
        if self.retained() > self.limit {
            self.rebuilt.clear();
        }
    }

    fn retained(&self) -> usize {
        let records: usize = self
            .records
            .iter()
            .map(|(key, record)| Self::charge(Charge::Record { key, record }))
            .sum();
        let contexts: usize = self
            .contexts
            .iter()
            .map(|context| Self::charge(Charge::Context(context)))
            .sum();
        let misses: usize = self
            .misses
            .keys()
            .map(|key| Self::charge(Charge::Miss(key)))
            .sum();
        let rebuilt: usize = self
            .rebuilt
            .iter()
            .map(|(directory, digests)| Self::charge(Charge::Rebuilt { directory, digests }))
            .sum();
        records + contexts + misses + rebuilt
    }
}

#[cfg(test)]
#[path = "_tests_/stylesheet_store_tests.rs"]
mod stylesheet_store_tests;
