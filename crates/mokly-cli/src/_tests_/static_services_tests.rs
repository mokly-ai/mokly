//! A build that was cancelled before its pool registration runs no main file.

use std::fs;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::BuildError;
use mokly_cli::cancellation::{BuildCancellation, Cancellation};
use mokly_cli::grammar::Common;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_cli::static_admission::StorybookRoots;
use mokly_sidecar::process_clock::SystemClock;
use tempfile::TempDir;

use super::BuildServices;
use crate::one_shot::{Lines, command_output};
use crate::render_runtime;
use crate::static_runtime::Context;
use crate::terminal::SystemTerminal;

#[test]
fn a_signal_before_the_pool_registration_runs_no_main_file() {
    let root = TempDir::new().unwrap();
    fs::create_dir(root.path().join(".storybook")).unwrap();
    fs::write(root.path().join(".storybook/main.ts"), "").unwrap();
    fs::write(
        root.path().join("mokly.config.json"),
        r#"{"roots":[{}],"storybook":".storybook"}"#,
    )
    .unwrap();
    let tree = Arc::new(WorkingTree);
    let config = Loader { tree: tree.clone() }
        .load(root.path(), None)
        .unwrap();
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: true,
        columns: 120,
    };
    let redactor = Arc::new(Redactor::default());
    let (progress, terminal) = command_output(&style, false, Arc::new(SystemTerminal::default()));
    let cancellation = Arc::new(BuildCancellation::new(Arc::new(SystemClock::new())));
    cancellation.interrupt();
    let context = Context {
        style: style.clone(),
        redactor: redactor.clone(),
        cancellation,
        pool: Arc::new(Mutex::new(None)),
        phases: Arc::new(Lines::new(
            style,
            redactor,
            terminal,
            root.path().into(),
            progress,
        )),
        cache: render_runtime::cache(),
    };
    let common = Common {
        sidecars: Some(1),
        ..Common::default()
    };
    let services = BuildServices::new(root.path(), &common, &context, tree);
    assert!(matches!(
        services.expand(config),
        Err(BuildError::Cancelled)
    ));
    assert!(context.pool.lock().unwrap().is_some());
}
