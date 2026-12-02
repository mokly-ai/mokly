//! Build, publish, and Serve select their policies through production composition.

use std::path::Path;
use std::sync::{Arc, Mutex};
use std::thread;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::cancellation::BuildCancellation;
use mokly_cli::grammar::{Common, SidecarSource};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::workers::ComparisonTaskMock;
use mokly_sidecar::workers::Diagnostics;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_runtime::Reporting;
use crate::changes_runtime;
use crate::one_shot_runtime::{OneShotOutput, one_shot_services};
use crate::render_runtime::{self, CommandProfile, Services};

use super::ProbeDiagnostics;

#[test]
fn one_shot_early_renders_use_separate_threads() {
    let root = TempDir::new().unwrap();
    let workers = one_shot(root.path()).runtime.workers.clone();
    let ids = Arc::new(Mutex::new(Vec::new()));
    let recorded = ids.clone();
    let early = Unimock::new(ComparisonTaskMock::run.some_call(matching!(0)).answers_arc(
        Arc::new(move |_, _| {
            recorded.lock().unwrap().push(thread::current().id());
        }),
    ));
    let recorded = ids.clone();
    let prefetch_workers = workers.clone();
    let capture = Unimock::new(ComparisonTaskMock::run.some_call(matching!(0)).answers_arc(
        Arc::new(move |_, _| {
            recorded.lock().unwrap().push(thread::current().id());
            // A call from its own worker runs inline when the pool is shared.
            prefetch_workers.prefetch_tasks(1, &early);
        }),
    ));
    let mut consumer = Unimock::new((
        CaptureConsumerMock::admit
            .each_call(matching!(_))
            .answers(&|_, index| index == 0),
        CaptureConsumerMock::complete
            .some_call(matching!(0))
            .returns(true),
    ));
    workers.capture_window(1, &capture, &mut consumer);
    let ids = ids.lock().unwrap();
    assert_ne!(
        ids[0], ids[1],
        "one-shot early renders must leave the capture pool"
    );
}

#[test]
fn command_pools_apply_their_render_limits() {
    let root = TempDir::new().unwrap();
    assert_eq!(
        (
            one_shot(root.path()).pool.render_limit(),
            serve(root.path()).pool.render_limit()
        ),
        (None, Some(500)),
        "render limits of the one-shot and Serve pools"
    );
}

fn one_shot(root: &Path) -> Services {
    one_shot_services(
        Arc::new(WorkingTree),
        root,
        root,
        &common(),
        Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        render_runtime::cache(),
        OneShotOutput {
            phases: Arc::new(ProbeDiagnostics::default()),
            style: style(),
            redactor: Arc::new(Redactor::default()),
        },
    )
    .unwrap()
}

fn serve(root: &Path) -> Services {
    Services::with_profile(
        Arc::new(WorkingTree),
        root,
        root,
        &common(),
        Arc::new(ProbeSidecarDiagnostics),
        Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        render_runtime::cache(),
        Reporting {
            mode: Mode::Plain,
            directory: changes_runtime::reporter(
                Arc::new(ProbeDiagnostics::default()),
                style(),
                Arc::new(Redactor::default()),
            ),
        },
        None,
        CommandProfile::Serve,
    )
    .unwrap()
}

fn common() -> Common {
    Common {
        sidecars: Some(1),
        sidecar_source: SidecarSource::Explicit,
        ..Common::default()
    }
}

fn style() -> Style {
    Style {
        mode: Mode::Plain,
        color: false,
        ascii: true,
        columns: 120,
    }
}

struct ProbeSidecarDiagnostics;

impl Diagnostics for ProbeSidecarDiagnostics {
    fn emit(&self, message: &str) {
        eprintln!("{message}");
    }
}
