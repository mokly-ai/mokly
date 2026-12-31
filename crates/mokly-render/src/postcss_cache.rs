//! A byte-accounted cache shares generation scans and bounded processor results.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::mpsc::{self, Receiver, Sender};

use mokly_css::types::ProcessedCss;
use mokly_model::material::digest;
use mokly_sidecar::methods::ProcessCss;
use mokly_sidecar::postcss_evidence::Evidence;
use mokly_sidecar::results::{Css, Dependency};

use crate::error::{InternalError, Result};
use crate::postcss_scan::Scan;

#[derive(Clone)]
pub(crate) struct CssRecord {
    pub(crate) text: String,
    /// Each root that used the result holds this too, also after the cache dropped the record.
    pub(crate) evidence: Arc<CssEvidence>,
    pub(crate) processed: Option<ProcessedCss>,
}

/// What a plugin result says about its inputs, without its CSS.
pub(crate) struct CssEvidence {
    pub(crate) dependencies: Vec<Dependency>,
    pub(crate) read_evidence: Evidence,
    /// The charge of this value for each owner that bounds its memory.
    pub(crate) retained_bytes: usize,
}

pub(crate) struct CssCache {
    pub(crate) releases: Sender<String>,
    pub(crate) released: Receiver<String>,
    pub(crate) records: BTreeMap<String, CssRecord>,
    pub(crate) scans: BTreeMap<String, Scan>,
    pub(crate) limit: usize,
    /// Running charge of `records`, so a change costs one record's size, not the whole cache.
    pub(crate) record_bytes: usize,
}

impl Default for CssCache {
    fn default() -> Self {
        let (releases, released) = mpsc::channel();
        Self {
            releases,
            released,
            records: BTreeMap::new(),
            scans: BTreeMap::new(),
            limit: 64 * 1024 * 1024,
            record_bytes: 0,
        }
    }
}

impl CssCache {
    pub(crate) fn purge(&mut self) {
        for id in self.released.try_iter() {
            self.scans.remove(&id);
            let prefix = format!("{id}:");
            let mut removed = 0;
            self.records.retain(|key, record| {
                let keep = !key.starts_with(&prefix);
                if !keep {
                    removed += key.capacity() + record.retained_bytes();
                }
                keep
            });
            self.record_bytes = self.record_bytes.saturating_sub(removed);
        }
    }

    pub(crate) fn trim(&mut self) {
        self.purge();
        if self.retained_bytes() > self.limit {
            self.clear();
        }
    }

    pub(crate) fn insert(&mut self, key: String, record: CssRecord) {
        self.purge();
        if let Some((previous, replaced)) = self.records.remove_entry(&key) {
            self.record_bytes = self
                .record_bytes
                .saturating_sub(previous.capacity() + replaced.retained_bytes());
        }
        let size = key.capacity() + record.retained_bytes();
        if self.retained_bytes() + size > self.limit {
            self.clear();
        }
        if size <= self.limit {
            self.records.insert(key, record);
            self.record_bytes += size;
        }
        tracing::trace!(
            retained_bytes = self.retained_bytes(),
            limit = self.limit,
            "PostCSS cache retention"
        );
    }

    pub(crate) fn retained_bytes(&self) -> usize {
        self.record_bytes
            + self
                .scans
                .iter()
                .map(|(key, scan)| key.capacity() + scan.retained_bytes())
                .sum::<usize>()
    }

    fn clear(&mut self) {
        self.records.clear();
        self.scans.clear();
        self.record_bytes = 0;
    }
}

impl From<Css> for CssRecord {
    fn from(result: Css) -> Self {
        Self {
            text: result.text,
            evidence: Arc::new(CssEvidence::new(result.dependencies, result.read_evidence)),
            processed: None,
        }
    }
}

impl CssEvidence {
    fn new(dependencies: Vec<Dependency>, read_evidence: Evidence) -> Self {
        let retained_bytes = size_of::<Self>()
            + read_evidence.retained_bytes()
            + dependencies.capacity() * size_of::<Dependency>()
            + dependencies
                .iter()
                .map(|value| {
                    value.path.capacity()
                        + value.plugin.as_ref().map_or(0, String::capacity)
                        + value.glob.as_ref().map_or(0, String::capacity)
                })
                .sum::<usize>();
        Self {
            dependencies,
            read_evidence,
            retained_bytes,
        }
    }
}

impl CssRecord {
    fn retained_bytes(&self) -> usize {
        let result = self.text.capacity() + self.evidence.retained_bytes;
        let processed = self.processed.as_ref().map_or(0, |value| {
            value.read_evidence.retained_bytes()
                + value.text.capacity()
                + value
                    .inputs
                    .iter()
                    .map(|(path, digest)| {
                        path.capacity() + digest.capacity() + size_of::<(String, String)>()
                    })
                    .sum::<usize>()
                + value
                    .plugin_inputs
                    .iter()
                    .map(|(path, origin)| {
                        path.capacity()
                            + origin.plugin.capacity()
                            + origin.stylesheet.capacity()
                            + size_of::<(String, mokly_css::dependencies::PluginInput)>()
                    })
                    .sum::<usize>()
                + value.directories.capacity()
                    * size_of::<mokly_css::dependencies::DirectoryDependency>()
                + value
                    .directories
                    .iter()
                    .map(|directory| {
                        directory.path.capacity()
                            + directory.glob.capacity()
                            + directory.origin.plugin.capacity()
                            + directory.origin.stylesheet.capacity()
                    })
                    .sum::<usize>()
        });
        size_of::<Self>() + result + processed
    }
}

/// The key of the result and of the failure memo of one sidecar request: its context,
/// which `CssCache::purge` matches as the prefix, and a digest of the whole request.
/// Each field that the sidecar reads, the PostCSS module included, then keys the result.
pub(crate) fn result_key(request: &ProcessCss) -> Result<String> {
    match serde_json::to_vec(request) {
        Ok(bytes) => Ok(format!("{}:{}", request.context, digest(&bytes))),
        Err(source) => Err(InternalError::Json { source }.into()),
    }
}

#[cfg(test)]
#[path = "_tests_/postcss_cache_charge_tests.rs"]
mod postcss_cache_charge_tests;
