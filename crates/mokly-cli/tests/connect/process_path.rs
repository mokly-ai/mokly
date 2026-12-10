//! Resolve the test's tools before isolating a Connect child from installed Claude.

use std::env;
use std::ffi::{OsStr, OsString};
use std::fs::Permissions;
use std::os::unix::ffi::OsStringExt;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf, absolute};
use std::process::Command;

use rustix::fs::{Access, access};
use tempfile::Builder;

/// An executable that a process test needs in the Connect child.
pub(super) enum Tool {
    /// Git for checkout discovery and the credential helper.
    Git,
    /// The Python interpreter used by the Claude stub.
    Python,
    /// The program that holds the stderr test's fake Serve open.
    Cat,
    /// Node.js for the npm shim and for serve's sidecars in the Linux lifeline tests.
    #[cfg(target_os = "linux")]
    Node,
}

impl Tool {
    fn name(&self) -> &'static str {
        match self {
            Self::Git => "git",
            Self::Python => "python3",
            Self::Cat => "cat",
            #[cfg(target_os = "linux")]
            Self::Node => "node",
        }
    }
}

/// Build the absolute PATH entries for the required tools and optional Claude.
/// The test owns the private tools directory through its temporary home.
pub(super) fn child_path_entries(
    home: &Path,
    stub_bin: Option<&Path>,
    programs: &[Tool],
) -> Vec<PathBuf> {
    let test_path = env::var_os("PATH").unwrap_or_default();
    let bin = Builder::new()
        .prefix("connect-tools-")
        .permissions(Permissions::from_mode(0o700))
        .tempdir_in(home)
        .unwrap();
    for tool in programs {
        let name = tool.name();
        let path = match tool {
            Tool::Python => python_executable(&test_path),
            _ => executable(&test_path, name),
        };
        symlink(path, bin.path().join(name))
            .unwrap_or_else(|error| panic!("link {name} for the Connect child: {error}"));
    }
    std::iter::once(bin.keep())
        .chain(stub_bin.map(Path::to_owned))
        .collect()
}

/// Locate the requested executable on the test's PATH.
fn executable(test_path: &OsStr, name: &str) -> PathBuf {
    let path = env::split_paths(test_path)
        .map(|directory| directory.join(name))
        .find(|path| path.is_file() && access(path, Access::EXEC_OK).is_ok())
        .unwrap_or_else(|| panic!("{name} must be executable on the test PATH"));
    absolute(path).unwrap_or_else(|error| panic!("resolve {name} on the test PATH: {error}"))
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
