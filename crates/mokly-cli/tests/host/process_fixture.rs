//! Isolate the host's environment and wait for complete output lines.

use std::env;
#[cfg(target_os = "linux")]
use std::ffi::OsStr;
use std::fs;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::symlink;
#[cfg(target_os = "linux")]
use std::path::PathBuf;
use std::path::{Path, absolute};
use std::process::Stdio;
use std::time::Duration;

use rustix::fs::{Access, access};
use tokio::io::{BufReader, Lines};
use tokio::process::{ChildStdout, Command};
use tokio::time::timeout;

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
pub(super) fn assert_filtered_search_paths(process: &Path, path: &Path, python_path: &Path) {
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

pub(super) async fn next(lines: &mut Lines<BufReader<ChildStdout>>, expected: &str) -> String {
    timeout(HANG_GUARD, lines.next_line())
        .await
        .unwrap_or_else(|_| panic!("expected {expected} within {HANG_GUARD:?}"))
        .unwrap()
        .unwrap_or_else(|| panic!("host stdout closed before {expected}"))
}
