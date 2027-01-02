//! Build, publish, and Serve select their policies through production composition.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::cancellation::BuildCancellation;
use mokly_cli::grammar::{Common, SidecarSource};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor};
use mokly_cli::version::VERSION;
use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::workers::ComparisonTaskMock;
use mokly_model::message_text::MessageText;
use mokly_sidecar::methods::{Call, ProcessCss};
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::wire::MethodResult;
use mokly_sidecar::workers::Diagnostics;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_runtime::Reporting;
use crate::changes_runtime;
use crate::diagnostic_lines::DiagnosticLines;
use crate::one_shot_runtime::{OneShotOutput, one_shot_services};
use crate::render_runtime::{self, CommandProfile, Services};

use super::ProbeDiagnostics;

#[test]
fn serve_early_renders_stay_on_the_command_capture_pool() {
    let root = TempDir::new().unwrap();
    let workers = serve(root.path()).runtime.workers.clone();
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
    assert_eq!(ids[0], ids[1], "Serve early renders share the capture pool");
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

#[test]
fn only_the_one_shot_runtime_asks_to_end_the_esbuild_service() {
    let root = TempDir::new().unwrap();
    assert_eq!(
        (
            one_shot(root.path()).runtime.end_service,
            serve(root.path()).runtime.end_service
        ),
        (true, false),
        "end_service of the one-shot and Serve runtimes"
    );
}

const PROBE_ROOT: &str = "MOKLY_TEST_COMMAND_PROFILE_ROOT";

#[test]
fn launched_sidecars_receive_their_commands_heap_requests() {
    if let Some(root) = env::var_os(PROBE_ROOT) {
        let root = PathBuf::from(root);
        assert_eq!(
            (
                heap_growth(one_shot(&root), &root),
                heap_growth(serve(&root), &root)
            ),
            (Some("50".into()), None),
            "heap requests in the one-shot and Serve child environments"
        );
        return;
    }
    let root = TempDir::new().unwrap();
    let dist = root.path().join("dist");
    fs::create_dir(&dist).unwrap();
    fs::write(dist.join("sidecar.js"), SIDECAR).unwrap();
    let output = Command::new(env::current_exe().unwrap())
        .args([
            "--exact",
            "command_profile_tests::launched_sidecars_receive_their_commands_heap_requests",
            "--nocapture",
        ])
        .env(PROBE_ROOT, root.path())
        .env("MOKLY_PACKAGE_ROOT", root.path())
        .env("XDG_CACHE_HOME", root.path())
        .env("HOME", root.path())
        .env("LOCALAPPDATA", root.path())
        .env("FIXTURE_MOKLY_VERSION", VERSION)
        .output()
        .unwrap();
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(
        output.status.success() && stdout.contains("1 passed"),
        "sidecar environment probe failed: {}\n{stdout}\n{}",
        output.status,
        String::from_utf8_lossy(&output.stderr)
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
    fn emit(&self, message: &MessageText) {
        eprintln!("{}", message.joined());
    }
}

impl DiagnosticLines for ProbeSidecarDiagnostics {
    fn line(&self, message: &Message) {
        eprintln!("{}", Redactor::default().redact(message));
    }
}

fn heap_growth(services: Services, root: &Path) -> Option<String> {
    let result = services.pool.request(Call::ProcessCss(ProcessCss {
        repository_roots: Vec::new(),
        context: "heap-growth".into(),
        source_root: root.display().to_string(),
        module_resolution: Default::default(),
        postcss: "postcss.mjs".into(),
        source_path: "fixture.css".into(),
        text: ".fixture {}".into(),
    }));
    services.pool.shutdown().unwrap();
    let MethodResult::Css(css) = result.unwrap() else {
        panic!("expected a CSS response with the child environment")
    };
    serde_json::from_str(&css.text).unwrap()
}

const SIDECAR: &str = r#"
const { createInterface } = require("node:readline");
(async () => {
  for await (const line of createInterface({ input: process.stdin })) {
    const { id, method } = JSON.parse(line);
    if (method === "shutdown") process.exit(0);
    const result = method === "hello"
      ? { version: process.env.FIXTURE_MOKLY_VERSION }
      : { text: JSON.stringify(process.env.MOKLY_HEAP_GROWTH_PERCENT ?? null), dependencies: [] };
    process.stdout.write("\x1e" + JSON.stringify({ id, result }) + "\n");
  }
})();
"#;
