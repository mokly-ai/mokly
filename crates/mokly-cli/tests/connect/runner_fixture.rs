//! Run Connect services with the real runner in a temporary checkout.

use std::fs;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_cli::connect::runner::supervisor::ComposedRunner;
use runner_agents::CLAUDE_VERSION;
use tempfile::TempDir;

use super::claude::{self, ClaudeMode};
use super::doubles::{Running, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::serve_double::Started;

pub(super) const UNUSED_GATEWAY: &str = "http://127.0.0.1:9/v1/model/claude";

pub(super) struct Fixture {
    pub(super) run: Running,
    _root: TempDir,
    pub(super) checkout: PathBuf,
    pub(super) checkout_id: String,
    pub(super) executable: PathBuf,
    pub(super) state_file: PathBuf,
}

impl Fixture {
    pub(super) fn start(endpoint: &str, claude: Option<ClaudeMode>) -> Self {
        Self::with_executable(endpoint, claude, "/binary/mokly".into())
    }

    pub(super) fn with_executable(
        endpoint: &str,
        claude: Option<ClaudeMode>,
        executable: PathBuf,
    ) -> Self {
        let root = TempDir::new().unwrap();
        let checkout = root.path().join("checkout");
        fs::create_dir(&checkout).unwrap();
        let mut prepared = prepared(endpoint);
        prepared.checkout.root = checkout.clone();
        prepared.checkout.config = checkout.join("mokly.config.json");
        prepared.bundled.executable = executable.clone();
        let runner = prepared.runner.as_mut().unwrap();
        runner.claude = claude.map(|mode| claude::install(&root.path().join("bin"), mode));
        let state_file = runner.state_file.clone();
        let checkout_id = prepared.checkout_id.clone();
        Self {
            run: Running::start_with_runner(prepared, Arc::new(ComposedRunner::default())),
            _root: root,
            checkout,
            checkout_id,
            executable,
            state_file,
        }
    }
}

pub(super) async fn host(upgrades: Vec<UpgradeReply>) -> TestHost {
    TestHost::start(vec![ExchangeReply::Accept], upgrades).await
}

pub(super) async fn finish(mut run: Running, serve: Started) {
    run.stop.request();
    serve.finish().await;
    assert_eq!((&mut run.task).await.unwrap(), 0);
}

pub(super) fn agent_lines(run: &Running) -> Vec<String> {
    run.output
        .lines(false)
        .into_iter()
        .filter(|line| line.starts_with("Mokly connect agent "))
        .collect()
}

pub(super) fn offered() -> String {
    format!("Mokly connect agent claude {CLAUDE_VERSION}: offered\n")
}
