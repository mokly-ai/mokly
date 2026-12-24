//! File links in Changes fixtures.

use std::path::Path;

/// Link a file into an isolated fixture.
pub(super) fn link_file(target: &Path, link: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, link).unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_file(target, link).unwrap();
}
