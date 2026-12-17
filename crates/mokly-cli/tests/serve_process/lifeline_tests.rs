//! A host's lifeline on standard input stops JSON Serve, and only a pipe can carry one.

use std::io::pipe;
use std::process::Stdio;
use std::time::Duration;

use mokly_model::namespace::viewer;
use rustix::process::{Pid, Signal, kill_process};
use serde_json::Value;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::{Child, ChildStdout};

use super::cache::Cache;
use super::fixture;

#[path = "../process_support/nonblocking_pipe.rs"]
mod nonblocking_pipe;

use self::nonblocking_pipe::{assert_blocking, set_nonblocking};

/// The hang guard of each awaited Serve event. It is no speed contract.
const GUARD: Duration = Duration::from_secs(30);

/// The warning for a lifeline request whose standard input is not a pipe.
const NO_PIPE: &str = "[mokly/warning] MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.";

#[tokio::test]
async fn json_serve_with_a_nonblocking_lifeline_stops_when_the_pipe_ends() {
    let root = TempDir::new().unwrap();
    let cache = Cache::new();
    let (child_stdin, lifeline) = pipe().unwrap();
    set_nonblocking(&child_stdin);
    let stdin_probe = child_stdin.try_clone().unwrap();
    let mut child = lifeline_serve(root.path(), &cache)
        .stdin(Stdio::from(child_stdin))
        .spawn()
        .unwrap();
    let mut stdout = BufReader::new(child.stdout.take().unwrap());
    let url = ready(&mut stdout).await;
    assert_blocking(&stdin_probe, "standard input");
    assert_eq!(
        index_status(&url).await,
        Some(200),
        "Serve must serve while its lifeline holds"
    );

    drop(lifeline);
    let mut remaining = String::new();
    let stopped = tokio::time::timeout(GUARD, stdout.read_to_string(&mut remaining)).await;
    assert!(
        stopped.is_ok(),
        "Serve kept running after its lifeline ended"
    );
    let output = tokio::time::timeout(GUARD, child.wait_with_output())
        .await
        .expect("Serve closed its stdout and must exit")
        .unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(remaining, "{\"state\":\"stopped\"}\n", "{stderr}");
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    assert!(!stderr.contains("MOKLY_LIFELINE"), "{stderr}");
}

#[tokio::test]
async fn a_lifeline_request_without_a_pipe_warns_and_serves_until_a_signal() {
    let root = TempDir::new().unwrap();
    let cache = Cache::new();
    let mut child = lifeline_serve(root.path(), &cache).spawn().unwrap();
    let mut stdout = BufReader::new(child.stdout.take().unwrap());
    let url = ready(&mut stdout).await;
    assert_eq!(
        index_status(&url).await,
        Some(200),
        "Serve must serve without a lifeline"
    );

    terminate(&child);
    let output = tokio::time::timeout(GUARD, child.wait_with_output())
        .await
        .expect("Serve must stop on SIGTERM")
        .unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    let lines: Vec<_> = stderr.lines().collect();
    assert_eq!(
        lines.iter().filter(|line| **line == NO_PIPE).count(),
        1,
        "{stderr}"
    );
    let listening = format!("Mokly listening at {url}");
    let position = |expected: &str| lines.iter().position(|line| *line == expected);
    assert!(position(NO_PIPE) < position(&listening), "{stderr}");
}

/// Prepare the fixture and ask for a lifeline from JSON Serve, with `/dev/null` as stdin.
fn lifeline_serve(root: &std::path::Path, cache: &Cache) -> tokio::process::Command {
    fixture::prepare(root);
    let mut command =
        fixture::command(root, cache, "json", &["serve", "--no-watch", "--port", "0"]);
    command.env("MOKLY_LIFELINE", "stdin");
    command
}

/// Read the `listening` and `ready` report lines, and return the listening URL.
async fn ready(stdout: &mut BufReader<ChildStdout>) -> String {
    let mut listening = String::new();
    let mut ready = String::new();
    tokio::time::timeout(GUARD, async {
        stdout.read_line(&mut listening).await.unwrap();
        stdout.read_line(&mut ready).await.unwrap();
    })
    .await
    .expect("Serve must report two lines");
    let line: Option<Value> = serde_json::from_str(&listening).ok();
    assert_eq!(
        line.as_ref().and_then(|value| value["state"].as_str()),
        Some("listening"),
        "first stdout line: {listening:?}"
    );
    assert_eq!(ready, "{\"state\":\"ready\"}\n");
    line.as_ref().unwrap()["url"].as_str().unwrap().to_owned()
}

/// Return the status of the catalogue index, or none when Serve does not answer.
async fn index_status(url: &str) -> Option<u16> {
    let request = reqwest::get(format!("{url}/{}", viewer("index.json")));
    match tokio::time::timeout(GUARD, request).await {
        Ok(Ok(response)) => Some(response.status().as_u16()),
        _ => None,
    }
}

fn terminate(child: &Child) {
    let pid = Pid::from_raw(i32::try_from(child.id().unwrap()).unwrap()).unwrap();
    kill_process(pid, Signal::TERM).unwrap();
}
