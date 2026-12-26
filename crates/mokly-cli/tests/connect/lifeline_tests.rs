//! A killed Connect leaves no serve, npm shim, or sidecar behind, whichever CLI serves.

use std::env;
use std::fs;
use std::os::unix::process::ExitStatusExt;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use http::{Request, StatusCode};
use mokly_link::host::StatusLines;
use mokly_link::wire::status::{ServeSource, ServeState};
use rustix::process::Signal;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpListener;
use tokio::process::ChildStderr;
use tokio::sync::mpsc;

use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::full;
use super::lifeline_fixture::{
    MARKER, install_shim, install_shim_with_prelude, write_page_and_packages,
};
use super::linux_processes::{Watched, is_child_of, matching_processes};
use super::process_fixture::{checkout_with_viewer, start, start_with_environment};
use super::process_path::{Tool, child_path_entries};
use super::run_tests::next_serve;

/// The hang guard of each awaited event. It is no speed contract.
const GUARD: Duration = Duration::from_secs(30);

/// The CLI that serves the checkout.
#[derive(Clone, Copy)]
enum Cli {
    /// Connect runs serve from its own binary.
    Bundled,
    /// The checkout's `node_modules/.bin/mokly` is the npm shim, which runs the test build.
    Shim,
}

impl Cli {
    fn source(self) -> ServeSource {
        match self {
            Self::Bundled => ServeSource::Bundled,
            Self::Shim => ServeSource::Checkout,
        }
    }
}

#[tokio::test]
async fn connect_kill_ends_the_bundled_serve_and_its_sidecar() {
    serve_ends_with_a_killed_connect(Cli::Bundled).await;
}

#[tokio::test]
async fn connect_kill_ends_the_npm_shim_its_serve_and_its_sidecar() {
    serve_ends_with_a_killed_connect(Cli::Shim).await;
}

