//! Install a version-matched Claude stub in each test's own directory.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use runner_agents::CLAUDE_VERSION;
use serde_json::Value;

/// Make a stub that can also invoke the two Mokly helper commands.
pub(super) fn install(bin: &Path, exercise_helpers: bool) -> PathBuf {
    fs::create_dir_all(bin).unwrap();
    let path = bin.join("claude");
    let source = include_str!("fixtures/claude.py")
        .replace("@CLAUDE_VERSION@", CLAUDE_VERSION)
        .replace(
            "@EXERCISE_HELPERS@",
            if exercise_helpers { "True" } else { "False" },
        );
    fs::write(&path, source).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
    path
}

/// Read what the stub saw during its latest turn in this checkout.
pub(super) fn record(checkout: &Path) -> Value {
    serde_json::from_slice(&fs::read(checkout.join(".claude-launch.json")).unwrap()).unwrap()
}
