//! The connect launcher script, run by Node.js on POSIX: the environment of
//! the child, its detached session, the PID file, the log and the stop of the
//! connect that an earlier start left running.

#![cfg(unix)]
#![allow(clippy::expect_used, clippy::unwrap_used)]

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::{Output, Stdio};
use std::time::Duration;

use tempfile::tempdir;
use tokio::io::AsyncReadExt;
use tokio::net::UnixListener;
use tokio::process::Command;
use tokio::time::timeout;

const LAUNCHER: &str = include_str!("../src/connect_launcher.mjs");
const FIXTURE: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/tests/fixtures/connect_child.mjs"
);
const HANG_GUARD: Duration = Duration::from_secs(20);
const FIXED_PATH: &str = "/usr/local/bin:/usr/bin:/bin";
const CODE: &str = "code-for-the-test";
const ENDPOINT: &str = "https://api.mokly.test/v1/connect/exchange";

#[tokio::test]
async fn a_start_filters_the_environment_detaches_and_stops_the_earlier_connect() {
    let root = tempdir().expect("create the launcher test folder");
    let (state, home) = (root.path().join("state"), root.path().join("home"));
    fs::create_dir(&home).expect("create the home folder");
    let socket = root.path().join("ready.sock");
    let listener = UnixListener::bind(&socket).expect("listen for readiness");
    let node = node().await;
    let (first, second) = (root.path().join("first"), root.path().join("second"));

    let output = launch(&state, &home, &node, &["wait", path(&socket), path(&first)]).await;
    assert_exit(&output, 0);
    let earlier = ready(&listener).await;
    let canonical_home = fs::canonicalize(&home).expect("resolve the home folder");
    let expected = format!(
        "cwd {}\nargs [\"wait\",\"{}\",\"{}\"]\nHOME {}\nPATH {FIXED_PATH}\n\
         MOKLY_CONNECT_CODE {CODE}\nMOKLY_ENDPOINT {ENDPOINT}\nKEEP_ME kept\nloader \n",
        canonical_home.display(),
        path(&socket),
        path(&first),
        path(&home),
    );
    assert_eq!(read(&first), expected);
    assert_eq!(read(&state.join("connect.pid")), format!("{earlier}\n"));
    assert_eq!(group(earlier).await, earlier.to_string());
    assert_eq!(mode(&state), 0o700);
    assert_eq!(mode(&state.join("connect.pid")), 0o600);
    assert_eq!(mode(&state.join("connect.log")), 0o600);

    let output = launch(
        &state,
        &home,
        &node,
        &["record", path(&socket), path(&second)],
    )
    .await;
    assert_exit(&output, 0);
    assert_stopped(earlier).await;
    let later = ready(&listener).await;
    assert_eq!(read(&state.join("connect.pid")), format!("{later}\n"));
    assert_eq!(
        read(&state.join("connect.log")),
        "wait out\nwait err\nrecord out\nrecord err\n"
    );
}

#[tokio::test]
async fn a_program_that_cannot_start_fails_the_launcher_and_writes_no_pid_file() {
    let root = tempdir().expect("create the launcher test folder");
    let (state, home) = (root.path().join("state"), root.path().join("home"));
    fs::create_dir(&home).expect("create the home folder");
    let missing = root.path().join("missing");
    let output = launch(&state, &home, path(&missing), &[]).await;
    assert_exit(&output, 1);
    assert!(!state.join("connect.pid").exists());
}

/// The absolute Node.js of `PATH`, because the launcher gives its child a fixed `PATH`.
async fn node() -> String {
    let mut command = Command::new("node");
    command.args(["-p", "process.execPath"]).kill_on_drop(true);
    let output = timeout(HANG_GUARD, command.output())
        .await
        .expect("node did not exit")
        .expect("run node (requires node on PATH)");
    String::from_utf8(output.stdout)
        .expect("read the node path")
        .trim()
        .to_owned()
}

/// Run the launcher to its exit with loader variables and the code in its environment.
async fn launch(state: &Path, home: &Path, program: &str, child: &[&str]) -> Output {
    let mut command = Command::new("node");
    command
        .args(["--input-type=module", "--eval", LAUNCHER, "--"])
        .arg(state)
        .arg(home)
        .args([FIXED_PATH, program, FIXTURE])
        .args(child)
        .env("LD_MOKLY_TEST", "1")
        .env("DYLD_MOKLY_TEST", "1")
        .env("MOKLY_CONNECT_CODE", CODE)
        .env("MOKLY_ENDPOINT", ENDPOINT)
        .env("KEEP_ME", "kept")
        .kill_on_drop(true)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    timeout(HANG_GUARD, command.output())
        .await
        .expect("the launcher did not exit")
        .expect("run the launcher")
}

/// Accept the readiness message of a child and return its process ID.
async fn ready(listener: &UnixListener) -> u32 {
    let (mut stream, _) = timeout(HANG_GUARD, listener.accept())
        .await
        .expect("the child did not report readiness")
        .expect("accept readiness");
    let mut message = String::new();
    timeout(HANG_GUARD, stream.read_to_string(&mut message))
        .await
        .expect("the child did not finish its message")
        .expect("read readiness");
    message.parse().expect("parse the child's process ID")
}

/// The process group of a running process, as `ps` reports it.
async fn group(pid: u32) -> String {
    let output = ps(&["-o", "pgid=", "-p", &pid.to_string()]).await;
    String::from_utf8_lossy(&output.stdout).trim().to_owned()
}

/// A stopped process is absent, or a zombie that waits for its reaper.
async fn assert_stopped(pid: u32) {
    let output = ps(&["-o", "stat=", "-p", &pid.to_string()]).await;
    let state = String::from_utf8_lossy(&output.stdout);
    let absent = output.status.code() == Some(1) && state.is_empty();
    assert!(
        absent || state.trim_start().starts_with('Z'),
        "process {pid} still runs: {state:?}"
    );
}

async fn ps(args: &[&str]) -> Output {
    let mut command = Command::new("ps");
    command.args(args).kill_on_drop(true);
    timeout(HANG_GUARD, command.output())
        .await
        .expect("ps did not exit")
        .expect("run ps")
}

fn assert_exit(output: &Output, code: i32) {
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert_eq!(output.status.code(), Some(code), "{stderr}");
}

fn read(file: &Path) -> String {
    fs::read_to_string(file).expect("read a launcher file")
}

fn mode(file: &Path) -> u32 {
    fs::metadata(file)
        .expect("read a mode")
        .permissions()
        .mode()
        & 0o777
}

fn path(file: &Path) -> &str {
    file.to_str().expect("a UTF-8 test path")
}
