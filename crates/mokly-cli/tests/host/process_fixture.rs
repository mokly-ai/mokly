//! Isolate the host's environment and wait for complete output lines.

use std::env;
#[cfg(target_os = "linux")]
use std::ffi::OsStr;
use std::fs;
use std::net::SocketAddr;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::symlink;
#[cfg(target_os = "linux")]
use std::path::PathBuf;
use std::path::{Path, absolute};
use std::process::Stdio;
use std::time::Duration;

use rustix::fs::{Access, access};
#[cfg(target_os = "linux")]
use tokio::io::AsyncBufReadExt;
use tokio::io::{AsyncBufRead, BufReader, Lines};
#[cfg(target_os = "linux")]
use tokio::process::ChildStderr;
use tokio::process::{ChildStdout, Command};
use tokio::time::timeout;

#[cfg(target_os = "linux")]
use super::linux_processes::{Watched, is_child_of, matching_processes};

pub(super) const HANG_GUARD: Duration = Duration::from_secs(30);

pub(super) fn install_git(home: &Path) {
    let search = env::var_os("PATH").unwrap_or_default();
    let git = env::split_paths(&search)
        .map(|directory| directory.join("git"))
        .find(|path| path.is_file() && access(path, Access::EXEC_OK).is_ok())
        .expect("git must be executable on the test PATH");
    let bin = home.join("bin");
    fs::create_dir(&bin).unwrap();
    symlink(absolute(git).unwrap(), bin.join("git")).unwrap();
}

pub(super) fn command(root: &Path, home: &Path, state: &Path) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .env_clear()
        .args(["host", "--host-origin", "mokly-app://desktop", "--state"])
        .arg(state)
        .current_dir(root)
        .env("HOME", home)
        .env("TMPDIR", home)
        .env("XDG_CACHE_HOME", home.join("cache"))
        .env("PATH", home.join("bin"))
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_COUNT", "0")
        .env("GIT_CEILING_DIRECTORIES", root.parent().unwrap())
        .env("MOKLY_OUTPUT", "rich")
        .env("FORCE_COLOR", "1")
        .env("MOKLY_LIFELINE", "inherited")
        .env("MOKLY_VIEWER_DIST", root.join("viewer"))
        .env(
            "MOKLY_PACKAGE_ROOT",
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/mokly"),
        )
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    command
}

/// Give the host mixed search paths and return the absolute entries the child should get.
#[cfg(target_os = "linux")]
pub(super) fn mixed_search_paths(command: &mut Command, home: &Path) -> (PathBuf, PathBuf) {
    let bin = home.join("bin");
    let python = home.join("python");
    let relative = Path::new("relative");
    let empty = Path::new("");
    command
        .env(
            "PATH",
            env::join_paths([bin.as_path(), relative, empty]).unwrap(),
        )
        .env("LD_LIBRARY_PATH", "relative::other:")
        .env(
            "PYTHONPATH",
            env::join_paths([relative, empty, python.as_path()]).unwrap(),
        );
    (bin, python)
}

/// Check the initial environment of the bundled Serve process on Linux.
#[cfg(target_os = "linux")]
fn assert_filtered_search_paths(process: &Path, path: &Path, python_path: &Path) {
    let environment = fs::read(process.join("environ")).unwrap();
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
            value(b"PYTHONPATH="),
        ),
        (Some(path.as_os_str()), None, Some(python_path.as_os_str())),
        "serve must inherit the filtered search paths"
    );
}

/// Watch the bundled Serve child and check the environment it inherited.
#[cfg(target_os = "linux")]
pub(super) fn watch_serve(
    watched: &mut Watched,
    root: &Path,
    parent: u32,
    path: &Path,
    python_path: &Path,
) {
    let children: Vec<_> = matching_processes(root)
        .into_iter()
        .filter(|directory| is_child_of(directory, parent))
        .collect();
    assert_eq!(
        children.len(),
        1,
        "expected one serve process: {children:?}"
    );
    let pid = children[0]
        .file_name()
        .unwrap()
        .to_str()
        .unwrap()
        .parse()
        .unwrap();
    watched.add("serve", pid);
    assert_filtered_search_paths(&children[0], path, python_path);
}

/// Wait for the no-remote Changes error and retain the stderr already read.
#[cfg(target_os = "linux")]
pub(super) async fn wait_for_changes_error(stderr: &mut BufReader<ChildStderr>) -> String {
    let mut text = String::new();
    let mut line = String::new();
    let read = async {
        while stderr.read_line(&mut line).await.unwrap() != 0 {
            text.push_str(&line);
            if line.starts_with("[mokly/git-failed] ") {
                return true;
            }
            line.clear();
        }
        false
    };
    assert_eq!(
        timeout(HANG_GUARD, read).await.ok(),
        Some(true),
        "expected a Changes [mokly/git-failed] line within {HANG_GUARD:?}; stderr: {text}"
    );
    text
}

/// Assert the ready line's shape and return its loopback address.
pub(super) async fn next_ready(lines: &mut Lines<BufReader<ChildStdout>>) -> SocketAddr {
    let ready = next(lines, "serve ready").await;
    let address: SocketAddr = ready
        .strip_prefix(r#"{"type":"serve","state":"ready","url":"http://"#)
        .and_then(|rest| rest.strip_suffix(r#""}"#))
        .unwrap_or_else(|| panic!("expected a ready URL, got {ready}"))
        .parse()
        .unwrap();
    assert!(address.ip().is_loopback(), "{ready}");
    address
}

/// Read one host protocol line within the hang guard.
pub(super) async fn next(lines: &mut Lines<impl AsyncBufRead + Unpin>, expected: &str) -> String {
    timeout(HANG_GUARD, lines.next_line())
        .await
        .unwrap_or_else(|_| panic!("expected {expected} within {HANG_GUARD:?}"))
        .unwrap()
        .unwrap_or_else(|| panic!("host stdout closed before {expected}"))
}
