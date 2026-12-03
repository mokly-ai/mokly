//! The Node supervisor's terminal records and process-group behavior on POSIX.

#![cfg(unix)]
#![allow(clippy::expect_used)]

use std::fs;
use std::path::Path;
use std::process::{Output, Stdio};
use std::time::Duration;

use tempfile::tempdir;
use tokio::process::Command;
use tokio::time::timeout;

const CRATE_DIR: &str = env!("CARGO_MANIFEST_DIR");
const HANG_GUARD: Duration = Duration::from_secs(20);
const RECORD_FILES: [&str; 3] = ["stdout", "stderr", "exit"];

#[tokio::test]
async fn records_the_exit_and_both_output_streams() {
    let root = tempdir().expect("create supervisor test directory");
    let attempt = root.path().join("attempt");
    let output = run(supervisor(&attempt, None).args([
        "-e",
        r#"process.stdout.write("out"); process.stderr.write("err"); process.exitCode = 7;"#,
    ]))
    .await;

    assert_exit(&output, 0);
    assert_eq!(records(&attempt), ["out", "err", "7\n"]);
}

#[tokio::test]
async fn refuses_an_existing_attempt_directory_without_replacing_its_records() {
    let root = tempdir().expect("create supervisor test directory");
    let attempt = root.path().join("attempt");
    fs::create_dir(&attempt).expect("create the existing attempt directory");
    let previous = ["out", "err", "7\n"];
    for (file, value) in RECORD_FILES.into_iter().zip(previous) {
        fs::write(attempt.join(file), value).expect("seed the previous record");
    }

    let output =
        run(supervisor(&attempt, None).args(["-e", r#"process.stdout.write("duplicate");"#])).await;

    assert_exit(&output, 1);
    assert_eq!(records(&attempt), previous);
}

#[tokio::test]
async fn timeout_stops_the_process_group_and_records_its_drained_output() {
    let root = tempdir().expect("create supervisor test directory");
    let attempt = root.path().join("attempt");
    let fixture = Path::new(CRATE_DIR).join("tests/fixtures/publish_supervisor_fixture.mjs");
    let output = run(supervisor(&attempt, Some(&fixture))
        .arg(&fixture)
        .arg("publish")
        .arg(root.path()))
    .await;

    assert_exit(&output, 0);
    assert_eq!(
        records(&attempt),
        ["descendant out", "descendant err", "timeout\n"]
    );
    let pids = fs::read_to_string(root.path().join("publish-pids")).expect("read readiness PIDs");
    let pids: Vec<u32> = pids
        .split_whitespace()
        .map(|pid| pid.parse().expect("parse live process ID"))
        .collect();
    assert_eq!(pids.len(), 2, "expected the publish leader and descendant");
    for pid in pids {
        assert_stopped(pid).await;
    }
}

fn supervisor(attempt: &Path, preload: Option<&Path>) -> Command {
    let mut command = Command::new("node");
    if let Some(preload) = preload {
        command.arg("--import").arg(preload);
    }
    command
        .arg(Path::new(CRATE_DIR).join("src/publish_supervisor.mjs"))
        .arg("supervise")
        .arg(attempt)
        .args(["15000", "node"])
        .env_remove("NODE_TEST_CONTEXT")
        .process_group(0)
        .kill_on_drop(true)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    command
}

async fn run(command: &mut Command) -> Output {
    let child = command
        .spawn()
        .expect("start publish supervisor (requires node on PATH)");
    timeout(HANG_GUARD, child.wait_with_output())
        .await
        .expect("publish supervisor did not exit")
        .expect("wait for publish supervisor")
}

fn assert_exit(output: &Output, code: i32) {
    assert_eq!(
        output.status.code(),
        Some(code),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

fn records(attempt: &Path) -> [String; 3] {
    RECORD_FILES.map(|file| fs::read_to_string(attempt.join(file)).expect("read publish record"))
}

async fn assert_stopped(pid: u32) {
    let mut command = Command::new("ps");
    command
        .args(["-o", "stat=", "-p", &pid.to_string()])
        .kill_on_drop(true);
    let output = timeout(HANG_GUARD, command.output())
        .await
        .expect("process state check did not exit")
        .expect("read publish process state with ps");
    let state = String::from_utf8_lossy(&output.stdout);
    let absent = output.status.code() == Some(1) && state.is_empty() && output.stderr.is_empty();
    assert!(
        absent || (output.status.success() && state.trim_start().starts_with('Z')),
        "publish process {pid} still running or unreadable: {:?}, {state:?}, {}",
        output.status,
        String::from_utf8_lossy(&output.stderr)
    );
}
