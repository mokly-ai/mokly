//! Capture, early renders, and single view reads use bounded workers without holding
//! foreground workers.

use std::sync::Arc;

use mokly_css::types::{Bundle, StylesheetRoot};
use mokly_graph::background::{BackgroundRead, BackgroundWorker};
use mokly_graph::cache::Artifact;
use mokly_graph::capture_window::CaptureConsumer;
use mokly_graph::closure::Closure;
use mokly_graph::collection::CaptureObserver;
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::error::Result;
use mokly_graph::workers::{
    ArtifactWorker, ComparisonTask, DocumentWorker, RenderWorkers, StylesheetWorker, ValidatedView,
};
use mokly_sidecar::pool_admission::PoolCapacity;

use crate::render_counts::CaptureCounts;

/// Current process capacity, including memory admission.
#[cfg_attr(test, unimock::unimock(api = CaptureCapacityMock))]
pub trait CaptureCapacity: Send + Sync {
    /// Maximum simultaneous capture or early-render inputs, at least one.
    fn capacity(&self) -> usize;
}

/// A command's process pool supplies capture capacity without changing admission.
pub struct PoolCaptureCapacity {
    /// Shared process-capacity boundary.
    pub pool: Arc<dyn PoolCapacity>,
}

impl CaptureCapacity for PoolCaptureCapacity {
    fn capacity(&self) -> usize {
        self.pool.capacity()
    }
}

/// Jobs that can wait for sidecar admission can use separate workers from the other jobs.
pub struct CaptureWorkers {
    /// Workers for comparison, preparation, and background lookups.
    pub inner: Arc<dyn RenderWorkers>,
    /// Workers for the ordered capture, early renders, and single view reads.
    pub capture: Arc<dyn RenderWorkers>,
    /// Capacity shared with the existing process pool.
    pub capacity: Arc<dyn CaptureCapacity>,
}

impl RenderWorkers for CaptureWorkers {
    fn background(&self, route: &str, worker: &dyn BackgroundWorker) -> Result<BackgroundRead> {
        self.inner.background(route, worker)
    }
    fn capture_parallelism(&self) -> usize {
        self.capture
            .comparison_parallelism()
            .min(self.capacity.capacity().max(1))
            .max(1)
    }
    fn capture_window(
        &self,
        limit: usize,
        task: &dyn ComparisonTask,
        consumer: &mut dyn CaptureConsumer,
    ) {
        self.capture
            .capture_window(limit.min(self.capture_parallelism()), task, consumer);
    }
    fn comparison_tasks(&self, count: usize, task: &dyn ComparisonTask) {
        self.inner.comparison_tasks(count, task);
    }
    fn comparison_stream(&self, task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
        self.inner.comparison_stream(task, consumer);
    }
    fn comparison_parallelism(&self) -> usize {
        self.inner.comparison_parallelism()
    }
    fn cancelled(&self) -> bool {
        self.inner.cancelled()
    }
    /// The closure of an uncaptured view can render it, so it can wait at admission.
    fn closure(&self, route: &str, worker: &dyn ArtifactWorker) -> Result<Closure> {
        self.capture.closure(route, worker)
    }
    /// A document that no cache holds can wait at admission.
    fn document(&self, route: &str, worker: &dyn ArtifactWorker) -> Result<Arc<Artifact>> {
        self.capture.document(route, worker)
    }
    fn stylesheets(
        &self,
        roots: &[StylesheetRoot],
        worker: &dyn StylesheetWorker,
    ) -> Result<Vec<Bundle>> {
        self.inner.stylesheets(roots, worker)
    }
    fn run(&self, routes: &[String], worker: &dyn DocumentWorker) -> Vec<Result<ValidatedView>> {
        self.inner.run(routes, worker)
    }
}

/// One-shot worker decorator that supplies an observer for a capture pass.
pub struct CountedWorkers {
    /// Existing command workers, including their original capture capacity.
    pub inner: Arc<dyn RenderWorkers>,
    /// Plans and output for the command's current capture.
    pub counts: Arc<CaptureCounts>,
}

impl RenderWorkers for CountedWorkers {
    fn capture_observer(&self) -> Option<Arc<dyn CaptureObserver>> {
        self.counts.observer()
    }
    fn capture_window(
        &self,
        limit: usize,
        task: &dyn ComparisonTask,
        consumer: &mut dyn CaptureConsumer,
    ) {
        self.inner.capture_window(limit, task, consumer);
    }
    fn prefetch_tasks(&self, count: usize, task: &dyn ComparisonTask) {
        self.inner.prefetch_tasks(count, task);
    }
    fn background(&self, route: &str, worker: &dyn BackgroundWorker) -> Result<BackgroundRead> {
        self.inner.background(route, worker)
    }
    fn capture_parallelism(&self) -> usize {
        self.inner.capture_parallelism()
    }
    fn comparison_tasks(&self, count: usize, task: &dyn ComparisonTask) {
        self.inner.comparison_tasks(count, task);
    }
    fn comparison_stream(&self, task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
        self.inner.comparison_stream(task, consumer);
    }
    fn comparison_parallelism(&self) -> usize {
        self.inner.comparison_parallelism()
    }
    fn cancelled(&self) -> bool {
        self.inner.cancelled()
    }
    fn closure(&self, route: &str, worker: &dyn ArtifactWorker) -> Result<Closure> {
        self.inner.closure(route, worker)
    }
    fn document(&self, route: &str, worker: &dyn ArtifactWorker) -> Result<Arc<Artifact>> {
        self.inner.document(route, worker)
    }
    fn stylesheets(
        &self,
        roots: &[StylesheetRoot],
        worker: &dyn StylesheetWorker,
    ) -> Result<Vec<Bundle>> {
        self.inner.stylesheets(roots, worker)
    }
    fn run(&self, routes: &[String], worker: &dyn DocumentWorker) -> Vec<Result<ValidatedView>> {
        self.inner.run(routes, worker)
    }
}

#[cfg(test)]
#[path = "_tests_/capture_workers_tests.rs"]
mod capture_workers_tests;
