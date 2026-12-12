//! Manual sign-in keeps reading after an empty Enter in the terminal.

#![cfg(target_os = "linux")]

use std::convert::Infallible;
use std::fs::File;
use std::io::Write;
use std::os::fd::FromRawFd;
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

#[tokio::test]
async fn manual_sign_in_ignores_empty_enter_then_accepts_cancellation() {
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
