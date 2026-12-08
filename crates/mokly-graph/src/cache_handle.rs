//! Access to the one render cache from one catalogue side.

use std::sync::Arc;

use crate::cache::{Artifact, RenderCache};
use crate::key::NodeKey;

/// A generation's access to the command's bounded render cache.
#[derive(Clone)]
pub struct RenderCacheHandle {
    cache: Arc<dyn RenderCache>,
    build_base: bool,
}

/// A document read carries its origin through validation before retention.
pub(crate) struct RenderRead {
    pub(crate) artifact: Arc<Artifact>,
    pub(crate) origin: RenderOrigin,
}

#[derive(Clone, Copy)]
pub(crate) enum RenderOrigin {
    Local,
    /// This read composed the document. The cache retains it as a local read.
    Composed,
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

    pub(crate) fn composed(artifact: Arc<Artifact>) -> Self {
        Self {
            artifact,
            origin: RenderOrigin::Composed,
        }
    }

    pub(crate) fn is_composed(&self) -> bool {
        matches!(self.origin, RenderOrigin::Composed)
    }
}

impl RenderCacheHandle {
    /// Use ordinary cache entries for the head or a generation of Serve.
    pub fn new(cache: Arc<dyn RenderCache>) -> Self {
        Self {
            cache,
            build_base: false,
        }
    }

    /// Reuse head renders and keep separate entries for builds' base renders.
    pub fn for_build_base(&self) -> Self {
        Self {
            cache: self.cache.clone(),
            build_base: true,
        }
    }

    pub(crate) fn get(&self, key: &NodeKey) -> Option<Arc<Artifact>> {
        self.read(key, None).map(|read| read.artifact)
    }

    pub(crate) fn read(
        &self,
        key: &NodeKey,
        held_head: Option<&Arc<Artifact>>,
    ) -> Option<RenderRead> {
        let plain = self.cache.get(key);
        if !self.build_base {
            return plain.map(RenderRead::local);
        }
        if let Some(artifact) = plain {
            return Some(RenderRead {
                artifact,
                origin: RenderOrigin::HeadCache,
            });
        }
        if let Some(artifact) = held_head {
            return Some(RenderRead {
                artifact: artifact.clone(),
                origin: RenderOrigin::HeadSlot,
            });
        }
        self.cache.get(&base_key(key)).map(RenderRead::local)
    }

    pub(crate) fn retain(&self, key: &NodeKey, read: &RenderRead) {
        if matches!(read.origin, RenderOrigin::Local | RenderOrigin::Composed) {
            self.insert(key.clone(), read.artifact.clone());
        }
    }

    pub(crate) fn insert(&self, key: NodeKey, artifact: Arc<Artifact>) {
        let key = if self.build_base { base_key(&key) } else { key };
        self.cache.insert(key, artifact);
    }

    pub(crate) fn contains(&self, key: &NodeKey) -> bool {
        self.cache.contains(key) || self.build_base && self.cache.contains(&base_key(key))
    }

    pub(crate) fn stylesheet(&self, output_key: &NodeKey) -> Option<Arc<Artifact>> {
        self.cache.get(output_key)
    }

    pub(crate) fn insert_stylesheet(&self, output_key: NodeKey, artifact: Arc<Artifact>) {
        self.cache.insert(output_key, artifact);
    }
}

/// The marker cannot occur in an ordinary hexadecimal key.
fn base_key(key: &NodeKey) -> NodeKey {
    NodeKey(format!("base:{}", key.0))
}

#[cfg(test)]
#[path = "_tests_/build_cache_tests.rs"]
mod build_cache_tests;
