//! In-memory generations and worker fixtures for one-shot render counts.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::Comparison;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderGenerationMock, RenderSummary};
use mokly_graph::workers::{ComparisonTaskMock, RenderWorkers, ThreadWorkers};
use mokly_model::axes::ColorScheme;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::capture_workers::{CaptureCapacityMock, CaptureWorkers, CountedWorkers};
use crate::static_build::PhasesMock;

use super::{CaptureCounts, CountedComparison};

type Counts = Arc<Mutex<Vec<(usize, usize)>>>;

pub(super) struct Command {
    counts: Arc<CaptureCounts>,
    pub(super) workers: Arc<dyn RenderWorkers>,
    pub(super) reported: Counts,
}

impl Command {
    pub(super) fn new() -> Self {
        let reported: Counts = Arc::default();
        let events = reported.clone();
        let phases = Unimock::new(
            PhasesMock::render_count
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, count| {
                    events.lock().unwrap().push((count.done, count.total));
                })),
        )
        .no_verify_in_drop();
        let counts = Arc::new(CaptureCounts::new(Arc::new(phases)));
        let pool = Arc::new(ThreadWorkers::new(2).unwrap());
        let workers = Arc::new(CountedWorkers {
            inner: Arc::new(CaptureWorkers {
                inner: pool.clone(),
                capture: pool,
                capacity: Arc::new(Unimock::new(
                    CaptureCapacityMock::capacity
                        .each_call(matching!())
                        .returns(2_usize),
                )),
            }),
            counts: counts.clone(),
        });
        Self {
            counts,
            workers,
            reported,
        }
    }

    pub(super) fn comparison(&self, inner: Arc<dyn Comparison>) -> CountedComparison {
        CountedComparison {
            inner,
            counts: self.counts.clone(),
        }
    }

    pub(super) fn engine(&self) -> CountedComparison {
        self.comparison(Arc::new(Engine {
            moves: Arc::new(Unimock::new(())),
            css: Arc::new(MemoryParsedCss::new(1024)),
        }))
    }
}

pub(super) fn plans(routes: &[&str]) -> impl Clause {
    let plans: BTreeMap<_, _> = routes
        .iter()
        .enumerate()
        .map(|(entry, route)| {
            (
                (*route).into(),
                DocumentPlan {
                    resource_key: route.to_string(),
                    route: route.to_string(),
                    key: NodeKey(route.to_string()),
                    entry,
                    viewport: None,
                    color_scheme: ColorScheme::Light,
                    stylesheets: Vec::new(),
                },
            )
        })
        .collect();
    RenderGenerationMock::plans
        .some_call(matching!())
        .returns(plans)
}

pub(super) fn source(
    routes: &[&str],
    render: impl Fn() + Send + Sync + 'static,
) -> Arc<dyn RenderGeneration> {
    let documents = routes.len();
    Arc::new(Unimock::new((
        plans(routes),
        RenderGenerationMock::comparison_capture
            .some_call(matching!())
            .returns(None),
        RenderGenerationMock::collect_comparison
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                render();
                Ok(RenderSummary {
                    documents,
                    ..Default::default()
                })
            })),
        RenderGenerationMock::resource_routes
            .some_call(matching!())
            .returns(Vec::new()),
    )))
}

pub(super) fn capture(workers: &dyn RenderWorkers, documents: usize) {
    let task = Unimock::new(
        ComparisonTaskMock::run
            .each_call(matching!(_))
            .returns(())
            .n_times(documents),
    );
    let mut consumer = Unimock::new((
        CaptureConsumerMock::admit
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, index| index < documents)),
        CaptureConsumerMock::complete
            .each_call(matching!(_))
            .returns(true),
    ));
    workers.capture_window(2, &task, &mut consumer);
}
