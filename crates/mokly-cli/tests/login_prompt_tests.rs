//! Pasted-code input and browser process isolation through the login command.

#![cfg(target_os = "linux")]

#[path = "process_support/full_pipe.rs"]
mod full_pipe;

use std::convert::Infallible;
use std::fs::{self, File};
use std::io::Write;
use std::mem::MaybeUninit;
use std::os::fd::{AsRawFd, FromRawFd};
use std::os::unix::fs::PermissionsExt;
use std::process::Stdio;
use std::ptr;
use std::time::Duration;

use http_body_util::Full;
use hyper::Response;
use hyper::body::Bytes;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use rustix::process::{Pid, Signal, kill_process};
use serde_json::json;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::net::TcpListener;
use tokio::process::{Child, Command};
use tokio::task::JoinHandle;
use tokio::time::{sleep, timeout};

use full_pipe::full_pipe;

/// The terminal flags that raw mode turns off and a shell needs.
const LINE_INPUT: libc::tcflag_t = libc::ECHO | libc::ICANON;

const GUARD: Duration = Duration::from_secs(15);

#[tokio::test]
async fn manual_sign_in_ignores_empty_enter_then_accepts_cancellation() {
    let (origin, receiver) = discovery().await;
    let config = tempfile::tempdir().unwrap();
    let (mut input, terminal) = open_terminal();
    let mut child = Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(["login", "--no-browser", "--endpoint", &origin])
        .env("XDG_CONFIG_HOME", config.path())
        .env("MOKLY_OUTPUT", "plain")
        .env("NO_PROXY", "127.0.0.1")
        .stdin(Stdio::from(terminal))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    prompted(&mut child).await;
    input.write_all(b"\r\x03").unwrap();

    let output = child.wait_with_output().await.unwrap();
    receiver.await.unwrap();
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(
        String::from_utf8(output.stderr).unwrap(),
        "[mokly/login-failed] Sign-in was cancelled.\n",
    );
}

#[tokio::test]
async fn a_stop_signal_at_the_prompt_restores_the_terminal() {
    for signal in [Signal::TERM, Signal::INT, Signal::HUP] {
        let (origin, receiver) = discovery().await;
        let config = tempfile::tempdir().unwrap();
        let (_input, terminal) = open_terminal();
        let probe = terminal.try_clone().unwrap();
        assert_eq!(line_input(&probe), LINE_INPUT);
        let mut child = Command::new(env!("CARGO_BIN_EXE_mokly"))
            .args(["login", "--no-browser", "--endpoint", &origin])
            .env("XDG_CONFIG_HOME", config.path())
            .env("MOKLY_OUTPUT", "plain")
            .env("NO_PROXY", "127.0.0.1")
            .stdin(Stdio::from(terminal))
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .unwrap();
        prompted(&mut child).await;
        assert_eq!(line_input(&probe), 0);
        let pid = Pid::from_raw(i32::try_from(child.id().unwrap()).unwrap()).unwrap();
        kill_process(pid, signal).unwrap();

        let output = child.wait_with_output().await.unwrap();
        receiver.await.unwrap();
        assert_eq!(line_input(&probe), LINE_INPUT, "{signal:?}");
        assert_eq!(output.status.code(), Some(1), "{signal:?}");
        assert_eq!(
            String::from_utf8(output.stderr).unwrap(),
            "[mokly/login-failed] Sign-in was cancelled.\n",
        );
    }
}

