//! Per-comparison resource facts and bounded bytes, shared by moves and every view.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_css::parsed_cache::{ParsedCssCache, ParsedSheet};
use mokly_css::rules::RuleDiff;
use mokly_css::syntax;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGeneration;
use mokly_graph::urls::local_target;
use mokly_model::material::digest;
use mokly_model::review_affected::ReviewSide;

use crate::comparison_error::CompareResult;
use crate::error::Result;
use crate::resource_memo_state::{MemoState, PairKey};

/// Operation counts and retained-byte charges, independent of elapsed time.
#[derive(Clone, Copy, Debug, Default)]
pub struct ResourceWork {
    /// Generation resource byte reads and digest requests.
    pub reads: usize,
    /// Returned resource bytes; streamed digest input is not retained or counted here.
    pub read_bytes: usize,
    /// Actual byte comparisons of a route pair.
    pub comparisons: usize,
    /// Actual stylesheet diffs.
    pub diffs: usize,
    /// Peak charged resource-byte cache size.
    pub retained_bytes: usize,
    /// Peak charged stylesheet-diff cache size.
    pub retained_diff_bytes: usize,
}

#[derive(Clone, Default)]
pub(crate) struct ResourceFact {
    pub(crate) unavailable: bool,
    pub(crate) digest: Option<String>,
    pub(crate) imports: Vec<String>,
    pub(crate) unresolved_import: bool,
    pub(crate) references: Vec<String>,
}

#[cfg_attr(test, unimock::unimock(api = [MemoFactMock, MemoReadMock, MemoFingerprintMock, MemoEqualMock, MemoDiffMock, MemoInlineDiffMock, MemoOwnedDiffMock, MemoWorkMock, MemoParseMock]))]
pub(crate) trait ResourceMemo: Send + Sync {
    fn fact(&self, side: ReviewSide, route: &str) -> Result<ResourceFact>;
    fn read(&self, side: ReviewSide, route: &str) -> Result<Option<Arc<[u8]>>>;
    fn fingerprint(
        &self,
        side: ReviewSide,
        route: &str,
        aliases: &BTreeMap<String, String>,
    ) -> Result<Option<String>>;
    fn equal(&self, before: &str, after: &str, aliases: &BTreeMap<String, String>) -> Result<bool>;
    fn diff(
        &self,
        before: &str,
        after: &str,
        aliases: &BTreeMap<String, String>,
    ) -> Result<Arc<RuleDiff>>;
    fn inline_diff(&self, before: &[u8], after: &[u8]) -> Result<Arc<RuleDiff>>;
    fn owned_diff(&self, before: &[u8], after: &[u8]) -> Result<Arc<RuleDiff>>;
    fn work(&self) -> ResourceWork;
    fn parse(&self, source: &[u8]) -> Arc<ParsedSheet>;
}

pub(crate) struct Memo {
    pub(crate) before: Arc<dyn RenderGeneration>,
    pub(crate) after: Arc<dyn RenderGeneration>,
    pub(crate) css: Arc<dyn ParsedCssCache>,
    pub(crate) state: Mutex<MemoState>,
}

impl Memo {
    pub(crate) fn new(
        before: Arc<dyn RenderGeneration>,
        after: Arc<dyn RenderGeneration>,
        css: Arc<dyn ParsedCssCache>,
        bound: usize,
    ) -> Self {
        Self {
            before,
            after,
            css,
            state: Mutex::new(MemoState::new(bound)),
        }
    }
}

impl ResourceMemo for Memo {
    fn fact(&self, side: ReviewSide, route: &str) -> Result<ResourceFact> {
        if let Some(fact) = self
            .state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .facts
            .get(&(side, route.into()))
            .cloned()
        {
            return Ok(fact);
        }
        if !route.ends_with(".css") {
            let generation = if side == ReviewSide::Before {
                &self.before
            } else {
                &self.after
            };
            let (digest, unavailable) = match generation.resource_digest(route) {
                Err(GraphError::ResourceUnavailable { .. }) => (None, true),
                other => (other.compare()?, false),
            };
            let fact = ResourceFact {
                unavailable,
                digest,
                ..ResourceFact::default()
            };
            let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
            state.work.reads += 1;
            state.facts.insert((side, route.into()), fact.clone());
            return Ok(fact);
        }
        self.read(side, route)?;
        Ok(self
            .state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .facts
            .get(&(side, route.into()))
            .cloned()
            .expect("reading a resource inserts its fact, and facts are never evicted"))
    }

