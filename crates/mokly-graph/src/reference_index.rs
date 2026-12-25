//! One generation parses each referenced HTML or CSS file once. Inline style texts reuse
//! the scans of a style memo that the index receives.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_css::reference_cache::{MemoryReferenceCache, ReferenceCache};
use mokly_css::syntax::Reference;

use crate::comparison_proof::ContentIdentity;
use crate::delivery_inputs::STYLE_REFERENCE_BYTES;
use crate::error::Result;
use crate::resource_edges;

/// Object-safe cache of owner-neutral reference edges. It also reads the inline style
/// scans of a style memo.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ReferenceIndexMock))]
pub trait ReferenceIndex: Send + Sync {
    /// Atomically read cached edges and the identity that actually supplied them.
    fn get_identified(&self, path: &str) -> Option<ReferenceEdges> {
        self.get(path).map(|references| ReferenceEdges {
            references,
            identity: None,
        })
    }
    /// Parse edges with the identity of their actual source read.
    fn parse_identified(
        &self,
        path: &str,
        bytes: &[u8],
        _identity: Option<ContentIdentity>,
    ) -> Result<ReferenceEdges> {
        Ok(ReferenceEdges {
            references: self.parse(path, bytes)?,
            identity: None,
        })
    }
    /// Read a previously parsed edge set without reading source bytes again.
    fn get(&self, path: &str) -> Option<Vec<ReferenceEdge>>;
    /// Parse and retain one file. Equal races reuse the first stored result.
    fn parse(&self, path: &str, bytes: &[u8]) -> Result<Vec<ReferenceEdge>>;
    /// The references of one inline style text, equal to a direct scan.
    fn style_references(&self, source: &str) -> Arc<[Reference]>;
}

/// Generation-scoped edge cache, discarded with its source and policy view.
pub struct MemoryReferenceIndex {
    edges: Mutex<BTreeMap<String, ReferenceEdges>>,
    styles: Arc<dyn ReferenceCache>,
}

/// One address that an authored file writes, with the mark of its own element.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReferenceEdge {
    /// Address as the file writes it.
    pub url: String,
    /// A speculative hint, as in `ResourceReference`. CSS writes none.
    pub speculative: bool,
}

/// Parsed edges and their exact source receipt, selected by one cache operation.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReferenceEdges {
    /// First stored reference edges, even when another parse loses a race.
    pub references: Vec<ReferenceEdge>,
    /// Identity of those edges' source; absent when their source is unknown.
    pub identity: Option<ContentIdentity>,
}

impl MemoryReferenceIndex {
    /// Create an empty index that reads inline style scans through `styles`.
    pub fn new(styles: Arc<dyn ReferenceCache>) -> Self {
        Self {
            edges: Mutex::default(),
            styles,
        }
    }
}

impl Default for MemoryReferenceIndex {
    fn default() -> Self {
        Self::new(Arc::new(MemoryReferenceCache::new(STYLE_REFERENCE_BYTES)))
    }
}

impl ReferenceIndex for MemoryReferenceIndex {
    fn get_identified(&self, path: &str) -> Option<ReferenceEdges> {
        self.edges
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .get(path)
            .cloned()
    }
    fn get(&self, path: &str) -> Option<Vec<ReferenceEdge>> {
        self.get_identified(path).map(|edges| edges.references)
    }
    fn parse(&self, path: &str, bytes: &[u8]) -> Result<Vec<ReferenceEdge>> {
        Ok(self.parse_identified(path, bytes, None)?.references)
    }
    fn parse_identified(
        &self,
        path: &str,
        bytes: &[u8],
        identity: Option<ContentIdentity>,
    ) -> Result<ReferenceEdges> {
        let mut edges = self.edges.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(first) = edges.get(path) {
            return Ok(first.clone());
        }
        let first = ReferenceEdges {
            references: resource_edges::read(path, bytes)?,
            identity,
        };
        edges.insert(path.into(), first.clone());
        Ok(first)
    }
    fn style_references(&self, source: &str) -> Arc<[Reference]> {
        self.styles.references(source)
    }
}

#[cfg(test)]
#[path = "_tests_/reference_receipt_tests.rs"]
mod reference_receipt_tests;
