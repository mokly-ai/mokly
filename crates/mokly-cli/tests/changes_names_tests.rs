//! Native comparison composition reports exact named entries with isolated caches.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::diagnostic::Warning;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::Builder;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::{BuildChanges, BuildService, CatalogueBuild};
use mokly_cli::cancellation::BuildCancellation;
use mokly_cli::grammar::{Build, Common};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;
use mokly_sidecar::pool::SidecarPool;
use mokly_static::fingerprint::InputTreeMock;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

#[path = "../src/base_dependencies.rs"]
mod base_dependencies;
#[path = "../src/base_dependency_selection.rs"]
mod base_dependency_selection;
#[path = "../src/base_dependency_sources.rs"]
mod base_dependency_sources;
#[path = "../src/base_render_admission.rs"]
mod base_render_admission;
#[path = "../src/bundle_runtime.rs"]
mod bundle_runtime;
#[path = "../src/changes_base.rs"]
mod changes_base;
#[path = "../src/changes_base_late.rs"]
mod changes_base_late;
#[path = "../src/changes_base_sources.rs"]
mod changes_base_sources;
#[path = "../src/changes_freshness.rs"]
mod changes_freshness;
#[path = "../src/changes_runtime.rs"]
mod changes_runtime;
#[path = "../src/changes_source_admission.rs"]
mod changes_source_admission;
#[path = "../src/changes_static.rs"]
mod changes_static;
#[path = "../src/changes_validation_admission.rs"]
#[expect(dead_code, reason = "this probe uses only static preparation")]
mod changes_validation_admission;
#[path = "../src/_tests_/dependency_source_support.rs"]
mod dependency_source_support;
#[path = "../src/diagnostic_lines.rs"]
mod diagnostic_lines;
#[path = "../src/one_shot_runtime.rs"]
mod one_shot_runtime;
#[path = "../src/render_runtime.rs"]
mod render_runtime;
#[path = "../src/serve_eager_diagnostics.rs"]
#[expect(dead_code, reason = "this probe creates no eager Serve task")]
mod serve_eager_diagnostics;
#[path = "../src/serve_eager_events.rs"]
#[expect(dead_code, reason = "this probe creates no eager Serve task")]
mod serve_eager_events;
#[path = "../src/terminal.rs"]
#[expect(dead_code, reason = "this build probe uses only terminal stdout")]
mod terminal;

#[expect(
    dead_code,
    reason = "this probe uses native composition instead of the CLI helper"
)]
mod changes_support;
use changes_support::{base, write};
#[path = "changes_support/command_profile_tests.rs"]
mod command_profile_tests;
#[path = "process_support/parallel.rs"]
mod parallel;

const TEST: &str = "mixed_comparison_names_each_changed_entry";
const CARD: &str = "import {defineComponent} from '@mokly/mokly'; export const card=defineComponent({title:'Card',description:'',relatedDocs:[],props:{},element:'ui-card',propSchema:{type:'object',additionalProperties:false,properties:{}},render:()=> <p className='card'>Before</p>});";
const HOME: &str = "---\ntitle: Home\n---\n<h1 class=\"html-title\">Before</h1><ui-card></ui-card>";

