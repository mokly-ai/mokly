//! In-memory graph fixture fills its queued encoded budget before route zero ends.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, mpsc};

use mokly_catalogue::config_types::{Config, ResolvedConfig};
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_graph::cache::{MemoryCache, RenderCache};
use mokly_graph::capture_window::CaptureConsumer;
use mokly_graph::delivery_inputs::DeliveryInputs;
use mokly_graph::graph::Graph;
use mokly_graph::types::{RenderGeneration, RenderGraph};
use mokly_graph::workers::{RenderWorkers, RenderWorkersMock, ThreadWorkers};
use mokly_html::composition::{Composed, Composer, ComposerMock};
use mokly_html::parse;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::{CatalogueModel, EntryContent, ModelEntry};
use mokly_model::usage::CatalogueUsage;
use mokly_source_interface::tree::SourceTreeMock;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

pub(super) struct Fixture {
    pub(super) generation: Arc<dyn RenderGeneration>,
    pub(super) filled: Arc<AtomicBool>,
    pub(super) refilled: Arc<AtomicBool>,
}

#[derive(Clone, Copy)]
pub(super) enum Schedule {
    Ordered,
    HoldFirstUntilCompletion(usize),
    ObserveRefill { after: usize },
}

struct ReleaseAfter<'a> {
    inner: &'a mut dyn CaptureConsumer,
    release: &'a mpsc::Sender<()>,
    pending: &'a AtomicBool,
    filled: &'a AtomicBool,
    completions: &'a [mpsc::Sender<()>],
    schedule: Schedule,
}

impl CaptureConsumer for ReleaseAfter<'_> {
    fn admit(&mut self, index: usize) -> bool {
        self.inner.admit(index)
    }
    fn complete(&mut self, index: usize) -> bool {
        let released = self.inner.complete(index);
        match self.schedule {
            Schedule::HoldFirstUntilCompletion(last) if index == last => {
                self.filled.store(
                    self.pending.load(Ordering::SeqCst) && released,
                    Ordering::SeqCst,
                );
                self.release.send(()).unwrap();
            }
            Schedule::ObserveRefill { after } => {
                if (1..after).contains(&index) {
                    self.completions[index - 1].send(()).unwrap();
                }
                if !released && (index == 1 || index == after) {
                    self.release.send(()).unwrap();
                }
            }
            _ => {}
        }
        released
    }
}

pub(super) fn body(length: usize, mut seed: u32) -> String {
    let mut body = String::with_capacity(length);
    for _ in 0..length {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        body.push(char::from(b'a' + (seed % 26) as u8));
    }
    body
}

pub(super) fn fixture(controlled: bool) -> Fixture {
    let schedule = if controlled {
        Schedule::HoldFirstUntilCompletion(3)
    } else {
        Schedule::Ordered
    };
    fixture_with(schedule, &[])
}

pub(super) fn fixture_with(schedule: Schedule, warnings: &[usize]) -> Fixture {
    fixture_with_lengths(schedule, warnings, &[8192, 12288, 1024, 1024])
}

pub(super) fn fixture_with_lengths(
    schedule: Schedule,
    warnings: &[usize],
    lengths: &[usize],
) -> Fixture {
    let pending = Arc::new(AtomicBool::new(false));
    let filled = Arc::new(AtomicBool::new(false));
    let refilled = Arc::new(AtomicBool::new(false));
    let observed_refill = refilled.clone();
    let (release, wait) = mpsc::channel();
    let release_from_job = release.clone();
    let wait = Mutex::new(wait);
    let (started, started_wait) = mpsc::channel();
    let started_wait = Mutex::new(started_wait);
    let controlled = !matches!(schedule, Schedule::Ordered);
    let (parallelism, completion_count) = match schedule {
        Schedule::Ordered => (1, 0),
        Schedule::HoldFirstUntilCompletion(_) => (2, 0),
        Schedule::ObserveRefill { after } => (after.max(2), after - 1),
    };
    let (completions, completion_waits): (Vec<_>, Vec<_>) =
        (0..completion_count).map(|_| mpsc::channel()).unzip();
    let completion_waits: Vec<_> = completion_waits.into_iter().map(Mutex::new).collect();
    let pool = Arc::new(ThreadWorkers::new(parallelism).unwrap());
    let workers: Arc<dyn RenderWorkers> = if controlled {
        let pending = pending.clone();
        let filled = filled.clone();
        Arc::new(Unimock::new((
            RenderWorkersMock::capture_parallelism
                .each_call(matching!())
                .returns(parallelism),
            RenderWorkersMock::capture_window
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, limit, task, consumer| {
                    pool.capture_window(
                        limit,
                        task,
                        &mut ReleaseAfter {
                            inner: consumer,
                            release: &release,
                            pending: &pending,
                            filled: &filled,
                            completions: &completions,
                            schedule,
                        },
                    );
                })),
        )))
    } else {
        pool
    };
    let generation = generation(workers, warnings, lengths, move |index| {
        if controlled {
            match index {
                0 => {
                    pending.store(true, Ordering::SeqCst);
                    started.send(()).unwrap();
                    wait.lock().unwrap().recv().unwrap();
                    pending.store(false, Ordering::SeqCst);
                }
                1 => started_wait.lock().unwrap().recv().unwrap(),
                _ => {}
            }
        }
        if let Schedule::ObserveRefill { after } = schedule {
            match index {
                index if (2..=after).contains(&index) => {
                    completion_waits[index - 2].lock().unwrap().recv().unwrap();
                }
                index if index == after + 1 => {
                    observed_refill.store(pending.load(Ordering::SeqCst), Ordering::SeqCst);
                    release_from_job.send(()).unwrap();
                }
                _ => {}
            }
        }
    });
    Fixture {
        generation,
        filled,
        refilled,
    }
}

