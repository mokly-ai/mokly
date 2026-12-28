//! Start and own a real Connect child in an isolated checkout.

use std::env;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Arc;

use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree, SystemProcessGroups};
use rustix::process::{Pid, Signal, WaitId, WaitIdOptions, kill_process, waitid};
use tempfile::TempDir;
use tokio::process::{ChildStderr, ChildStdout};

use super::checkout_tests::{commit, git, init};
use super::host::CODE;
use super::process_path::{Tool, child_path_entries};

/// Own the Connect child and stop its process tree if the test unwinds.
pub(super) struct Owned {
    tree: Arc<ProcessTree>,
    temp: TempDir,
}

impl Owned {
    /// Return the ID of the Connect process.
    pub(super) fn id(&self) -> u32 {
        self.tree.id()
    }

    /// Send a real termination signal to the Connect process.
    pub(super) fn terminate(&self) {
        self.signal(Signal::TERM);
    }

    /// Deliver a signal to Connect itself.
    pub(super) fn signal(&self, signal: Signal) {
        kill_process(self.pid(), signal).expect("signal the Connect child");
    }

    /// Run `check` while every thread of Connect is stopped, then resume Connect.
    ///
    /// Connect writes to its run folder at any moment of a link. For example, a
    /// change in the checkout replaces the runner state through a staging file.
    /// If `check` panics, the drop of this value still kills the stopped Connect.
    pub(super) fn while_stopped(&self, check: impl FnOnce()) {
        self.signal(Signal::STOP);
        // The wait leaves an exited Connect unreaped, as its process tree needs.
        let options = WaitIdOptions::STOPPED | WaitIdOptions::EXITED | WaitIdOptions::NOWAIT;
        let status = waitid(WaitId::Pid(self.pid()), options).unwrap().unwrap();
        assert!(status.stopped(), "Connect must stop, not exit: {status:?}");
        check();
        self.signal(Signal::CONT);
    }

    fn pid(&self) -> Pid {
        Pid::from_raw(i32::try_from(self.id()).unwrap()).unwrap()
    }

    /// Find the runner's private directory while Connect is still running.
    pub(super) fn run_folder(&self) -> PathBuf {
        let folders: Vec<_> = fs::read_dir(self.temp.path())
            .unwrap()
            .map(|entry| entry.unwrap())
            .filter(|entry| {
                entry
                    .file_name()
                    .as_encoded_bytes()
                    .starts_with(b"mokly-connect-")
            })
            .map(|entry| entry.path())
            .collect();
        assert_eq!(
            folders.len(),
            1,
            "expected one runner directory: {folders:?}"
        );
        let folder = folders.into_iter().next().unwrap();
        assert!(folder.is_dir(), "expected a runner directory: {folder:?}");
        folder.canonicalize().unwrap()
    }

    /// Wait for the Connect process to exit.
    pub(super) async fn wait(&self) -> ExitStatus {
        let process = self.tree.clone();
        tokio::task::spawn_blocking(move || process.wait())
            .await
            .unwrap()
            .unwrap()
    }
}

impl Drop for Owned {
    fn drop(&mut self) {
        let _ = self.tree.kill();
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

/// Start the real binary with an isolated home, declared tools, and optional Claude stub.
pub(super) fn start(
    root: &Path,
    home: &Path,
    endpoint: &str,
    output: &str,
    stub_bin: Option<&Path>,
    tools: &[Tool],
) -> (Owned, ChildStdout, ChildStderr) {
    let path = env::join_paths(child_path_entries(home, stub_bin, tools))
        .expect("join the Connect child PATH");
    start_with_search_paths(root, home, endpoint, output, &path, None, None)
}

/// Start the real binary with explicit search paths for the child environment test.
pub(super) fn start_with_search_paths(
    root: &Path,
    home: &Path,
    endpoint: &str,
    output: &str,
    path: &OsStr,
    library_path: Option<&str>,
    python_path: Option<&str>,
) -> (Owned, ChildStdout, ChildStderr) {
    let environment: Vec<_> = [
        ("LD_LIBRARY_PATH", library_path),
        ("PYTHONPATH", python_path),
    ]
    .into_iter()
    .filter_map(|(key, value)| Some((key, OsStr::new(value?))))
    .collect();
    start_with_environment(root, home, endpoint, output, path, &environment)
}

/// Start the isolated Connect child with the given host variables.
pub(super) fn start_with_environment(
    root: &Path,
    home: &Path,
    endpoint: &str,
    output: &str,
    path: &OsStr,
    environment: &[(&str, &OsStr)],
) -> (Owned, ChildStdout, ChildStderr) {
    let temp = TempDir::new_in(home).unwrap();
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .env_clear()
        .args(["connect", "--name", "process-fixture"])
        .current_dir(root)
        .env("MOKLY_OUTPUT", output)
        .env("MOKLY_CONNECT_CODE", CODE)
        .env("MOKLY_ENDPOINT", endpoint)
        .env("PATH", path)
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .env("HOME", home)
        .env("TMPDIR", temp.path())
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
        .envs(environment.iter().copied())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let groups: &dyn ProcessGroups = &SystemProcessGroups;
    groups.configure(&mut command).unwrap();
    let mut child = command.spawn().unwrap();
    let stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();
    let child = Owned {
        tree: Arc::new(groups.attach(child).unwrap()),
        temp,
    };
    (
        child,
        ChildStdout::from_std(stdout).unwrap(),
        ChildStderr::from_std(stderr).unwrap(),
    )
}
