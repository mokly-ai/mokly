//! A forced interruption waits for installation and cleanup to finish.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::Warning;
use mokly_compare::comparison_steps::Step;
use mokly_sidecar::workers::ClockMock;
use mokly_static::error::Result;
use mokly_static::stage_writer::StageWriter;
use mokly_static::transaction::{self, Transaction};
use unimock::{MockFn, Unimock, matching};

use crate::build::BuildChanges;
use crate::cancellation::{BuildCancellation, Cancellation};
use crate::redaction::{Message, SafeText};
use crate::static_build::{Phase, Phases, RenderCount, Request, StaticBuild};

use super::mocks::mocks_with_cancellation;
use super::support::{Case, config, options};

struct Interrupting {
    inner: Unimock,
    cancellation: Arc<dyn Cancellation>,
    cleanup: bool,
}

impl Interrupting {
    fn interrupt_twice(&self) {
        assert!(!self.cancellation.interrupt());
        assert!(
            !self.cancellation.interrupt(),
            "forced exit must wait for output settlement"
        );
    }
}

impl Transaction for Interrupting {
    fn output(&self) -> &Path {
        self.inner.output()
    }
    fn recovery_path(&self) -> &Path {
        self.inner.recovery_path()
    }
    fn protect(&mut self, paths: Vec<PathBuf>) -> Result<()> {
        self.inner.protect(paths)
    }
    fn protect_roots(&mut self, roots: Vec<PathBuf>, inputs: Vec<PathBuf>) -> Result<()> {
        self.inner.protect_roots(roots, inputs)
    }
    fn open_stage(&self, cancellation: Arc<dyn transaction::Cancellation>) -> Result<StageWriter> {
        self.inner.open_stage(cancellation)
    }
    fn install(&self, cancellation: &dyn transaction::Cancellation) -> Result<()> {
        self.interrupt_twice();
        self.inner.install(cancellation)
    }
    fn abandon(&self) -> Result<()> {
        assert!(self.cleanup);
        self.interrupt_twice();
        self.inner.abandon()
    }
}

/// Two interruptions arrive while the warning list prints.
struct InterruptedWarnings {
    inner: Arc<dyn Phases>,
    cancellation: Arc<dyn Cancellation>,
}

impl Phases for InterruptedWarnings {
    fn start(&self, phase: Phase) {
        self.inner.start(phase);
    }
    fn step(&self, step: Step) {
        self.inner.step(step);
    }
    fn render_count(&self, count: RenderCount) {
        self.inner.render_count(count);
    }
    fn diagnostic(&self, message: &Message) {
        self.inner.diagnostic(message);
    }
    fn note(&self, message: &SafeText) {
        self.inner.note(message);
    }
    fn warnings(&self, warnings: &[Warning]) {
        assert!(!self.cancellation.interrupt());
        assert!(
            self.cancellation.interrupt(),
            "forced exit must not wait for the terminal"
        );
        self.inner.warnings(warnings);
    }
    fn changes(&self, changes: &BuildChanges) {
        self.inner.changes(changes);
    }
}

fn run(cleanup: bool) {
    let cancellation: Arc<dyn Cancellation> =
        Arc::new(BuildCancellation::new(Arc::new(Unimock::new((
            ClockMock::now_ms.next_call(matching!()).returns(0_u64),
            ClockMock::now_ms.next_call(matching!()).returns(1_000_u64),
            ClockMock::now_ms.next_call(matching!()).returns(2_000_u64),
        )))));
    let (builder, inner) = mocks_with_cancellation(
        Case {
            fail: if cleanup { "render" } else { "" },
            ..Default::default()
        },
        Arc::new(Mutex::new(Vec::new())),
        Some(cancellation.clone()),
    );
    let mut transaction = Interrupting {
        inner,
        cancellation: cancellation.clone(),
        cleanup,
    };
    let config = config();
    let options = options();
    let result = builder.build(
        Request {
            cwd: Path::new("/repo"),
            config: &config,
            options: &options,
            viewer: vec![],
            publication: None,
        },
        &mut transaction,
    );
    assert_eq!(result.is_err(), cleanup);
    assert!(cancellation.requested());
    assert!(
        cancellation.interrupt(),
        "settlement must release forced exit"
    );
}

#[test]
fn installation_defers_forced_exit() {
    run(false);
}

#[test]
fn abandoned_output_cleanup_defers_forced_exit() {
    run(true);
}

#[test]
fn a_blocked_warning_list_does_not_defer_forced_exit() {
    let cancellation: Arc<dyn Cancellation> =
        Arc::new(BuildCancellation::new(Arc::new(Unimock::new((
            ClockMock::now_ms.next_call(matching!()).returns(0_u64),
            ClockMock::now_ms.next_call(matching!()).returns(1_000_u64),
        )))));
    let (mut builder, mut transaction) = mocks_with_cancellation(
        Case {
            warnings: true,
            ..Default::default()
        },
        Arc::new(Mutex::new(Vec::new())),
        Some(cancellation.clone()),
    );
    builder.phases = Arc::new(InterruptedWarnings {
        inner: builder.phases,
        cancellation,
    });
    let config = config();
    let options = options();
    let result = builder.build(
        Request {
            cwd: Path::new("/repo"),
            config: &config,
            options: &options,
            viewer: vec![],
            publication: None,
        },
        &mut transaction,
    );
    assert!(result.is_ok(), "{result:?}");
}
