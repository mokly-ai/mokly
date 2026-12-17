//! Keep the MCP session open between requests on inherited pipes.

use std::io::pipe;
use std::process::Stdio;

use mokly_cli::version::VERSION;
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader, Lines};
use tokio::net::unix::pipe::{Receiver, Sender};
use tokio::process::{Child, ChildStderr, Command};
use tokio::time::timeout;

use super::{EXIT_WAIT, INITIALIZE, PING, command};

#[path = "../process_support/nonblocking_pipe.rs"]
mod nonblocking_pipe;

use self::nonblocking_pipe::{assert_blocking, set_nonblocking};

#[tokio::test]
async fn mcp_process_answers_with_nonblocking_standard_streams() {
    let (child_stdin, stdin) = pipe().unwrap();
    let (stdout, child_stdout) = pipe().unwrap();
    set_nonblocking(&child_stdin);
    set_nonblocking(&child_stdout);
    let stdin_probe = child_stdin.try_clone().unwrap();
    let stdout_probe = child_stdout.try_clone().unwrap();
    let mut child = Command::from(command())
        .env_clear()
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .stdin(Stdio::from(child_stdin))
        .stdout(Stdio::from(child_stdout))
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    let mut stderr = child.stderr.take().unwrap();
    let mut stdin = Sender::from_owned_fd(stdin.into()).unwrap();
    let mut answers = BufReader::new(Receiver::from_owned_fd(stdout.into()).unwrap()).lines();

    let initialized = request(
        &mut child,
        &mut stdin,
        &mut answers,
        &mut stderr,
        INITIALIZE,
    )
    .await;
    assert_eq!(initialized["jsonrpc"], "2.0");
    assert_eq!(initialized["id"], 0);
    assert_eq!(initialized["result"]["protocolVersion"], "2025-11-25");
    assert_eq!(
        initialized["result"]["serverInfo"],
        json!({"name": "mokly", "version": VERSION}),
    );
    assert_eq!(
        request(&mut child, &mut stdin, &mut answers, &mut stderr, PING).await,
        json!({"jsonrpc": "2.0", "id": 9, "result": {}}),
    );

    assert_blocking(&stdin_probe, "standard input");
    assert_blocking(&stdout_probe, "standard output");
    drop((stdin_probe, stdout_probe));
    drop(stdin);

    let exit = timeout(EXIT_WAIT, child.wait()).await.unwrap().unwrap();
    let mut diagnostics = String::new();
    timeout(EXIT_WAIT, stderr.read_to_string(&mut diagnostics))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(exit.code(), Some(0), "{diagnostics}");
    assert_eq!(diagnostics, "");
}

/// Wait for the answer or the process exit. The probe can keep stdout open
/// after the process exits.
async fn request(
    child: &mut Child,
    stdin: &mut Sender,
    answers: &mut Lines<BufReader<Receiver>>,
    stderr: &mut ChildStderr,
    line: &str,
) -> Value {
    let exchange = async {
        stdin
            .write_all(format!("{line}\n").as_bytes())
            .await
            .unwrap();
        tokio::select! {
            biased;
            answer = answers.next_line() => answer.unwrap().ok_or_else(|| "standard output ended".to_string()),
            status = child.wait() => {
                let mut diagnostics = String::new();
                stderr.read_to_string(&mut diagnostics).await.unwrap();
                Err(format!("{}.\n{diagnostics}", status.unwrap()))
            }
        }
    };
    let answer = timeout(EXIT_WAIT, exchange).await;
    assert!(
        matches!(&answer, Ok(Ok(_))),
        "mokly mcp gave no answer to {line}: {answer:?}",
    );
    serde_json::from_str(&answer.unwrap().unwrap()).unwrap()
}