#[test]
fn mixed_comparison_names_each_changed_entry() {
    if let Some(root) = env::var_os("MOKLY_TEST_COMPARISON_ROOT") {
        inspect(&PathBuf::from(root));
        return;
    }
    let cases = ["none", "html", "react", "css", "all"].map(|change| (change.to_owned(), change));
    parallel::each(cases, |change| {
        let root = base(&[
            (
                "mokly.config.json",
                r#"{"review":{"base":"fixture-base"},"stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
            ),
            ("specs/card.mockup.tsx", CARD),
            ("specs/home.screen.html", HOME),
            ("style.css", ".html-title{color:red}"),
        ]);
        let modules = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../node_modules");
        #[cfg(unix)]
        std::os::unix::fs::symlink(modules, root.path().join("node_modules")).unwrap();
        #[cfg(windows)]
        std::os::windows::fs::symlink_dir(modules, root.path().join("node_modules")).unwrap();
        if matches!(change, "html" | "all") {
            write(
                root.path(),
                "specs/home.screen.html",
                &HOME.replace("Before", "After"),
            );
        }
        if matches!(change, "react" | "all") {
            write(
                root.path(),
                "specs/card.mockup.tsx",
                &CARD.replace("Before", "After"),
            );
        }
        if matches!(change, "css" | "all") {
            write(root.path(), "style.css", ".html-title{color:blue}");
        }
        let expected = match change {
            "none" => vec![],
            "react" => vec!["card"],
            "all" => vec!["card", "home"],
            _ => vec!["home"],
        };
        let cache = TempDir::new().unwrap();
        let output = Command::new(env::current_exe().unwrap())
            .args(["--exact", TEST, "--nocapture"])
            .env("MOKLY_TEST_COMPARISON_ROOT", root.path())
            .env(
                "MOKLY_TEST_EXPECTED_CHANGES",
                serde_json::to_string(&expected).unwrap(),
            )
            .env("XDG_CACHE_HOME", cache.path())
            .env("HOME", cache.path())
            .env("LOCALAPPDATA", cache.path())
            .env_remove("MOKLY_SIDECAR_TIMEOUT_MS")
            .env_remove("MOKLY_SIDECARS")
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{change}: {}\n{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
    });
}

fn inspect(root: &Path) {
    let common = Common {
        config: env::var("MOKLY_TEST_CONFIG").ok(),
        base: env::var("MOKLY_TEST_BASE").ok(),
        sidecars: Some(1),
        ..Common::default()
    };
    let tree = Arc::new(WorkingTree);
    let loader = Arc::new(Loader { tree: tree.clone() });
    let config = loader.load(root, common.config.as_deref()).unwrap();
    let cancellation = Arc::new(BuildCancellation::new(Arc::new(Unimock::new(()))));
    let diagnostics = Arc::new(ProbeDiagnostics::default());
    let reports = Arc::default();
    let services = one_shot_runtime::one_shot_services(
        tree.clone(),
        root,
        &config.repo_root,
        &common,
        cancellation.clone(),
        render_runtime::cache(),
        one_shot_runtime::OneShotOutput {
            phases: diagnostics.clone(),
            style: Style {
                mode: Mode::Plain,
                color: false,
                ascii: true,
                columns: 120,
            },
            redactor: Arc::new(Redactor::default()),
            base_reports: Arc::clone(&reports),
        },
    )
    .unwrap();
    let service: &dyn BuildService = &CatalogueBuild {
        early: None,
        inputs: None,
        changes: changes_runtime::service(
            &services,
            Arc::new(Unimock::new(
                InputTreeMock::verify
                    .each_call(matching!())
                    .answers(&|_| Ok(())),
            )),
            cancellation.clone(),
            changes_runtime::pin(
                &config,
                &Build {
                    common: common.clone(),
                    out: None,
                    strict: true,
                    no_changes: false,
                },
                cancellation.clone(),
            )
            .unwrap(),
            diagnostics.clone(),
            None,
            reports,
        ),
        cancellation,
        config: loader,
        catalogue: Arc::new(Builder {
            tree: tree.clone(),
            discovery: Arc::new(Discoverer { tree }),
            definitions: services.runtime.clone(),
        }),
        graphs: services.runtime.clone(),
    };
    let result = service.run(
        root,
        &Build {
            common,
            out: None,
            strict: true,
            no_changes: false,
        },
    );
    services.pool.shutdown().unwrap();
    let summary = result.unwrap();
    assert_eq!(
        *diagnostics.steps.lock().unwrap(),
        [
            Step::Reading,
            Step::Extracting,
            Step::Rendering,
            Step::Comparing
        ]
    );
    assert!(summary.warnings.is_empty(), "{:?}", summary.warnings);
    let BuildChanges::Ready(changes) = summary.changes else {
        panic!("{:?}", summary.changes)
    };
    let mut names: Vec<_> = changes
        .entries
        .iter()
        .filter(|entry| entry.included)
        .map(|entry| entry.path.clone())
        .collect();
    names.sort();
    let expected: Vec<String> =
        serde_json::from_str(&env::var("MOKLY_TEST_EXPECTED_CHANGES").unwrap()).unwrap();
    if let Some(path) = env::var_os("MOKLY_TEST_REVIEW_OUTPUT") {
        fs::write(path, serde_json::to_vec_pretty(&changes.review).unwrap()).unwrap();
    }
    if env::var_os("MOKLY_TEST_CHANGED_SUBSET").is_some() {
        assert!(!expected.is_empty());
        for name in expected {
            assert!(
                names.contains(&name),
                "expected changed entry {name}: {names:?}"
            );
        }
    } else {
        assert_eq!(names, expected);
    }
    assert_eq!(names.len(), changes.counts.changes);
    println!(
        "Changed entries: {}",
        serde_json::to_string(&names).unwrap()
    );
}

#[derive(Default)]
struct ProbeDiagnostics {
    steps: Mutex<Vec<Step>>,
}
impl Phases for ProbeDiagnostics {
    fn note(&self, message: &SafeText) {
        print!("{message}");
    }
    fn start(&self, phase: Phase) {
        assert!(matches!(phase, Phase::Comparing(_)));
    }
    fn step(&self, step: Step) {
        self.steps.lock().unwrap().push(step);
    }
    fn render_count(&self, _: RenderCount) {}
    fn diagnostic(&self, message: &Message) {
        eprintln!("{}", Redactor::default().redact(message));
    }
    fn warnings(&self, warnings: &[Warning]) {
        assert!(warnings.is_empty());
    }
    fn changes(&self, _: &BuildChanges) {}
}