/// The full output blocks sign-in in the write of the prompt, and then also the report.
#[tokio::test]
async fn a_stop_signal_restores_the_terminal_while_the_output_is_blocked() {
    for (blocked_report, expected) in [
        (false, "[mokly/login-failed] Sign-in was cancelled.\n"),
        (true, ""),
    ] {
        let (origin, receiver) = discovery().await;
        let config = tempfile::tempdir().unwrap();
        let (_input, terminal) = open_terminal();
        let probe = terminal.try_clone().unwrap();
        let (_unread, output) = full_pipe();
        let errors = if blocked_report {
            output.try_clone().unwrap().into()
        } else {
            Stdio::piped()
        };
        let mut child = Command::new(env!("CARGO_BIN_EXE_mokly"))
            .args(["login", "--no-browser", "--endpoint", &origin])
            .env("XDG_CONFIG_HOME", config.path())
            .env("MOKLY_OUTPUT", "plain")
            .env("NO_PROXY", "127.0.0.1")
            .stdin(Stdio::from(terminal))
            .stdout(output)
            .stderr(errors)
            .kill_on_drop(true)
            .spawn()
            .unwrap();
        receiver.await.unwrap();
        timeout(GUARD, async {
            while line_input(&probe) != 0 {
                assert!(child.try_wait().unwrap().is_none(), "sign-in must not end");
                sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("sign-in must turn on raw mode");
        let pid = Pid::from_raw(i32::try_from(child.id().unwrap()).unwrap()).unwrap();
        kill_process(pid, Signal::TERM).unwrap();

        let output = timeout(GUARD, child.wait_with_output())
            .await
            .expect("the stop signal must end a blocked sign-in")
            .unwrap();
        assert_eq!(line_input(&probe), LINE_INPUT);
        assert_eq!(output.status.code(), Some(1));
        assert_eq!(String::from_utf8(output.stderr).unwrap(), expected);
    }
}

/// The echo and line-editing flags that are on.
fn line_input(terminal: &File) -> libc::tcflag_t {
    let mut attributes = MaybeUninit::<libc::termios>::uninit();
    // SAFETY: the live terminal initializes the complete value on success.
    let result = unsafe { libc::tcgetattr(terminal.as_raw_fd(), attributes.as_mut_ptr()) };
    assert_eq!(result, 0);
    // SAFETY: tcgetattr returned success.
    unsafe { attributes.assume_init() }.c_lflag & LINE_INPUT
}

/// Read the output of the command up to the code prompt.
async fn prompted(child: &mut Child) {
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    loop {
        let line = lines
            .next_line()
            .await
            .unwrap()
            .expect("sign-in did not prompt");
        if line == "Paste the code and press Enter." {
            break;
        }
    }
}

#[tokio::test]
async fn the_browser_opener_uses_its_own_process_group_and_keeps_output_detached() {
    let (origin, receiver) = discovery().await;
    let config = tempfile::tempdir().unwrap();
    let opener = config.path().join("xdg-open");
    let group_path = config.path().join("browser-group");
    fs::write(
        &opener,
        r#"#!/bin/sh
/bin/ps -o pgid= -p "$$" > "$MOKLY_TEST_BROWSER_GROUP"
printf 'opener output\n'
printf 'opener error\n' >&2
exit 1
"#,
    )
    .unwrap();
    fs::set_permissions(opener, fs::Permissions::from_mode(0o700)).unwrap();
    let child = Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(["login", "--endpoint", &origin])
        .env("XDG_CONFIG_HOME", config.path())
        .env("PATH", config.path())
        .env("MOKLY_TEST_BROWSER_GROUP", &group_path)
        .env("MOKLY_OUTPUT", "plain")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .process_group(0)
        .spawn()
        .unwrap();
    let cli_group = child.id().unwrap();
    let output = child.wait_with_output().await.unwrap();
    receiver.await.unwrap();
    let browser_group = fs::read_to_string(group_path)
        .unwrap()
        .trim()
        .parse::<u32>()
        .unwrap();
    assert_ne!(browser_group, cli_group);
    let stdout = String::from_utf8(output.stdout).unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert!(stdout.contains("Paste the code and press Enter."));
    assert!(!stdout.contains("Waiting for browser approval."));
    assert!(!stdout.contains("opener output"));
    assert!(!stderr.contains("opener error"));
}

async fn discovery() -> (String, JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let discovery = json!({
        "issuer": origin,
        "authorization_endpoint": format!("{origin}/authorize"),
        "token_endpoint": format!("{origin}/token"),
        "revocation_endpoint": format!("{origin}/revoke"),
    })
    .to_string();
    let receiver = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let service = service_fn(|_| async {
            Ok::<_, Infallible>(Response::new(Full::new(Bytes::copy_from_slice(
                discovery.as_bytes(),
            ))))
        });
        http1::Builder::new()
            .keep_alive(false)
            .serve_connection(TokioIo::new(stream), service)
            .await
            .unwrap();
    });
    (origin, receiver)
}

fn open_terminal() -> (File, File) {
    let mut master = -1;
    let mut slave = -1;
    // SAFETY: openpty initializes two descriptor slots. Null options select defaults.
    let result = unsafe {
        libc::openpty(
            &mut master,
            &mut slave,
            ptr::null_mut(),
            ptr::null_mut(),
            ptr::null_mut(),
        )
    };
    assert_eq!(result, 0);
    // SAFETY: successful openpty gives two distinct owned descriptors.
    let files = unsafe { (File::from_raw_fd(master), File::from_raw_fd(slave)) };
    for descriptor in [master, slave] {
        // SAFETY: both live descriptors belong to this fixture.
        assert_eq!(
            unsafe { libc::fcntl(descriptor, libc::F_SETFD, libc::FD_CLOEXEC) },
            0,
        );
    }
    files
}
