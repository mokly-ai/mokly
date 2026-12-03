//! One-shot captures report successful document renders against their own plans.

use std::sync::{Arc, Mutex};

use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use mokly_compare::error::Result;
use mokly_compare::moves::Detector;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::collection::CaptureObserver;
use mokly_graph::types::RenderGeneration;
use mokly_sidecar::pool::SidecarPool;

use crate::static_build::{Phases, RenderCount};

/// Connects a command's serial capture calls to its render workers.
pub struct CaptureCounts {
    phases: Arc<dyn Phases>,
    pending: Mutex<Option<usize>>,
}

impl CaptureCounts {
    /// Create an idle counter for a one-shot command.
    pub fn new(phases: Arc<dyn Phases>) -> Self {
        Self {
            phases,
            pending: Mutex::default(),
        }
    }

    fn begin(&self, source: &dyn RenderGeneration) -> Pass<'_> {
        let total = source.plans().len();
        *self
            .pending
            .lock()
            .unwrap_or_else(|error| error.into_inner()) = Some(total);
        Pass(self)
    }

    fn take_total(&self) -> Option<usize> {
        self.pending
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take()
    }

    /// Give the capture jobs their own counter and publish its starting count.
    pub(crate) fn observer(&self) -> Option<Arc<dyn CaptureObserver>> {
        let total = self.take_total()?;
        self.phases.render_count(RenderCount { done: 0, total });
        Some(Arc::new(RenderedDocuments {
            phases: self.phases.clone(),
            total,
            done: Mutex::new(0),
        }))
    }
}

/// Clear a total if capture exits before the jobs acquire an observer.
struct Pass<'a>(&'a CaptureCounts);

impl Drop for Pass<'_> {
    fn drop(&mut self) {
        self.0.take_total();
    }
}

struct RenderedDocuments {
    phases: Arc<dyn Phases>,
    total: usize,
    done: Mutex<usize>,
}

impl CaptureObserver for RenderedDocuments {
    fn rendered(&self) {
        let mut done = self.done.lock().unwrap_or_else(|error| error.into_inner());
        *done += 1;
        self.phases.render_count(RenderCount {
            done: *done,
            total: self.total,
        });
    }
}

/// Counts each capture and leaves comparison and later document reads to the engine.
pub struct CountedComparison {
    /// Existing comparison policy.
    pub inner: Arc<dyn Comparison>,
    /// Counter shared with the command's capture workers.
    pub counts: Arc<CaptureCounts>,
}

impl Comparison for CountedComparison {
    fn capture_head(&self, after: Arc<dyn RenderGeneration>) -> Result<Arc<dyn RenderGeneration>> {
        let _pass = self.counts.begin(after.as_ref());
        self.inner.capture_head(after)
    }

    fn capture_base(&self, before: Arc<dyn RenderGeneration>) -> Result<Arc<dyn RenderGeneration>> {
        let _pass = self.counts.begin(before.as_ref());
        self.inner.capture_base(before)
    }

    fn compare_prepared(
        &self,
        request: &ComparisonRequest,
        before: Arc<dyn RenderGeneration>,
        after: Arc<dyn RenderGeneration>,
    ) -> Result<ComparisonResult> {
        self.inner.compare_prepared(request, before, after)
    }
}

/// Bound sidecar exchanges only while a one-shot command compares prepared views.
pub struct RootBoundComparison {
    /// Existing comparison policy.
    pub inner: Arc<dyn Comparison>,
    /// The pool shared by the head and base runtimes of this command.
    pub pool: Arc<dyn SidecarPool>,
}

impl Comparison for RootBoundComparison {
    fn capture_head(&self, after: Arc<dyn RenderGeneration>) -> Result<Arc<dyn RenderGeneration>> {
        self.inner.capture_head(after)
    }

    fn capture_base(&self, before: Arc<dyn RenderGeneration>) -> Result<Arc<dyn RenderGeneration>> {
        self.inner.capture_base(before)
    }

    fn compare_prepared(
        &self,
        request: &ComparisonRequest,
        before: Arc<dyn RenderGeneration>,
        after: Arc<dyn RenderGeneration>,
    ) -> Result<ComparisonResult> {
        let _bound = self
            .pool
            .bound_calls_per_root((before.capture_parallelism() / 2).max(1));
        self.inner.compare_prepared(request, before, after)
    }
}

/// Compose build and publish comparison with the command's root bound and optional counts.
pub fn comparison(
    pool: Arc<dyn SidecarPool>,
    counts: Option<Arc<CaptureCounts>>,
) -> Arc<dyn Comparison> {
    let engine: Arc<dyn Comparison> = Arc::new(RootBoundComparison {
        inner: Arc::new(Engine {
            moves: Arc::new(Detector),
            css: Arc::new(MemoryParsedCss::new(64 * 1024 * 1024)),
        }),
        pool,
    });
    match counts {
        Some(counts) => Arc::new(CountedComparison {
            inner: engine,
            counts,
        }),
        None => engine,
    }
}

#[cfg(test)]
#[path = "_tests_/comparison_service_tests.rs"]
mod comparison_service_tests;

#[cfg(test)]
#[path = "_tests_/root_bound_comparison_tests.rs"]
mod root_bound_comparison_tests;

#[cfg(test)]
#[path = "_tests_/render_count_support.rs"]
mod render_count_support;

#[cfg(test)]
#[path = "_tests_/render_counts_tests.rs"]
mod render_counts_tests;