#[tokio::test]
async fn a_view_install_replaces_serve_without_publishing_early_readiness() {
    let checkout = TempDir::new().unwrap();
    let home = TempDir::new().unwrap();
    checkout_with_viewer(checkout.path());
    write_page_and_packages(checkout.path());
    let marker = home.path().join("install-done");
    let held_probe = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let path = env::join_paths(child_path_entries(
        home.path(),
        None,
        &[Tool::Git, Tool::Node],
    ))
    .unwrap();
    let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
    let (connect, _stdout, stderr) = start_with_environment(
        checkout.path(),
        home.path(),
        &host.endpoint,
        "plain",
        &path,
        &[
            ("MOKLY_SERVE_INSTALL_DONE", marker.as_os_str()),
            ("MOKLY_SERVE_WAIT_FOR_INSTALL", "1".as_ref()),
        ],
    );
    let mut stderr = Stderr::read(stderr);
    tokio::time::timeout(GUARD, async {
        let link = host.opened.recv().await.unwrap();
        let [sidecar, serve] = stderr.markers.recv().await.unwrap();
        assert_eq!(serve, child_with_config(checkout.path(), connect.id()));
        let mut old = Watched::default();
        old.add("bundled serve", serve);
        old.add("bundled sidecar", sidecar);

        loop {
            let status = link
                .link
                .screen(Request::get("/").body(full("")).unwrap())
                .await
                .unwrap()
                .status();
            if status != StatusCode::SERVICE_UNAVAILABLE {
                assert_eq!(status, StatusCode::OK);
                break;
            }
            tokio::task::yield_now().await;
        }
        install_shim_with_prelude(
            checkout.path(),
            home.path(),
            &format!(
                r#"if (process.argv[2] === "--version") await fetch("http://{}/");"#,
                held_probe.local_addr().unwrap()
            ),
        );
        fs::write(marker, []).unwrap();
        let (mut release, _) = held_probe.accept().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        release
            .write_all(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n")
            .await
            .unwrap();
        assert_eq!(ready_source(&mut status).await, ServeSource::Checkout);
        assert_eq!(
            link.link
                .screen(Request::get("/").body(full("")).unwrap())
                .await
                .unwrap()
                .status(),
            StatusCode::OK
        );
        let survivors = old.survivors(GUARD).await;
        assert!(
            survivors.is_empty(),
            "old Serve tree survived: {survivors:?}"
        );
        connect.terminate();
        assert!(connect.wait().await.success());
    })
    .await
    .unwrap_or_else(|_| panic!("the install handoff did not finish:\n{}", stderr.text()));
}

/// Kill Connect while serve runs a sidecar, and check that each recorded process ends.
async fn serve_ends_with_a_killed_connect(cli: Cli) {
    let checkout = TempDir::new().unwrap();
    let home = TempDir::new().unwrap();
    checkout_with_viewer(checkout.path());
    write_page_and_packages(checkout.path());
    if let Cli::Shim = cli {
        install_shim(checkout.path(), home.path());
    }
    let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
    let (connect, _stdout, stderr) = start(
        checkout.path(),
        home.path(),
        &host.endpoint,
        "plain",
        None,
        &[Tool::Git, Tool::Node],
    );
    let mut stderr = Stderr::read(stderr);
    let link = tokio::time::timeout(GUARD, host.opened.recv())
        .await
        .unwrap_or_else(|_| panic!("connect must open the link:\n{}", stderr.text()))
        .unwrap();
    let mut status = link.link.open_status().await.unwrap();
    let source = tokio::time::timeout(GUARD, ready_source(&mut status))
        .await
        .unwrap_or_else(|_| panic!("serve must become ready:\n{}", stderr.text()));
    assert_eq!(source, cli.source(), "{}", stderr.text());
    let first = tokio::time::timeout(GUARD, stderr.markers.recv())
        .await
        .unwrap_or_else(|_| panic!("a sidecar must load the page:\n{}", stderr.text()))
        .expect("connect's stderr ended before the sidecar marker");
    let mut sidecars = vec![first];
    while let Ok(marker) = stderr.markers.try_recv() {
        sidecars.push(marker);
    }

    let top = child_with_config(checkout.path(), connect.id());
    let processes = match cli {
        Cli::Bundled => vec![("serve", top)],
        Cli::Shim => vec![
            ("npm shim", top),
            ("serve", child_with_config(checkout.path(), top)),
        ],
    };
    let serve = processes.last().unwrap().1;
    let mut watched = Watched::default();
    for (name, pid) in processes {
        watched.add(name, pid);
    }
    for [pid, parent] in sidecars {
        assert_eq!(
            parent, serve,
            "the marked sidecar {pid} must be a child of serve"
        );
        watched.add("sidecar", pid);
    }

    connect.signal(Signal::KILL);
    let killed = tokio::time::timeout(GUARD, connect.wait())
        .await
        .expect("connect must end on SIGKILL");
    assert_eq!(killed.signal(), Some(libc::SIGKILL));
    let survivors = watched.survivors(GUARD).await;
    assert!(
        survivors.is_empty(),
        "these processes outlived the killed connect: {survivors:?}\n{}",
        stderr.text()
    );
}

/// Wait for serve's ready state and return the source of its CLI.
async fn ready_source(status: &mut StatusLines) -> ServeSource {
    loop {
        if let ServeState::Ready { source, .. } = next_serve(status).await {
            return source;
        }
    }
}

/// Return the one child of `parent` whose arguments name the checkout's configuration.
fn child_with_config(root: &Path, parent: u32) -> u32 {
    let children: Vec<_> = matching_processes(root)
        .into_iter()
        .filter(|directory| is_child_of(directory, parent))
        .collect();
    assert_eq!(
        children.len(),
        1,
        "expected one child of {parent} with the configuration: {children:?}"
    );
    children[0]
        .file_name()
        .unwrap()
        .to_str()
        .unwrap()
        .parse()
        .unwrap()
}

/// Connect's stderr: each line for failure messages, and each marked sidecar's PIDs.
struct Stderr {
    lines: Arc<Mutex<Vec<String>>>,
    markers: mpsc::UnboundedReceiver<[u32; 2]>,
}

impl Stderr {
    /// Read connect's stderr to its end, so that connect never blocks on a full pipe.
    fn read(stderr: ChildStderr) -> Self {
        let lines = Arc::new(Mutex::new(Vec::new()));
        let (sender, markers) = mpsc::unbounded_channel();
        let log = lines.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(stderr).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                if let Some(pids) = line
                    .split_once(MARKER)
                    .and_then(|(_, pids)| serde_json::from_str(pids).ok())
                {
                    let _ = sender.send(pids);
                }
                log.lock().unwrap().push(line);
            }
        });
        Self { lines, markers }
    }

    fn text(&self) -> String {
        self.lines.lock().unwrap().join("\n")
    }
}
