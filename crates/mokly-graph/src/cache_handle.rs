//! Access to the one render cache from one catalogue side.

use std::sync::Arc;

use crate::base_files::{self, BaseFiles, LoadProof};
use crate::cache::{Artifact, RenderCache};
use crate::key::NodeKey;

/// A generation's access to the command's bounded render cache.
#[derive(Clone)]
pub struct RenderCacheHandle {
    cache: Arc<dyn RenderCache>,
    base: Option<Arc<BaseFiles>>,
}

/// A document read carries its origin through validation before retention.
pub(crate) struct RenderRead {
    pub(crate) artifact: Arc<Artifact>,
    pub(crate) origin: RenderOrigin,
}

#[derive(Clone, Copy)]
pub(crate) enum RenderOrigin {
    Local,
    HeadCache,
    HeadSlot,
}

impl RenderRead {
    pub(crate) fn local(artifact: Arc<Artifact>) -> Self {
        Self {
            artifact,
            origin: RenderOrigin::Local,
        }
    }
}

impl RenderCacheHandle {
    /// Use the ordinary cache entries of a head.
    pub fn new(cache: Arc<dyn RenderCache>) -> Self {
        Self { cache, base: None }
    }

    /// Reuse the head renders that `files` prove, and keep separate entries for base renders.
    pub fn for_base(&self, files: Arc<BaseFiles>) -> Self {
        Self {
            cache: self.cache.clone(),
            base: Some(files),
        }
    }

    pub(crate) fn is_base(&self) -> bool {
        self.base.is_some()
    }

    pub(crate) fn get(&self, key: &NodeKey) -> Option<Arc<Artifact>> {
        self.read(key, None).ok().map(|read| read.artifact)
    }

    /// Select the render of this side. A base takes a head render only when its own files equal
    /// each repository file that the render loaded. A miss gives a head render that loaded a file
    /// which the base lacks.
    pub(crate) fn read(
        &self,
        key: &NodeKey,
        held_head: Option<&Arc<Artifact>>,
    ) -> Result<RenderRead, Option<Arc<Artifact>>> {
        let plain = self.cache.get(key);
        let Some(base) = &self.base else {
            return plain.map(RenderRead::local).ok_or(None);
        };
        let cached = plain.map(|artifact| (artifact, RenderOrigin::HeadCache));
        let held = held_head.map(|artifact| (artifact.clone(), RenderOrigin::HeadSlot));
        let mut unproved = None;
        for (artifact, origin) in cached.into_iter().chain(held) {
            match base.prove(&artifact) {
                LoadProof::Equal => return Ok(RenderRead { artifact, origin }),
                LoadProof::Absent => unproved = Some(artifact),
                LoadProof::Changed => {}
            }
        }
        let own = self.cache.get(&base.entry(key));
        own.map(RenderRead::local).ok_or(unproved)
    }

    pub(crate) fn retain(&self, key: &NodeKey, read: &RenderRead) {
        if matches!(read.origin, RenderOrigin::Local) {
            self.insert(key.clone(), read.artifact.clone());
        }
    }

    pub(crate) fn insert(&self, key: NodeKey, artifact: Arc<Artifact>) {
        let entry = self.own_entry(&key).unwrap_or(key);
        self.cache.insert(entry, artifact);
    }

    /// The name of this side's own render of a key in the render store.
    pub(crate) fn entry_key(&self, key: &NodeKey) -> NodeKey {
        match self.base {
            Some(_) => base_files::stored_entry(key),
            None => key.clone(),
        }
    }

    pub(crate) fn contains(&self, key: &NodeKey) -> bool {
        let own = self.own_entry(key);
        self.cache.contains(key) || own.is_some_and(|own| self.cache.contains(&own))
    }

    fn own_entry(&self, key: &NodeKey) -> Option<NodeKey> {
        self.base.as_ref().map(|base| base.entry(key))
    }

    pub(crate) fn stylesheet(&self, output_key: &NodeKey) -> Option<Arc<Artifact>> {
        self.cache.get(output_key)
    }

    pub(crate) fn insert_stylesheet(&self, output_key: NodeKey, artifact: Arc<Artifact>) {
        self.cache.insert(output_key, artifact);
    }
}

#[cfg(test)]
#[path = "_tests_/build_cache_tests.rs"]
mod build_cache_tests;

#[cfg(test)]
#[path = "_tests_/repository_load_tests.rs"]
pub(crate) mod repository_load_tests;
