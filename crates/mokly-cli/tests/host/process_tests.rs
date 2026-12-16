//! Check the host's real serve, lifeline, and failures before hello.

use std::fs;
use std::net::SocketAddr;
use std::path::Path;

use mokly_cli::version::VERSION;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::time::timeout;

use super::checkout_fixture::{commit, git, init, write_viewer};
#[cfg(target_os = "linux")]
use super::linux_processes::{Watched, is_child_of, matching_processes};
use super::process_fixture::{HANG_GUARD, command, install_git, next};
#[cfg(target_os = "linux")]
use super::process_fixture::{assert_filtered_search_paths, mixed_search_paths};

#[tokio::test]
async fn host_process_serves_a_local_checkout_until_stdin_closes() {
    let checkout = TempDir::new().unwrap();
    let root = checkout.path();
    write_viewer(root);
    init(root);
    commit(root);
    let home = TempDir::new().unwrap();
    install_git(home.path());
    let state = home.path().join("state");
    let mut host = command(root, home.path(), &state);
    #[cfg(target_os = "linux")]
    let (expected_path, expected_python_path) = mixed_search_paths(&mut host, home.path());
    let mut child = host.spawn().unwrap();
    let mut stdin = child.stdin.take().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut stderr = child.stderr.take().unwrap();
    let diagnostics = tokio::spawn(async move {
        let mut text = String::new();
        stderr.read_to_string(&mut text).await.unwrap();
        text
    });
    assert_eq!(
        next(&mut lines, "hello").await,
        format!("{{\"type\":\"hello\",\"hostVersion\":1,\"version\":\"{VERSION}\"}}"),
    );
    assert_eq!(
        next(&mut lines, "serve starting").await,
        r#"{"type":"serve","state":"starting"}"#,
    );
    assert_eq!(
        next(&mut lines, "branch").await,
        r#"{"type":"branch","branch":"main"}"#,
    );
    let ready = next(&mut lines, "serve ready").await;
    let address: SocketAddr = ready
        .strip_prefix(r#"{"type":"serve","state":"ready","url":"http://"#)
        .and_then(|rest| rest.strip_suffix(r#""}"#))
        .unwrap_or_else(|| panic!("expected a ready URL, got {ready}"))
        .parse()
        .unwrap();
    assert!(address.ip().is_loopback(), "{ready}");
    #[cfg(target_os = "linux")]
    let processes = watch_serve(
        root,
        child.id().unwrap(),
        &expected_path,
        &expected_python_path,
    );
    assert!(state.is_dir(), "missing state folder {state:?}");

    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(HANG_GUARD)
        .build()
        .unwrap();
    let response = client
        .get(format!("http://{address}"))
        .header("Origin", "mokly-app://desktop")
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    assert_eq!(
        response.headers()["access-control-allow-origin"],
        "mokly-app://desktop"
    );
    stdin
        .write_all(b"{\"type\":\"start-serve\",\"id\":\"a\"}\n")
        .await
        .unwrap();
    assert_eq!(
        next(&mut lines, "start-serve answer").await,
        r#"{"type":"answer","id":"a","result":null,"error":null}"#,
    );
    drop(stdin);
    assert_eq!(next(&mut lines, "goodbye").await, r#"{"type":"goodbye"}"#);
    assert_eq!(
        timeout(HANG_GUARD, lines.next_line())
            .await
            .unwrap()
            .unwrap(),
        None
    );
    let exit = timeout(HANG_GUARD, child.wait()).await.unwrap().unwrap();
    let stderr = timeout(HANG_GUARD, diagnostics).await.unwrap().unwrap();
    assert_eq!(exit.code(), Some(0), "{stderr}");
    #[cfg(target_os = "linux")]
    {
        let survivors = processes.survivors(HANG_GUARD).await;
        assert!(survivors.is_empty(), "{survivors:?}\n{stderr}");
        assert!(matching_processes(root).is_empty(), "{stderr}");
    }
}

#[cfg(target_os = "linux")]
fn watch_serve(root: &Path, parent: u32, path: &Path, python_path: &Path) -> Watched {
    let children: Vec<_> = matching_processes(root)
        .into_iter()
        .filter(|directory| is_child_of(directory, parent))
        .collect();
    assert_eq!(
        children.len(),
        1,
        "expected one serve process: {children:?}"
    );
    let mut watched = Watched::default();
    let pid = children[0]
        .file_name()
        .unwrap()
        .to_str()
        .unwrap()
        .parse()
        .unwrap();
    watched.add("serve", pid);
    assert_filtered_search_paths(&children[0], path, python_path);
    watched
}

#[tokio::test]
async fn host_process_start_failures_print_one_plain_error_before_hello() {
    let home = TempDir::new().unwrap();
    install_git(home.path());
    let state = home.path().join("state");
    let outside =
        "The host command requires a Git checkout. The configuration is outside a Git work tree.";
    for (git_setup, config, state, code, message) in [
        (
            GitSetup::Outside,
            Some("{}"),
            state.as_path(),
            "git-failed",
            outside,
        ),
        (
            GitSetup::Redirected,
            Some("{}"),
            state.as_path(),
            "git-failed",
            outside,
        ),
        (
            GitSetup::Unborn,
            Some("{}"),
            state.as_path(),
            "git-failed",
            "The host command requires a Git checkout with a commit.",
        ),
        (
            GitSetup::Committed,
            None,
            state.as_path(),
            "config-missing",
            "no mokly.config.json found; searched:",
        ),
        (
            GitSetup::Committed,
            Some("{"),
            state.as_path(),
            "config-invalid",
            "mokly.config.json:",
        ),
        (
            GitSetup::Committed,
            Some("{}"),
            Path::new("state"),
            "cli-invalid",
            "--state must be an absolute path",
        ),
    ] {
        let checkout = TempDir::new().unwrap();
        let root = checkout.path();
        if !matches!(git_setup, GitSetup::Outside) {
            init(root);
        }
        if matches!(git_setup, GitSetup::Committed | GitSetup::Redirected) {
            commit(root);
        }
        if matches!(git_setup, GitSetup::Redirected) {
            git(
                root,
                &["config", "core.worktree", home.path().to_str().unwrap()],
            );
        }
        if let Some(config) = config {
            fs::create_dir(root.join("specs")).unwrap();
            fs::write(root.join("mokly.config.json"), config).unwrap();
        }
        let output = timeout(HANG_GUARD, command(root, home.path(), state).output())
            .await
            .unwrap()
            .unwrap();
        let stderr = String::from_utf8(output.stderr).unwrap();
        assert_eq!(output.status.code(), Some(1), "{stderr}");
        assert!(output.stdout.is_empty(), "{:?}", output.stdout);
        assert!(
            stderr.starts_with(&format!("[mokly/{code}] {message}")),
            "{stderr}"
        );
        assert_eq!(stderr.lines().count(), 1, "{stderr}");
    }
}

enum GitSetup {
    Outside,
    Unborn,
    Committed,
    Redirected,
}
