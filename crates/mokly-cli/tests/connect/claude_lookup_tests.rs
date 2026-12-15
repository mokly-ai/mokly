//! Check which PATH entries can supply the Claude executable to Connect.

use std::env;
use std::path::PathBuf;

use mokly_cli::connect::runner::settings::{ClaudeLookup, PathClaude};
use tempfile::TempDir;

use super::claude::{self, ClaudeMode};

#[test]
fn connect_claude_lookup_accepts_only_absolute_path_entries() {
    let bin = TempDir::new().unwrap();
    let executable = claude::install(bin.path(), ClaudeMode::Complete)
        .canonicalize()
        .unwrap();
    let absolute = executable.parent().unwrap();
    let up_to_root: PathBuf = env::current_dir()
        .unwrap()
        .ancestors()
        .skip(1)
        .map(|_| "..")
        .collect();
    let relative = up_to_root.join(absolute.strip_prefix("/").unwrap());
    assert_eq!(relative.join("claude").canonicalize().unwrap(), executable);

    let lookup: &dyn ClaudeLookup = &PathClaude;
    assert_eq!(lookup.find(relative.as_os_str()), None);
    assert_eq!(lookup.find(absolute.as_os_str()), Some(executable));
}