    fn read(&self, side: ReviewSide, route: &str) -> Result<Option<Arc<[u8]>>> {
        let key = (side, route.to_owned());
        let needs_fact = {
            let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
            let fact = state.facts.get(&key);
            if fact.is_some_and(|fact| fact.digest.is_none()) {
                return Ok(None);
            }
            let needs_fact = fact.is_none();
            if let Some(bytes) = state.bytes.get(&key) {
                return Ok(Some(bytes));
            }
            needs_fact
        };
        let generation = if side == ReviewSide::Before {
            &self.before
        } else {
            &self.after
        };
        let (bytes, unavailable) = match generation.resource_bytes(route) {
            Err(GraphError::ResourceUnavailable { .. }) => (None, true),
            other => (other.compare()?.map(Arc::<[u8]>::from), false),
        };
        let fact = needs_fact.then(|| resource_fact(route, bytes.as_deref(), unavailable));
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.work.reads += 1;
        state.work.read_bytes += bytes.as_ref().map_or(0, |bytes| bytes.len());
        if let Some(fact) = fact {
            state.facts.entry(key.clone()).or_insert(fact);
        }
        if let Some(bytes) = &bytes {
            state
                .bytes
                .insert(key, bytes.clone(), bytes.len() + 128 + route.len() * 2);
        }
        state.work.retained_bytes = state.work.retained_bytes.max(state.bytes.bytes());
        Ok(bytes)
    }

    fn fingerprint(
        &self,
        side: ReviewSide,
        route: &str,
        aliases: &BTreeMap<String, String>,
    ) -> Result<Option<String>> {
        self.normalized_fingerprint(side, route, aliases)
    }

    fn equal(&self, before: &str, after: &str, aliases: &BTreeMap<String, String>) -> Result<bool> {
        let key = PairKey::new(before, after, aliases);
        if let Some(equal) = self
            .state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .equal
            .get(&key)
        {
            return Ok(*equal);
        }
        let equal = self.compare_bytes(before, after, aliases)?;
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.work.comparisons += 1;
        state.equal.insert(key, equal);
        Ok(equal)
    }

    fn diff(
        &self,
        before: &str,
        after: &str,
        aliases: &BTreeMap<String, String>,
    ) -> Result<Arc<RuleDiff>> {
        self.stylesheet_diff(before, after, aliases)
    }

    fn inline_diff(&self, before: &[u8], after: &[u8]) -> Result<Arc<RuleDiff>> {
        self.diff_sources(before, after)
    }

    fn owned_diff(&self, before: &[u8], after: &[u8]) -> Result<Arc<RuleDiff>> {
        self.diff_policy(before, after, true)
    }

    fn parse(&self, source: &[u8]) -> Arc<ParsedSheet> {
        self.css.parse(source)
    }

    fn work(&self) -> ResourceWork {
        self.state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .work
    }
}

fn resource_fact(route: &str, bytes: Option<&[u8]>, unavailable: bool) -> ResourceFact {
    let mut fact = ResourceFact {
        unavailable,
        digest: bytes.map(digest),
        ..ResourceFact::default()
    };
    if let Some(bytes) = bytes.filter(|_| route.ends_with(".css")) {
        for reference in syntax::references(&String::from_utf8_lossy(bytes)) {
            match local_target(route, &reference.value) {
                Ok(Some(target)) => {
                    if reference.import {
                        fact.imports.push(target.clone());
                    }
                    fact.references.push(target);
                }
                _ => fact.unresolved_import |= reference.import,
            }
        }
    }
    fact
}

#[cfg(test)]
#[path = "_tests_/resource_memo_tests.rs"]
mod resource_memo_tests;
