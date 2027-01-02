//! Serial and batched compilations use identical record creation and delivery.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_css::error::{CssError, InternalError, Result};
use mokly_css::types::{Bundle, StylesheetRoot};
use mokly_source_interface::read_evidence::ReadEvidence;

use crate::stylesheet_cache::{CachedStylesheets, lock};
use crate::stylesheet_compiler::Compilation;
use crate::stylesheet_record::{ContextEvidence, Record};
use crate::stylesheet_store::StylesheetCache;

impl CachedStylesheets {
    /// Keep the formatted key's allocation for the local store and clone it for sharing.
    pub(super) fn key(&self, root: &StylesheetRoot) -> String {
        format!("{}:{root:?}", self.settings)
    }

    /// An existing guard belongs only to the plain-CSS batch, which has no context evidence.
    pub(super) fn commit(
        &self,
        key: String,
        compilation: Compilation,
        shared: Option<&mut StylesheetCache>,
    ) -> Result<Bundle> {
        lock(&self.closure_compilations).take(&key);
        lock(&self.compiled).insert(key.clone());
        let record = Arc::new(Record::new(
            self.tree.as_ref(),
            &self.root,
            compilation,
            |digest, evidence| self.context(digest, evidence),
        ));
        let shared_key = key.clone();
        match shared {
            Some(shared) => insert(shared, shared_key, &record),
            None => insert(&mut lock(&self.shared), shared_key, &record),
        }
        lock(&self.local).insert(key, record.clone());
        self.deliver(&record)
    }

    /// Replay a record's observations into this attempt's tree. Context evidence replays once.
    pub(super) fn deliver(&self, record: &Record) -> Result<Bundle> {
        self.observe(record.evidence())?;
        self.observe(record.core_evidence())?;
        if let Some(context) = &record.context {
            for entry in ContextEvidence::chain_arcs(context) {
                let mut replayed = lock(&self.replayed);
                if !replayed.contains(&entry.digest) {
                    self.observe(&entry.evidence)?;
                    replayed.insert(entry.digest.clone());
                }
            }
        }
        let mut bundle = record.complete();
        let mut folders = BTreeSet::new();
        if let Some(env) = &self.vite_env {
            env.deliver(&record.stamp, &mut bundle)?;
            folders = env.folders(&self.root, &record.stamp);
        }
        bundle
            .resolution_files
            .extend(bundle.read_evidence.absent.iter().cloned());
        self.inner.limit_places(&record.stamp.limited())?;
        let watched = self.inner.watch_files(&bundle.resolution_files)?;
        bundle.resolution_files = watched.files;
        bundle.resolution_roots = watched.dependency_roots;
        if !folders.is_empty() {
            let watched = self.inner.watch_folders(&folders)?;
            bundle.resolution_files.extend(watched.files);
            bundle.resolution_roots.extend(watched.dependency_roots);
        }
        let directories = record.stamp.directory_names(&self.root);
        if !directories.is_empty() {
            let watched = self.inner.watch_directories(directories)?;
            bundle.resolution_directories = watched.directories;
            bundle.resolution_roots.extend(watched.dependency_roots);
        }
        Ok(bundle)
    }

    fn observe(&self, evidence: &ReadEvidence) -> Result<()> {
        for (path, versions) in &evidence.inputs {
            if let Err(source) = self.tree.observe_inputs(&self.root.join(path), versions) {
                return Err(CssError::Internal(InternalError::Provider {
                    source: Box::new(source),
                }));
            }
        }
        Ok(())
    }
}

fn insert(shared: &mut StylesheetCache, key: String, record: &Arc<Record>) {
    if record.shareable() {
        shared.insert(key, record.clone());
    } else {
        shared.reject(key);
    }
}
