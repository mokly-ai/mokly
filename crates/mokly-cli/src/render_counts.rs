//! Head-only passes report successful document renders against their own plans.

use std::sync::{Arc, Mutex};

use mokly_compare::build_head_pass::{HeadPassInput, PassProgress};
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use mokly_compare::error::Result;
use mokly_graph::types::{RenderGeneration, RenderSummary};

use crate::static_build::{Phases, RenderCount};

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

/// Counts the reads of each head-only pass, and leaves comparison and later document reads to
/// the engine.
pub struct CountedComparison {
    /// Existing comparison policy.
    pub inner: Arc<dyn Comparison>,
    /// The command's phases, which receive the count of each head-only pass.
    pub phases: Arc<dyn Phases>,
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
            self.phases.clone(),
            input.head.plans().len(),
            input.progress,
        );
        self.inner.head_pass(HeadPassInput {
            progress: Some(&count),
            ..input
        })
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
#[path = "_tests_/render_count_pass_tests.rs"]
mod render_count_pass_tests;
