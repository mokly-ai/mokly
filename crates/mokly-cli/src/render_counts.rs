//! One-shot captures report completed document jobs against their own render plans.

use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use mokly_compare::error::Result;
use mokly_graph::capture_window::CaptureConsumer;
use mokly_graph::types::RenderGeneration;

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

    /// The capture call admits one window over all of the side's plans.
    pub(crate) fn take_total(&self) -> Option<usize> {
        self.pending
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take()
    }

    /// Publish the starting count and observe completions within this window.
    pub(crate) fn consumer<'a>(
        &'a self,
        total: usize,
        inner: &'a mut dyn CaptureConsumer,
    ) -> impl CaptureConsumer + 'a {
        self.phases.render_count(RenderCount { done: 0, total });
        CountedConsumer {
            inner,
            phases: self.phases.as_ref(),
            completed: vec![false; total],
            done: 0,
        }
    }
}

/// Clear a total if capture exits before the window starts.
struct Pass<'a>(&'a CaptureCounts);

impl Drop for Pass<'_> {
    fn drop(&mut self) {
        self.0.take_total();
    }
}

struct CountedConsumer<'a> {
    inner: &'a mut dyn CaptureConsumer,
    phases: &'a dyn Phases,
    completed: Vec<bool>,
    done: usize,
}

impl CaptureConsumer for CountedConsumer<'_> {
    fn admit(&mut self, index: usize) -> bool {
        self.inner.admit(index)
    }

    /// A held slot can report completion again when the window retries its release.
    fn complete(&mut self, index: usize) -> bool {
        if let Some(completed) = self.completed.get_mut(index)
            && !*completed
        {
            *completed = true;
            self.done += 1;
            self.phases.render_count(RenderCount {
                done: self.done,
                total: self.completed.len(),
            });
        }
        self.inner.complete(index)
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

#[cfg(test)]
#[path = "_tests_/render_count_support.rs"]
mod render_count_support;

#[cfg(test)]
#[path = "_tests_/render_counts_tests.rs"]
mod render_counts_tests;
