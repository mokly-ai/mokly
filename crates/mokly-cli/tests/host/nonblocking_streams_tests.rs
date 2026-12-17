//! Keep the host lifeline and large answers intact on inherited pipes.

use std::io::pipe;
use std::process::Stdio;

use mokly_cli::version::VERSION;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::unix::pipe::{Receiver, Sender};
use tokio::time::timeout;

use super::checkout_fixture::{commit, init, write_viewer};
use super::process_fixture::{HANG_GUARD, command, install_git, next};

#[path = "../process_support/nonblocking_pipe.rs"]
mod nonblocking_pipe;

use self::nonblocking_pipe::{assert_blocking, set_nonblocking};

#[tokio::test]
async fn host_process_keeps_lifeline_and_large_answer_with_nonblocking_standard_streams() {
    let checkout = TempDir::new().unwrap();
    let root = checkout.path();
    write_viewer(root);
    init(root);
    commit(root);
    let home = TempDir::new().unwrap();
    install_git(home.path());
    let state = home.path().join("state");

    let (child_stdin, stdin) = pipe().unwrap();
    let (stdout, child_stdout) = pipe().unwrap();
    let (stderr, child_stderr) = pipe().unwrap();
    set_nonblocking(&child_stdin);
    set_nonblocking(&child_stdout);
    set_nonblocking(&child_stderr);
    let stdin_probe = child_stdin.try_clone().unwrap();
    let stdout_probe = child_stdout.try_clone().unwrap();
    let stderr_probe = child_stderr.try_clone().unwrap();
    let mut child = command(root, home.path(), &state)
        .stdin(Stdio::from(child_stdin))
        .stdout(Stdio::from(child_stdout))
        .stderr(Stdio::from(child_stderr))
        .spawn()
        .unwrap();
    let mut stdin = Sender::from_owned_fd(stdin.into()).unwrap();
    let mut lines = BufReader::new(Receiver::from_owned_fd(stdout.into()).unwrap()).lines();
    let diagnostics = tokio::spawn(async move {
        let mut text = String::new();
        Receiver::from_owned_fd(stderr.into())
            .unwrap()
            .read_to_string(&mut text)
            .await
            .unwrap();
        text
    });
    assert_eq!(
        next(&mut lines, "hello").await,
        format!("{{\"type\":\"hello\",\"hostVersion\":1,\"version\":\"{VERSION}\"}}"),
    );
    let mut stdout = lines.into_inner();

    let id = "a".repeat(300_000);
    let request = format!("{{\"type\":\"start-serve\",\"id\":\"{id}\"}}\n");
    let expected =
        format!("{{\"type\":\"answer\",\"id\":\"{id}\",\"result\":null,\"error\":null}}\n");
    let write = async {
        timeout(HANG_GUARD, stdin.write_all(request.as_bytes()))
            .await
            .unwrap()
            .unwrap();
    };
    let read = async {
        let answer = next_reply(&mut stdout, "start-serve answer").await;
        assert!(
            answer == expected.as_bytes(),
            "expected a complete {}-byte start-serve answer before goodbye, got {} bytes: {:?}",
            expected.len(),
            answer.len(),
            String::from_utf8_lossy(&answer[..answer.len().min(80)]),
        );
    };
    tokio::join!(write, read);

    assert_blocking(&stdin_probe, "standard input");
    assert_blocking(&stdout_probe, "standard output");
    assert_blocking(&stderr_probe, "standard error");
    drop((stdin_probe, stdout_probe, stderr_probe));
    drop(stdin);

    assert_eq!(
        next_reply(&mut stdout, "goodbye").await,
        b"{\"type\":\"goodbye\"}\n",
    );
    let mut lines = stdout.lines();
    assert_eq!(
        timeout(HANG_GUARD, lines.next_line())
            .await
            .unwrap()
            .unwrap(),
        None,
    );
    let status = timeout(HANG_GUARD, child.wait()).await.unwrap().unwrap();
    let stderr = timeout(HANG_GUARD, diagnostics).await.unwrap().unwrap();
    assert_eq!(status.code(), Some(0), "{stderr}");
}

/// Read through state updates to the next answer, goodbye, or end of output.
async fn next_reply(output: &mut BufReader<Receiver>, expected: &str) -> Vec<u8> {
    let read = async {
        let mut line = Vec::new();
        while output.read_until(b'\n', &mut line).await.unwrap() != 0 {
            if !line.starts_with(br#"{"type":"serve""#) && !line.starts_with(br#"{"type":"branch""#)
            {
                break;
            }
            line.clear();
        }
        line
    };
    let line = timeout(HANG_GUARD, read).await;
    assert!(
        line.is_ok(),
        "host did not send {expected} within {HANG_GUARD:?}"
    );
    line.unwrap()
}
