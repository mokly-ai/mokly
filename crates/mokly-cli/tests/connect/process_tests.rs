//! Run the real binary and its bundled serve in one temporary checkout.

use std::env;
use std::fs;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Arc;

use futures_util::StreamExt;
use http::{Request, StatusCode};
use http_body_util::BodyExt;
use mokly_cli::version::VERSION;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState, StatusLine};
use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree, SystemProcessGroups};
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::{ChildStderr, ChildStdout};

use super::checkout_tests::{commit, git, init};
use super::claude::{self, ClaudeMode};
use super::host::{CODE, ExchangeReply, TestHost, UpgradeReply};
use super::http::{full, guarded};
use super::process_path::child_path;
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
        let (child, stdout, stderr) = start(
            checkout.path(),
            state.path(),
            &host.endpoint,
            "rich",
            Some(&stub_bin),
        );
        let mut stdout = BufReader::new(stdout).lines();
        let errors = tokio::spawn(async move {
            let mut stderr = stderr;
            let mut text = String::new();
            stderr.read_to_string(&mut text).await.unwrap();
            text
        });
        let linked = "Mokly connect linked: https://viewer.example/[redacted]/[redacted]";
        let mut lines = Vec::new();
        loop {
            let line = stdout
                .next_line()
                .await
                .unwrap()
                .expect("Connect stdout closed before link");
            let is_linked = line == linked;
            lines.push(line);
            if is_linked {
                break;
            }
        }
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
        assert!(
            !response
                .into_body()
                .collect()
                .await
                .unwrap()
                .to_bytes()
                .is_empty()
        );
        #[cfg(target_os = "linux")]
        {
            let pids: Vec<_> = matching_processes(checkout.path())
                .into_iter()
                .filter(|directory| is_child_of(directory, child.0.id()))
                .collect();
            assert_eq!(pids.len(), 1, "{pids:?}");
            let environment = fs::read(pids[0].join("environ")).unwrap();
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

        exercise_helpers(link.link.as_ref(), checkout.path()).await;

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
        assert!(
            lines.contains(&format!("Mokly connect serve: bundled {VERSION}")),
            "{lines:?}"
        );
        assert!(!stderr.contains(CODE), "{stderr}");
        #[cfg(target_os = "linux")]
        assert!(matching_processes(checkout.path()).is_empty());
    })
    .await;
}

pub(super) struct Owned(pub(super) Arc<ProcessTree>);

impl Owned {
    /// Send a real termination signal to the Connect process.
    pub(super) fn terminate(&self) {
        assert!(
            Command::new("kill")
                .args(["-TERM", &self.0.id().to_string()])
                .status()
                .unwrap()
                .success()
        );
    }

    /// Wait for the Connect process to exit.
    pub(super) async fn wait(&self) -> ExitStatus {
        let process = self.0.clone();
        tokio::task::spawn_blocking(move || process.wait())
            .await
            .unwrap()
            .unwrap()
    }
}

impl Drop for Owned {
    fn drop(&mut self) {
        let _ = self.0.kill();
    }
}

/// Create an initialized repository that the bundled CLI can serve.
pub(super) fn checkout_with_viewer(root: &Path) {
    write(root, "mokly.config.json", "{}");
    write(
        root,
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<h1>Home</h1>",
    );
    write(
        root,
        "viewer/browser.manifest.json",
        r#"{"schemaVersion":1,"modules":["shell.js","frame-probe.js"]}"#,
    );
    for path in [
        "viewer/browser/shell.js",
        "viewer/browser/frame-probe.js",
        "viewer/shell.css",
        "viewer/assets/fonts/Geist-Variable.woff2",
        "viewer/assets/fonts/GeistMono-Variable.woff2",
        "viewer/assets/brand.svg",
    ] {
        write(root, path, "");
    }
    init(root);
    commit(root);
    git(
        root,
        &[
            "remote",
            "add",
            "origin",
            "https://git.example/team/site.git",
        ],
    );
}

fn write(root: &Path, name: &str, contents: &str) {
    let path = root.join(name);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, contents).unwrap();
}

/// Start the real binary with an isolated home and optional Claude stub.
pub(super) fn start(
    root: &Path,
    home: &Path,
    endpoint: &str,
    output: &str,
    stub_bin: Option<&Path>,
) -> (Owned, ChildStdout, ChildStderr) {
    let test_path = env::var_os("PATH").unwrap_or_default();
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .env_clear()
        .args(["connect", "--name", "process-fixture"])
        .current_dir(root)
        .env("MOKLY_OUTPUT", output)
        .env("MOKLY_CONNECT_CODE", CODE)
        .env("MOKLY_ENDPOINT", endpoint)
        .env("PATH", child_path(home, stub_bin, &test_path))
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .env("HOME", home)
        .env("XDG_CACHE_HOME", home.join("cache"))
        .env("XDG_STATE_HOME", home.join("state"))
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_COUNT", "0")
        .env("MOKLY_VIEWER_DIST", root.join("viewer"))
        .env(
            "MOKLY_PACKAGE_ROOT",
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/mokly"),
        )
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let groups: &dyn ProcessGroups = &SystemProcessGroups;
    groups.configure(&mut command).unwrap();
    let mut child = command.spawn().unwrap();
    let stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();
    let tree = Owned(Arc::new(groups.attach(child).unwrap()));
    (
        tree,
        ChildStdout::from_std(stdout).unwrap(),
        ChildStderr::from_std(stderr).unwrap(),
    )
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
