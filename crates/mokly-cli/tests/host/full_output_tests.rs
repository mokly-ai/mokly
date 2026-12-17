//! Bound the end of the host while its program reads no output.

use std::fs;
use std::io::{ErrorKind, PipeWriter, Write, pipe};
use std::os::fd::OwnedFd;
use std::process::Stdio;

use rustix::fs::{OFlags, fcntl_getfl, fcntl_setfl};
use tempfile::TempDir;
use tokio::io::AsyncReadExt;
use tokio::net::unix::pipe::Receiver;
use tokio::time::timeout;

use super::checkout_fixture::{commit, init, write_viewer};
use super::process_fixture::{HANG_GUARD, command, install_git};

/// The byte that fills each output pipe before the host starts.
const FILL: u8 = b'.';

#[tokio::test]
async fn host_process_exits_while_its_output_pipes_stay_full() {
    let checkout = TempDir::new().unwrap();
    let root = checkout.path();
    write_viewer(root);
    init(root);
    commit(root);
    let home = TempDir::new().unwrap();
    install_git(home.path());
    // A file at the state path gives the host a warning for stderr.
    let state = home.path().join("state");
    fs::write(&state, "existing file").unwrap();

    let (stdout, mut child_stdout) = pipe().unwrap();
    let (stderr, mut child_stderr) = pipe().unwrap();
    let stdout_fill = fill(&mut child_stdout);
    let stderr_fill = fill(&mut child_stderr);
    let mut child = command(root, home.path(), &state)
        .stdout(Stdio::from(child_stdout))
        .stderr(Stdio::from(child_stderr))
        .spawn()
        .unwrap();
    drop(child.stdin.take());

    let status = timeout(HANG_GUARD, child.wait()).await;
    assert!(
        status.is_ok(),
        "the host did not exit within {HANG_GUARD:?} while nobody read its output",
    );
    assert_eq!(status.unwrap().unwrap().code(), Some(0));
    assert_only_fill(stdout.into(), stdout_fill, "stdout").await;
    assert_only_fill(stderr.into(), stderr_fill, "stderr").await;
}

/// Write to the end that the child gets until its pipe is full. Then make
/// the end blocking again, so that each write of the host waits for a reader.
fn fill(end: &mut PipeWriter) -> usize {
    let flags = fcntl_getfl(&*end).unwrap();
    fcntl_setfl(&*end, flags | OFlags::NONBLOCK).unwrap();
    let mut written = 0;
    // The large first write lets a macOS pipe grow to its largest size.
    for size in [1 << 16, 1] {
        let chunk = vec![FILL; size];
        loop {
            match end.write(&chunk) {
                Ok(0) => panic!("the pipe took no byte of a write"),
                Ok(count) => written += count,
                Err(error) if error.kind() == ErrorKind::WouldBlock => break,
                Err(error) => panic!("could not fill the pipe: {error}"),
            }
        }
    }
    fcntl_setfl(&*end, flags).unwrap();
    written
}

/// Check that the pipe holds the fill bytes and no byte of the host. A pipe
/// that grew after the fill fails here, so the test cannot pass in silence.
async fn assert_only_fill(end: OwnedFd, filled: usize, stream: &str) {
    let mut bytes = Vec::new();
    let read = timeout(
        HANG_GUARD,
        Receiver::from_owned_fd(end)
            .unwrap()
            .read_to_end(&mut bytes),
    )
    .await;
    assert!(read.is_ok(), "the {stream} pipe did not end after the exit");
    read.unwrap().unwrap();
    let host = bytes
        .iter()
        .position(|byte| *byte != FILL)
        .unwrap_or(bytes.len());
    assert!(
        host == filled && bytes.len() == filled,
        "the {stream} pipe held {} bytes after a fill of {filled}, so it was not full: {:?}",
        bytes.len(),
        String::from_utf8_lossy(&bytes[host..]),
    );
}
