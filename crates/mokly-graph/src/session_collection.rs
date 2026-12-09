//! Ordered validation and capture consume a completion-driven encoded window.

use mokly_model::fixed;

use crate::capture_window::CaptureConsumer;
use crate::collection::ComparisonCollector;
use crate::collection_jobs::Jobs;
use crate::error::{GraphError, Result, invalid};
use crate::references;
use crate::session::Session;
use crate::types::{ComparisonDocument, RenderGeneration, RenderSummary};
use crate::validation_summary::Summary;
use crate::workers::ValidatedView;

/// Waiting outputs that can still fit use remaining capture bytes. An ordered
/// commit can use those bytes first, leaving any overage in occupied slots.
/// A dropped input frees its own slot. Other slots wait for the queued charge to fit.
struct Consumer<'a> {
    jobs: &'a Jobs<'a>,
    collector: &'a mut dyn ComparisonCollector,
    summary: Summary<'a>,
    next: usize,
    failure: Option<GraphError>,
}

impl CaptureConsumer for Consumer<'_> {
    fn admit(&mut self, index: usize) -> bool {
        index < self.jobs.routes.len()
    }

    fn complete(&mut self, index: usize) -> bool {
        self.jobs.report(index, self.collector);
        while let Some(completed) = self.jobs.take(self.next) {
            let route = &self.jobs.routes[self.next];
            let charge = completed.charge();
            let validated = completed.view.is_ok();
            self.summary.record_view(route, completed.view);
            self.collector.summary(&self.summary.value);
            if charge != 0 && !self.collector.may_keep(charge) {
                self.jobs.mark_dropped(self.next);
            }
            if self.failure.is_none() && validated {
                self.failure = self
                    .jobs
                    .session
                    .check_cancelled()
                    .and_then(|()| match completed.encoded {
                        Some((_, encoded)) => self.collector.collect(route, encoded?),
                        None => Ok(()),
                    })
                    .err();
            }
            self.next += 1;
        }
        self.jobs.release(index, self.collector)
    }
}

impl Session {
    pub(crate) fn validate_all(&self) -> Result<RenderSummary> {
        let routes: Vec<_> = self.state.plans.keys().cloned().collect();
        let results = self.state.workers.run(&routes, self);
        let mut summary = self.validation_summary();
        for (route, result) in routes.iter().zip(results) {
            summary.record_view(route, result);
        }
        let (summary, _) = summary.finish()?;
        for route in &routes {
            self.offer_document(route);
        }
        Ok(summary)
    }

    pub(crate) fn collect_validated(
        &self,
        collector: &mut dyn ComparisonCollector,
    ) -> Result<RenderSummary> {
        let summary = self.validation_summary();
        collector.summary(&summary.value);
        let jobs = Jobs {
            session: self,
            routes: self.state.plans.keys().cloned().collect(),
            encoder: collector.encoder(),
            observer: self.state.workers.capture_observer(),
            outputs: Default::default(),
        };
        let mut consumer = Consumer {
            jobs: &jobs,
            collector,
            summary,
            next: 0,
            failure: None,
        };
        self.schedule_capture_window(&jobs, &mut consumer);
        let (summary, views) = consumer.summary.finish()?;
        consumer.collector.summary(&summary);
        if let Some(failure) = consumer.failure {
            return Err(failure);
        }
        for view in views.into_values() {
            self.retain_validated_view(view);
        }
        Ok(summary)
    }
}

impl ValidatedView {
    /// Keep the validation facts from a composed view and its checked closure.
    pub fn from_input(route: &str, input: &ComparisonDocument) -> Result<Self> {
        let document = input.artifact.document.as_ref().ok_or_else(|| {
            invalid(
                route,
                fixed!("comparison document artifacts carry their composed tree"),
            )
        })?;
        Ok(Self {
            route: route.into(),
            anchors: references::anchors(&document.tree),
            links: document.links.clone(),
            closure: input.closure.files.clone(),
            warnings: document
                .warnings
                .iter()
                .chain(&input.closure.warnings)
                .cloned()
                .collect(),
        })
    }
}
