//! Pasted-code input and browser process isolation through the login command.

#![cfg(target_os = "linux")]

use std::convert::Infallible;
use std::fs::{self, File};
use std::io::Write;
use std::os::fd::FromRawFd;
use std::os::unix::fs::PermissionsExt;
use std::process::Stdio;
use std::ptr;

use http_body_util::Full;
use hyper::Response;
use hyper::body::Bytes;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use serde_json::json;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::net::TcpListener;
use tokio::process::Command;
use tokio::task::JoinHandle;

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
