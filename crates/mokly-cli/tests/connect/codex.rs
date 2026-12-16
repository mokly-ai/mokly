//! Install a version-matched Codex stub for the runner's version probe.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use runner_agents::CODEX_VERSION;

pub(super) fn install(bin: &Path) -> PathBuf {
    let path = bin.join("codex");
    let source = include_str!("fixtures/codex.sh").replace("@CODEX_VERSION@", CODEX_VERSION);
    fs::write(&path, source).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
    path
}
