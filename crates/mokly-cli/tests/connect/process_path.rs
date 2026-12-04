//! Resolve the test's tools before isolating a Connect child from installed Claude.

use std::env;
use std::ffi::{OsStr, OsString};
use std::fs::{self, Permissions};
use std::os::unix::ffi::OsStringExt;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf, absolute};
use std::process::Command;

use rustix::fs::{Access, access};
use tempfile::Builder;

/// Build a child PATH with required tools and at most the fixture's Claude.
/// The test owns the private tools directory through its temporary home.
pub(super) fn child_path(home: &Path, stub_bin: Option<&Path>, test_path: &OsStr) -> OsString {
    let git = git_executable(test_path);
    let python = stub_bin.map(|_| python_executable(test_path));
    let tools = Builder::new()
        .prefix("connect-tools-")
        .permissions(Permissions::from_mode(0o700))
        .tempdir_in(home)
        .unwrap();
    symlink(git, tools.path().join("git")).expect("link git for the Connect child");
    if let Some(python) = python {
        symlink(python, tools.path().join("python3")).expect("link python3 for the Connect child");
    }
    let tools = tools.keep();
    let inherited = env::split_paths(test_path).filter(|directory| {
        directory.is_absolute() && fs::symlink_metadata(directory.join("claude")).is_err()
    });
    env::join_paths(
        std::iter::once(tools)
            .chain(stub_bin.map(Path::to_owned))
            .chain(inherited),
    )
    .expect("join the Connect child PATH")
}

/// Locate the executable Git that this test can use.
fn git_executable(test_path: &OsStr) -> PathBuf {
    let path = env::split_paths(test_path)
        .map(|directory| directory.join("git"))
        .find(|path| path.is_file() && access(path, Access::EXEC_OK).is_ok())
        .expect("git must be executable on the test PATH");
    absolute(path).expect("resolve git on the test PATH")
}

/// Ask Python for the interpreter that its developer environment selects.
fn python_executable(test_path: &OsStr) -> PathBuf {
    let output = Command::new("python3")
        .args(["-c", "import sys; print(sys.executable)"])
        .env("PATH", test_path)
        .output()
        .expect("python3 must be executable on the test PATH");
    assert!(
        output.status.success(),
        "python3 could not report its executable: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let path = PathBuf::from(OsString::from_vec(
        output
            .stdout
            .strip_suffix(b"\n")
            .unwrap_or(&output.stdout)
            .to_vec(),
    ));
    assert!(
        path.is_absolute() && path.is_file() && access(&path, Access::EXEC_OK).is_ok(),
        "python3 must report an absolute executable path: {path:?}"
    );
    path
}
