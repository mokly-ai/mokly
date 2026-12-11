//! Run the `gh` helper of the real binary outside a turn.

use std::env;
use std::io;
use std::process::Command;

use serde_json::{Value, json};
use tempfile::TempDir;

use super::gh;
use super::process_path::{Tool, child_path_entries};

/// A stand-in for an inherited GitHub login. It is no token.
const MARKER: &str = "inherited-login-marker";

#[test]
fn connect_gh_helper_outside_a_turn_runs_gh_with_no_github_login_and_its_exit_status() {
    let home = TempDir::new().unwrap();
    let real = gh::install(&home.path().join("bin"), 7);
    let path = env::join_paths(child_path_entries(home.path(), None, &[Tool::Python])).unwrap();

    let output = Command::new(env!("CARGO_BIN_EXE_mokly"))
        .env_clear()
        .env("PATH", path)
        .env("GH_TOKEN", MARKER)
        .env("GITHUB_TOKEN", MARKER)
        .args(["connect", "--runner-helper", "gh"])
        .arg(&real)
        .args(["first argument", "it's \"second\""])
        .output()
        .unwrap();

    assert_eq!(
        (
            output.status.code(),
            String::from_utf8_lossy(&output.stderr)
        ),
        (Some(7), "".into())
    );
    assert_eq!(
        serde_json::from_slice::<Value>(&output.stdout).unwrap(),
        json!({
            "args": ["first argument", "it's \"second\""],
            "GH_TOKEN": null,
            "GITHUB_TOKEN": null,
        })
    );
}

#[test]
fn connect_gh_helper_prints_one_error_line_and_fails_when_gh_cannot_start() {
    let home = TempDir::new().unwrap();
    let missing = home.path().join("bin").join("gh");

    let output = Command::new(env!("CARGO_BIN_EXE_mokly"))
        .env_clear()
        .args(["connect", "--runner-helper", "gh"])
        .arg(&missing)
        .arg("status")
        .output()
        .unwrap();

    let cause = io::Error::from_raw_os_error(libc::ENOENT);
    assert_eq!(
        (
            output.status.code(),
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        ),
        (
            Some(1),
            "".into(),
            format!("[mokly-cli/connect] gh could not start: {cause}\n").into()
        )
    );
}
