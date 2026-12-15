//! Install a fake real `gh` that reports what it received.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

/// Make an executable fake `gh` in `bin` that exits with `status`.
///
/// It prints one JSON line with its arguments and the values of `GH_TOKEN`,
/// `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` and `GITHUB_ENTERPRISE_TOKEN`, `null`
/// for an unset variable. It needs `python3`.
pub(super) fn install(bin: &Path, status: u8) -> PathBuf {
    fs::create_dir_all(bin).unwrap();
    let path = bin.join("gh");
    let source = include_str!("fixtures/gh.py").replace("@EXIT_STATUS@", &status.to_string());
    fs::write(&path, source).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
    path
}
