//! Count source reads and their threads through the rolling worker harness.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Barrier, Mutex};
use std::thread::{self, ThreadId};

use mokly_graph::closure::Closure;
use mokly_graph::key::{NodeKind, key};
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderGenerationMock, RenderSummary};
use mokly_model::axes::{ColorScheme, Viewport};
use unimock::{MockFn, Unimock, matching};

use super::control::Control;
use super::inputs::{artifact, catalogue, index, route};
use super::support::failure;

#[derive(Clone, Copy, Debug, PartialEq)]
/// Source operation observed at the generation boundary.
pub(super) enum Kind {
    /// A checked comparison document read.
    Document,
    /// A comparison resource closure read.
    Closure,
}

#[derive(Debug)]
/// One source read with its view, operation, side, and calling thread.
pub(super) struct Read {
    /// Zero for base, one for head.
    pub(super) side: usize,
    /// View position in the catalogue.
    pub(super) index: usize,
    /// Document or closure read.
    pub(super) kind: Kind,
    /// Thread that reached the generation.
    pub(super) thread: ThreadId,
}

/// Count concurrent source reads and optionally synchronize pairs on each side.
pub(super) struct Reads {
    /// Thread that calls the engine.
    pub(super) caller: ThreadId,
    /// Reads in observed order.
    pub(super) events: Mutex<Vec<Read>>,
    /// Largest simultaneous read count per side.
    pub(super) peak: [AtomicUsize; 2],
    active: [AtomicUsize; 2],
    overlap: Option<[Barrier; 2]>,
    /// Fail the first head read and the later base read.
    pub(super) errors: bool,
}

impl Reads {
    /// Build isolated read evidence, with optional overlap and error injection.
    pub(super) fn new(overlap: bool, errors: bool) -> Arc<Self> {
        Arc::new(Self {
            caller: thread::current().id(),
            events: Mutex::new(Vec::new()),
            peak: Default::default(),
            active: Default::default(),
            overlap: overlap.then(|| [Barrier::new(2), Barrier::new(2)]),
            errors,
        })
    }

    fn read(&self, side: usize, index: usize, kind: Kind) {
        let thread = thread::current().id();
        let active = self.active[side].fetch_add(1, Ordering::SeqCst) + 1;
        self.peak[side].fetch_max(active, Ordering::SeqCst);
        self.events.lock().unwrap().push(Read {
            side,
            index,
            kind,
            thread,
        });
        if kind == Kind::Document
            && let Some(barriers) = &self.overlap
            && thread != self.caller
        {
            barriers[side].wait();
        }
        self.active[side].fetch_sub(1, Ordering::SeqCst);
    }
}

/// Mock source reads and use the scheduling suite's real rolling worker harness.
pub(super) fn generation(
    side: usize,
    count: usize,
    control: Arc<Control>,
    reads: Arc<Reads>,
) -> Arc<dyn RenderGeneration> {
    let plans: BTreeMap<_, _> = (0..count)
        .map(|index| {
            let route = route(index);
            (
                route.clone(),
                DocumentPlan {
                    key: key(NodeKind::Document, &[route.as_bytes()]),
                    resource_key: route.clone(),
                    route,
                    entry: 0,
                    viewport: Some(if index < 2 {
                        Viewport::Mobile
                    } else {
                        Viewport::Desktop
                    }),
                    color_scheme: if index % 2 == 0 {
                        ColorScheme::Light
                    } else {
                        ColorScheme::Dark
                    },
                    stylesheets: vec![],
                },
            )
        })
        .collect();
    let documents = reads.clone();
    let capacity = control.capacity.unwrap_or(2);
    let capture_capacity = control.capture_capacity;
    let common = (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue()),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
        RenderGenerationMock::check_cancelled
            .each_call(matching!())
            .answers(&|_| Ok(())),
        RenderGenerationMock::comparison_document
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route| {
                let index = index(route);
                documents.read(side, index, Kind::Document);
                if documents.errors && (side, index) == (0, 1) {
                    return Err(failure("fatal-base", index));
                }
                if documents.errors && (side, index) == (1, 0) {
                    return Err(failure("first-head", index));
                }
                Ok(artifact(index))
            }))
            .at_least_times(0),
    );
    let closures = (!reads.errors).then(|| {
        RenderGenerationMock::closure
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route| {
                reads.read(side, index(route), Kind::Closure);
                Ok(Closure::default())
            }))
    });
    let source = if side == 0 {
        let clauses = (
            common,
            RenderGenerationMock::comparison_parallelism
                .each_call(matching!())
                .returns(capacity),
            RenderGenerationMock::schedule_comparison_stream
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, task, consumer| {
                    control.stream(task, consumer)
                })),
        );
        match (closures, capture_capacity) {
            (Some(closures), Some(capacity)) => Unimock::new((
                clauses,
                closures,
                RenderGenerationMock::capture_parallelism
                    .each_call(matching!())
                    .returns(capacity),
            )),
            (Some(closures), None) => Unimock::new((clauses, closures)),
            (None, _) => Unimock::new(clauses),
        }
    } else {
        let clauses = (
            common,
            RenderGenerationMock::render_all
                .each_call(matching!())
                .answers(&|_| Ok(RenderSummary::default())),
        );
        match closures {
            Some(closures) => Unimock::new((clauses, closures)),
            None => Unimock::new(clauses),
        }
    };
    Arc::new(source)
}
