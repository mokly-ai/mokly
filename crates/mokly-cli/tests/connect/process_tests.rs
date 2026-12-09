//! Run the real binary and its bundled serve in one temporary checkout.

use std::env;
#[cfg(target_os = "linux")]
use std::ffi::OsStr;
#[cfg(target_os = "linux")]
use std::fs;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
#[cfg(target_os = "linux")]
use std::path::Path;

use futures_util::StreamExt;
use http::{Request, StatusCode};
use http_body_util::BodyExt;
use mokly_cli::version::VERSION;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState, StatusLine};
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use super::claude::{self, ClaudeMode};
use super::host::{CODE, ExchangeReply, TestHost, UpgradeReply};
use super::http::{full, guarded};
use super::process_fixture::{checkout_with_viewer, start_with_search_paths};
use super::process_path::{Tool, child_path_entries};
use super::process_runner::exercise_helpers;
use super::run_tests::next_serve;

#[tokio::test]
async fn connect_process_uses_bundled_serve_and_cleans_up_on_sigterm() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let state = TempDir::new().unwrap();
        let stub_bin = state.path().join("bin");
        claude::install(&stub_bin, ClaudeMode::Helpers);
        checkout_with_viewer(checkout.path());
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let mut path_entries =
            child_path_entries(state.path(), Some(&stub_bin), &[Tool::Git, Tool::Python]);
        let expected_path = env::join_paths(&path_entries).unwrap();
        let expected_python_path = state.path().join("python");
        let mixed_python_path = format!("relative::{}:", expected_python_path.display());
        path_entries.insert(1, "relative".into());
        path_entries.insert(2, "".into());
        let mixed_path = env::join_paths(&path_entries).unwrap();
        let (child, stdout, stderr) = start_with_search_paths(
            checkout.path(),
            state.path(),
            &host.endpoint,
            "rich",
            &mixed_path,
            Some("relative::other:"),
            Some(&mixed_python_path),
        );
        let mut stdout = BufReader::new(stdout).lines();
        let errors = tokio::spawn(async move {
            let mut stderr = stderr;
            let mut text = String::new();
            stderr.read_to_string(&mut text).await.unwrap();
            text
        });
        let linked = "Mokly connect linked: https://viewer.example/[redacted]/[redacted]";
        let bundled = format!("Mokly connect serve: bundled {VERSION}");
        let mut lines = Vec::new();
        while !lines.iter().any(|line| line == linked) || !lines.contains(&bundled) {
            let line = stdout
                .next_line()
                .await
                .unwrap()
                .expect("Connect stdout closed before link");
            lines.push(line);
        }
        #[cfg(target_os = "linux")]
        check_serve_child(
            checkout.path(),
            child.id(),
            &expected_path,
            expected_python_path.as_os_str(),
        );
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        loop {
            if let ServeState::Ready { source, version } = next_serve(&mut status).await {
                assert_eq!(source, ServeSource::Bundled);
                assert_eq!(version, CliVersion::new(VERSION).unwrap());
                break;
            }
        }
        let response = link
            .link
            .screen(Request::get("/").body(full("")).unwrap())
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response
                .headers()
                .get("access-control-allow-origin")
                .and_then(|value| value.to_str().ok()),
            Some("https://host.example")
        );
        assert!(
            !response
                .into_body()
                .collect()
                .await
                .unwrap()
                .to_bytes()
                .is_empty()
        );
        exercise_helpers(link.link.as_ref(), checkout.path(), &expected_path).await;

        child.terminate();
        while status.next().await.expect("status ended before goodbye") != StatusLine::Goodbye {}
        assert_eq!(
            link.ended.await,
            LinkEnd::PeerClosed(Close {
                code: CloseCode::NORMAL,
                reason: String::new()
            })
        );
        assert_eq!(status.next().await, None);
        let exit = child.wait().await;
        let stderr = errors.await.unwrap();
        assert_eq!(exit.code(), Some(0), "{stderr}");
        while let Some(line) = stdout.next_line().await.unwrap() {
            lines.push(line);
        }
        assert!(lines.contains(&bundled), "{lines:?}");
        assert!(!stderr.contains(CODE), "{stderr}");
        #[cfg(target_os = "linux")]
        assert!(matching_processes(checkout.path()).is_empty());
    })
    .await;
}

#[cfg(target_os = "linux")]
fn check_serve_child(
    root: &Path,
    parent: u32,
    expected_path: &OsStr,
    expected_python_path: &OsStr,
) {
    let pids: Vec<_> = matching_processes(root)
        .into_iter()
        .filter(|directory| is_child_of(directory, parent))
        .collect();
    assert_eq!(pids.len(), 1, "{pids:?}");
    let command = fs::read(pids[0].join("cmdline")).unwrap();
    let args: Vec<_> = command.split(|byte| *byte == 0).collect();
    assert!(
        args.windows(2)
            .any(|pair| pair == [b"--host-origin".as_slice(), b"https://host.example"]),
        "expected --host-origin https://host.example in the Serve child"
    );
    let environment = fs::read(pids[0].join("environ")).unwrap();
    let value = |key: &[u8]| {
        environment
            .split(|byte| *byte == 0)
            .find_map(|entry| entry.strip_prefix(key))
            .map(OsStr::from_bytes)
    };
    assert_eq!(
        (
            value(b"PATH="),
            value(b"LD_LIBRARY_PATH="),
            value(b"PYTHONPATH=")
        ),
        (Some(expected_path), None, Some(expected_python_path)),
        "serve must inherit the filtered search paths"
    );
    assert!(
        environment
            .split(|byte| *byte == 0)
            .any(|value| value == b"MOKLY_OUTPUT=json"),
        "expected MOKLY_OUTPUT=json in the Serve child"
    );
    for key in [
        b"MOKLY_CONNECT_CODE=".as_slice(),
        b"MOKLY_ENDPOINT=".as_slice(),
    ] {
        assert!(
            !environment
                .split(|byte| *byte == 0)
                .any(|value| value.starts_with(key))
        );
    }
}

#[cfg(target_os = "linux")]
/// A child that has forked but has yet to execute still has its parent's arguments.
fn is_child_of(directory: &Path, parent: u32) -> bool {
    fs::read_to_string(directory.join("status")).is_ok_and(|status| {
        status.lines().any(|line| {
            line.strip_prefix("PPid:")
                .and_then(|pid| pid.trim().parse::<u32>().ok())
                == Some(parent)
        })
    })
}

#[cfg(target_os = "linux")]
fn matching_processes(root: &Path) -> Vec<std::path::PathBuf> {
    let config = root.canonicalize().unwrap().join("mokly.config.json");
    fs::read_dir("/proc")
        .unwrap()
        .flatten()
        .filter(|entry| entry.file_name().as_bytes().iter().all(u8::is_ascii_digit))
        .map(|entry| entry.path())
        .filter(|directory| {
            fs::read(directory.join("cmdline"))
                .ok()
                .is_some_and(|args| {
                    args.split(|byte| *byte == 0)
                        .any(|arg| arg == config.as_os_str().as_bytes())
                })
        })
        .collect()
}
