//! One-shot captures and head-only passes report successful document renders against their
//! own plans.

use std::sync::{Arc, Mutex};

use mokly_compare::build_head_pass::{HeadPassInput, PassProgress};
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use mokly_compare::error::Result;
use mokly_graph::collection::CaptureObserver;
use mokly_graph::types::{RenderGeneration, RenderSummary};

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

/// Counts the successful head reads of one head-only view pass against its planned views.
struct PassCount<'a> {
    phases: Arc<dyn Phases>,
    total: usize,
    done: Mutex<usize>,
    caller: Option<&'a dyn PassProgress>,
}

impl<'a> PassCount<'a> {
    /// Publish `0 of total` and keep the progress observer of the caller, if any.
    fn start(phases: Arc<dyn Phases>, total: usize, caller: Option<&'a dyn PassProgress>) -> Self {
        phases.render_count(RenderCount { done: 0, total });
        Self {
            phases,
            total,
            done: Mutex::new(0),
            caller,
        }
    }
}

impl PassProgress for PassCount<'_> {
    fn rendered(&self) {
        {
            let mut done = self.done.lock().unwrap_or_else(|error| error.into_inner());
            *done += 1;
            self.phases.render_count(RenderCount {
                done: *done,
                total: self.total,
            });
        }
        if let Some(caller) = self.caller {
            caller.rendered();
        }
    }
}

/// Counts each capture and head-only pass, and leaves comparison and later document reads to
/// the engine.
pub struct CountedComparison {
    /// Existing comparison policy.
    pub inner: Arc<dyn Comparison>,
    /// Counter shared with the command's capture workers. Its phases also receive the count of
    /// a head-only pass.
    pub counts: Arc<CaptureCounts>,
}

impl Comparison for CountedComparison {
    fn compare_pass(
        &self,
        input: mokly_compare::build_comparison::PassInput<'_>,
    ) -> mokly_graph::error::Result<mokly_compare::build_comparison::CompletedPass> {
        self.inner.compare_pass(input)
    }

    fn head_pass(&self, input: HeadPassInput<'_>) -> Result<RenderSummary> {
        let count = PassCount::start(
            self.counts.phases.clone(),
            input.head.plans().len(),
            input.progress,
        );
        self.inner.head_pass(HeadPassInput {
            progress: Some(&count),
            ..input
        })
    }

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

#[cfg(test)]
#[path = "_tests_/render_count_support.rs"]
mod render_count_support;

#[cfg(test)]
#[path = "_tests_/render_counts_tests.rs"]
mod render_counts_tests;

#[cfg(test)]
#[path = "_tests_/render_count_pass_tests.rs"]
mod render_count_pass_tests;
