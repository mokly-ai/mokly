//! Check which PATH entries can supply agent programs to Connect.

use std::env;
use std::path::PathBuf;

use mokly_cli::connect::runner::settings::{AgentLookup, PathAgent};
use tempfile::TempDir;

use super::claude::{self, ClaudeMode};
use super::codex;

#[test]
fn connect_agent_lookup_accepts_only_absolute_path_entries() {
    let bin = TempDir::new().unwrap();
    let claude = claude::install(bin.path(), ClaudeMode::Complete);
    let codex = codex::install(bin.path());
    let absolute = bin.path().canonicalize().unwrap();
    let up_to_root: PathBuf = env::current_dir()
        .unwrap()
        .ancestors()
        .skip(1)
        .map(|_| "..")
        .collect();
    let relative = up_to_root.join(absolute.strip_prefix("/").unwrap());
    let lookup: &dyn AgentLookup = &PathAgent;
    for (name, executable) in [("claude", claude), ("codex", codex)] {
        let executable = executable.canonicalize().unwrap();
        assert_eq!(relative.join(name).canonicalize().unwrap(), executable);
        assert_eq!(lookup.find(name, relative.as_os_str()), None, "{name}");
        assert_eq!(
            lookup.find(name, absolute.as_os_str()),
            Some(executable),
            "{name}"
        );
    }
}
