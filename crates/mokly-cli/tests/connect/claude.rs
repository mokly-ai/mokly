//! Install a version-matched Claude stub in each test's own directory.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use runner_agents::CLAUDE_VERSION;
use serde_json::Value;

/// What the stub does after starting a turn.
pub(super) enum ClaudeMode {
    /// Report success as soon as the prompt arrives.
    Complete,
    /// Invoke both runner helpers and `gh` before reporting success.
    Helpers,
    /// Keep the turn open until the runner stops the stub.
    Hold,
    /// Ignore SIGTERM and keep the turn open after stdin closes.
    HoldAfterEof(u16),
}

/// Make an executable stub with the requested turn behavior.
pub(super) fn install(bin: &Path, mode: ClaudeMode) -> PathBuf {
    fs::create_dir_all(bin).unwrap();
    let path = bin.join("claude");
    let monitor_port = match mode {
        ClaudeMode::HoldAfterEof(port) => port.to_string(),
        _ => "None".to_owned(),
    };
    let source = include_str!("fixtures/claude.py")
        .replace("@CLAUDE_VERSION@", CLAUDE_VERSION)
        .replace(
            "@EXERCISE_HELPERS@",
            python_bool(matches!(mode, ClaudeMode::Helpers)),
        )
        .replace(
            "@HOLD_TURN@",
            python_bool(matches!(
                mode,
                ClaudeMode::Hold | ClaudeMode::HoldAfterEof(_)
            )),
        )
        .replace("@MONITOR_PORT@", &monitor_port);
    fs::write(&path, source).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
    path
}

fn python_bool(enabled: bool) -> &'static str {
    if enabled { "True" } else { "False" }
}

/// Read what the stub saw during its latest turn in this checkout.
pub(super) fn record(checkout: &Path) -> Value {
    serde_json::from_slice(&fs::read(checkout.join(".claude-launch.json")).unwrap()).unwrap()
}