/// Prepare views with controlled sizes on the supplied capture workers.
pub(super) fn generation(
    workers: Arc<dyn RenderWorkers>,
    warnings: &[usize],
    lengths: &[usize],
    before_render: impl Fn(usize) + Send + Sync + 'static,
) -> Arc<dyn RenderGeneration> {
    let warning_routes = warnings.to_vec();
    let lengths = lengths.to_vec();
    let count = lengths.len();
    let composer = Arc::new(Unimock::new(ComposerMock::compose.each_call(matching!(_))
        .answers_arc(Arc::new(move |_, request| {
            let index: usize = request.entry.metadata.path.parse().unwrap();
            before_render(index);
            let text = body(lengths[index], index as u32 + 1);
            let warnings = if warning_routes.contains(&index) {
                vec![Warning {
                    code: "base-dependencies",
                    subject: WarningSubject::Entry(index.to_string()),
                    message: format!("warning {index}"),
                }]
            } else {
                vec![]
            };
            Ok(Composed {
                tree: parse::html(DeliveredHtml::document(&format!("<!doctype html><html><head><title>{index}</title></head><body><p>{text}</p></body></html>"))),
                usage: CatalogueUsage::Unavailable, warnings, resources: vec![], components: vec![], links: vec![],
            })
        }))));
    generation_with_composer(
        count,
        DeliveryInputs::default(),
        composer,
        Arc::new(MemoryCache::new(0, 0)),
        workers,
    )
}

/// Prepare test views with the supplied composer, cache, and delivery inputs.
pub(super) fn generation_with_composer(
    count: usize,
    inputs: DeliveryInputs,
    composer: Arc<dyn Composer>,
    cache: Arc<dyn RenderCache>,
    workers: Arc<dyn RenderWorkers>,
) -> Arc<dyn RenderGeneration> {
    let entries: Vec<ModelEntry> = (0..count)
        .map(|index| {
            ModelEntry {
        metadata: serde_json::from_value(json!({
            "path": index.to_string(), "title": index.to_string(), "description": "", "tags": [],
            "relatedDocs": [], "isIndex": false, "rootIndex": 0,
            "source": { "path": format!("{index}.html"), "line": 1, "column": 1 },
        })).unwrap(), content: EntryContent::Page,
    }
        })
        .collect();
    let graph = Graph {
        inputs,
        tree: Arc::new(Unimock::new(
            SourceTreeMock::digest
                .each_call(matching!(_))
                .answers(&|_, path| Ok(path.to_string_lossy().into_owned())),
        )),
        composer,
        stylesheets: Arc::new(Unimock::new(())),
        cache,
        workers,
        version: "test".into(),
    };
    graph
        .prepare(
            ResolvedConfig {
                input: Config::default(),
                repo_root: "/repo".into(),
                file: "/repo/mokly.config.json".into(),
                roots: vec![],
                modules: Default::default(),
                authored_inputs: vec![],
            },
            PreparedCatalogue {
                model: CatalogueModel {
                    folders: vec![],
                    color_schemes: vec![ColorScheme::Light],
                    entries,
                    sources: vec![],
                },
                inventory: Default::default(),
                javascript: Default::default(),
                dependency_directories: Default::default(),
                templates: Default::default(),
                documents: Default::default(),
                slot_fragments: Default::default(),
                elements: Default::default(),
                prop_validators: Default::default(),
                warnings: vec![],
            },
            None,
        )
        .unwrap()
}
