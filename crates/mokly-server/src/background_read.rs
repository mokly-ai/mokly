//! Metadata-only background misses return to admission without a route lock.

use std::fmt;
use std::sync::Arc;

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::background::{self, Completion};
use mokly_graph::types::RenderGeneration;

use crate::backend::GraphDocuments;
use crate::backend_render::{Renders, background_warnings};
use crate::error::Result;
use crate::render_record::RenderSlot;

/// One completed worker read or its single-use deferred miss.
#[derive(Debug)]
pub enum BackgroundRead {
    /// Usage and warnings were completed on the lookup worker.
    Complete(Vec<Warning>),
    /// Only metadata and the route's usage owner cross into admission.
    Miss(Box<dyn BackgroundMiss>),
}

/// A worker-resumed attempt whose ordinary cache/store lookup already ended.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = BackgroundMissMock))]
pub trait BackgroundMiss: Send + Sync {
    /// Whether this miss supports the existing prepared-root handoff.
    fn root_eligible(&self) -> bool;
    /// Recheck settled usage, then finish without repeating the lookup.
    fn complete(self: Box<Self>, completion: Option<Arc<dyn Completion>>) -> Result<Vec<Warning>>;
}

impl fmt::Debug for dyn BackgroundMiss + '_ {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("BackgroundMiss")
    }
}

struct Miss {
    route: String,
    slot: Arc<RenderSlot>,
    renders: Renders,
    inner: Attempt,
}

enum Attempt {
    Resolved(Box<dyn background::BackgroundMiss>),
    Ordinary {
        generation: Arc<dyn RenderGeneration>,
        route: String,
    },
}

impl BackgroundMiss for Miss {
    fn root_eligible(&self) -> bool {
        match &self.inner {
            Attempt::Resolved(inner) => inner.root_eligible(),
            Attempt::Ordinary { .. } => false,
        }
    }

    fn complete(self: Box<Self>, completion: Option<Arc<dyn Completion>>) -> Result<Vec<Warning>> {
        let Self {
            route,
            slot,
            renders,
            inner,
        } = *self;
        let _render = slot.lock();
        if slot.has_usage() {
            return Ok(Vec::new());
        }
        let result = match inner {
            Attempt::Resolved(inner) => inner.complete(completion),
            Attempt::Ordinary { generation, route } => generation.render(&route),
        };
        renders
            .settle(&route, &slot, result)
            .map(background_warnings)
    }
}

impl GraphDocuments {
    pub(crate) fn read_background(&self, route: &str) -> Result<BackgroundRead> {
        let Some(slot) = self.slots.get(route) else {
            return Ok(BackgroundRead::Complete(Vec::new()));
        };
        let _render = slot.lock();
        if slot.has_usage() {
            return Ok(BackgroundRead::Complete(Vec::new()));
        }
        let miss = |inner| {
            Ok(BackgroundRead::Miss(Box::new(Miss {
                route: route.into(),
                slot: slot.clone(),
                renders: self.renders.clone(),
                inner,
            })))
        };
        let result = match self.generation.read_background(route) {
            Ok(Some(background::BackgroundRead::Complete(artifact))) => Ok(artifact),
            Ok(Some(background::BackgroundRead::Miss(inner))) => {
                return miss(Attempt::Resolved(inner));
            }
            Ok(None) => {
                return miss(Attempt::Ordinary {
                    generation: self.generation.clone(),
                    route: route.into(),
                });
            }
            Err(source) => Err(source),
        };
        self.renders
            .settle(route, slot, result)
            .map(background_warnings)
            .map(BackgroundRead::Complete)
    }
}

#[cfg(test)]
#[path = "_tests_/deferred_usage_tests.rs"]
mod deferred_usage_tests;
