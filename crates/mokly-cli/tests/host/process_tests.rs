//! Check the host's real serve, lifeline, and failures before hello.

use std::fs;
use std::path::Path;

use mokly_cli::version::VERSION;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::time::timeout;

use super::checkout_fixture::{commit, git, init, write_viewer};
#[cfg(target_os = "linux")]
use super::linux_processes::{Watched, matching_processes};
use super::process_fixture::{HANG_GUARD, command, install_git, next, next_ready};
#[cfg(target_os = "linux")]
use super::process_fixture::{mixed_search_paths, wait_for_changes_error, watch_serve};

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
    let mut stderr = BufReader::new(child.stderr.take().unwrap());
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
    let address = next_ready(&mut lines).await;
    #[cfg(target_os = "linux")]
    let mut processes = Watched::default();
    #[cfg(target_os = "linux")]
    watch_serve(
        &mut processes,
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
    #[cfg(target_os = "linux")]
    let mut stderr_text = {
        let text = wait_for_changes_error(&mut stderr).await;
        processes.kill().unwrap();
        assert_eq!(
            next(&mut lines, "serve failed after SIGKILL").await,
            r#"{"type":"serve","state":"failed","retryInSeconds":1,"message":null}"#
        );
        text
    };
    #[cfg(not(target_os = "linux"))]
    let mut stderr_text = String::new();
    let diagnostics = tokio::spawn(async move {
        stderr.read_to_string(&mut stderr_text).await.unwrap();
        stderr_text
    });
    stdin
        .write_all(b"{\"type\":\"start-serve\",\"id\":\"a\"}\n")
        .await
        .unwrap();
    assert_eq!(
        next(&mut lines, "start-serve answer").await,
        r#"{"type":"answer","id":"a","result":null,"error":null}"#,
    );
    #[cfg(target_os = "linux")]
    {
        assert_eq!(
            next(&mut lines, "serve starting after the answer").await,
            r#"{"type":"serve","state":"starting"}"#,
        );
        next_ready(&mut lines).await;
        watch_serve(
            &mut processes,
            root,
            child.id().unwrap(),
            &expected_path,
            &expected_python_path,
        );
    }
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

#[tokio::test]
async fn host_process_warns_about_unusable_state_and_serves() {
    let checkout = TempDir::new().unwrap();
    let root = checkout.path();
    write_viewer(root);
    init(root);
    commit(root);
    let home = TempDir::new().unwrap();
    install_git(home.path());
    let state = home.path().join("state");
    fs::write(&state, "existing file").unwrap();

    let mut child = command(root, home.path(), &state).spawn().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut stderr = BufReader::new(child.stderr.take().unwrap()).lines();
    assert_eq!(
        timeout(HANG_GUARD, stderr.next_line())
            .await
            .unwrap()
            .unwrap()
            .as_deref(),
        Some("! The host command could not create its state folder: File exists (os error 17)."),
    );
    assert_eq!(
        next(&mut lines, "hello after the state folder warning").await,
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
    next_ready(&mut lines).await;
    drop(child.stdin.take());
    assert_eq!(next(&mut lines, "goodbye").await, r#"{"type":"goodbye"}"#);
    assert_eq!(
        timeout(HANG_GUARD, child.wait())
            .await
            .unwrap()
            .unwrap()
            .code(),
        Some(0)
    );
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
