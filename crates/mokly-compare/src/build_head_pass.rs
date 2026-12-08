//! Read, validate, and write the views of a head generation in route order, with no base side.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use mokly_graph::cache::Artifact;
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::error::InternalError;
use mokly_graph::session::Session;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderSummary};
use mokly_graph::view_validation::ViewValidation;
use mokly_graph::workers::ComparisonTask;

use crate::comparison::Engine;
use crate::comparison_error::CompareResult;
use crate::comparison_types::{ViewKey, ViewSink};
use crate::error::{Error, Result};

/// Inputs for validating and writing one head generation.
pub struct HeadPassInput<'a> {
    /// Current generation to validate and render.
    pub head: &'a dyn RenderGeneration,
    /// Sink that receives each validated head view in route order.
    pub sink: &'a dyn ViewSink,
    /// Optional observer for successful head reads.
    pub progress: Option<&'a dyn PassProgress>,
}

/// Reports one successful head read.
pub trait PassProgress: Send + Sync {
    /// Record that one head view finished reading.
    fn rendered(&self);
}

impl Engine {
    /// Run the head-only pass over the prepared session of the head generation.
    pub(crate) fn run_head_pass(&self, input: HeadPassInput<'_>) -> Result<RenderSummary> {
        let Some(session) = input.head.view_pass_session() else {
            return Err(Error::Graph {
                source: InternalError::ViewPassUnsupported.into(),
            });
        };
        pass(&session, input.sink, input.progress)
    }
}

/// Read and validate every view in a window of the render workers, and write each view at its
/// turn. After the first head failure or write failure the pass writes nothing more, but it
/// still reads every view, so that the closing validation reports every head failure.
#[tracing::instrument(name = "output.views", skip_all, fields(status = "error", views = tracing::field::Empty, head_documents = tracing::field::Empty, base_documents = tracing::field::Empty, shared_renders = tracing::field::Empty, head_renders = tracing::field::Empty, base_renders = tracing::field::Empty, head_read_ms = tracing::field::Empty, base_read_ms = tracing::field::Empty, comparison_ms = tracing::field::Empty, write_ms = tracing::field::Empty, lead_views = 0u64, lead_peak_bytes = 0u64))]
fn pass(
    session: &Session,
    sink: &dyn ViewSink,
    progress: Option<&dyn PassProgress>,
) -> Result<RenderSummary> {
    let validation = ViewValidation::new(Arc::new(AtomicBool::new(false)));
    let reads = Reads {
        session,
        validation: &validation,
        plans: session.plans().values().collect(),
        progress,
        artifacts: Mutex::default(),
        read_nanos: AtomicU64::new(0),
    };
    let mut writes = Writes {
        reads: &reads,
        sink,
        failure: None,
        write_nanos: 0,
    };
    session.schedule_comparison_stream(&reads, &mut writes);
    let head = validation.finish(session);
    record_totals(&reads, &writes);
    let summary = head.compare()?;
    if let Some(failure) = writes.failure {
        return Err(failure);
    }
    tracing::Span::current().record("status", "ok");
    Ok(summary)
}

/// Worker side: read and validate one view, and keep its artifact until its turn.
struct Reads<'a> {
    session: &'a Session,
    validation: &'a ViewValidation,
    plans: Vec<&'a DocumentPlan>,
    progress: Option<&'a dyn PassProgress>,
    artifacts: Mutex<BTreeMap<usize, Arc<Artifact>>>,
    read_nanos: AtomicU64,
}

impl Reads<'_> {
    fn artifacts(&self) -> MutexGuard<'_, BTreeMap<usize, Arc<Artifact>>> {
        self.artifacts
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

impl ComparisonTask for Reads<'_> {
    fn run(&self, index: usize) {
        let Some(plan) = self.plans.get(index) else {
            return;
        };
        let started = Instant::now();
        let artifact = self.validation.read(self.session, &plan.route);
        self.read_nanos
            .fetch_add(elapsed_nanos(started), Ordering::Relaxed);
        if let Some(artifact) = artifact {
            if let Some(progress) = self.progress {
                progress.rendered();
            }
            self.artifacts().insert(index, artifact);
        }
    }
}

/// Calling-thread side: take each kept artifact at its turn, and write it while no head read
/// and no write has failed. It never stops the stream.
struct Writes<'a> {
    reads: &'a Reads<'a>,
    sink: &'a dyn ViewSink,
    failure: Option<Error>,
    write_nanos: u64,
}

impl ComparisonConsumer for Writes<'_> {
    fn admit(&mut self, index: usize) -> bool {
        index < self.reads.plans.len()
    }

    fn consume(&mut self, index: usize) -> bool {
        let artifact = self.reads.artifacts().remove(&index);
        if self.failure.is_none()
            && !self.reads.validation.failed()
            && let (Some(plan), Some(artifact)) = (self.reads.plans.get(index), artifact)
        {
            let started = Instant::now();
            let written = self
                .sink
                .view(key(plan), None, Some((&plan.route, &artifact)));
            self.write_nanos = self.write_nanos.saturating_add(elapsed_nanos(started));
            self.failure = written.err();
        }
        true
    }
}

fn record_totals(reads: &Reads<'_>, writes: &Writes<'_>) {
    let span = tracing::Span::current();
    let views = reads.plans.len() as u64;
    span.record("views", views);
    span.record("head_documents", views);
    span.record("base_documents", 0u64);
    span.record("shared_renders", 0u64);
    span.record("head_renders", reads.validation.composed_reads() as u64);
    span.record("base_renders", 0u64);
    span.record(
        "head_read_ms",
        milliseconds(reads.read_nanos.load(Ordering::Relaxed)),
    );
    span.record("base_read_ms", 0.0);
    span.record("comparison_ms", 0.0);
    span.record("write_ms", milliseconds(writes.write_nanos));
}

fn elapsed_nanos(started: Instant) -> u64 {
    u64::try_from(started.elapsed().as_nanos()).unwrap_or(u64::MAX)
}

fn milliseconds(nanos: u64) -> f64 {
    Duration::from_nanos(nanos).as_secs_f64() * 1000.0
}

fn key(plan: &DocumentPlan) -> ViewKey {
    ViewKey {
        viewport: plan.viewport,
        color_scheme: plan.color_scheme,
    }
}
