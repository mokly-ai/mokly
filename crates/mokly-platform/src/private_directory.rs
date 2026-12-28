//! Temporary directories for data that only the current user may read.

use std::io;
use std::path::Path;

use tempfile::{Builder, TempDir};

/// Create an empty directory with a new name below `parent`. Its value removes it on
/// drop, unless the caller keeps it.
///
/// On Unix, the call asks for mode 0700, so no other account gets access. The umask can
/// only take more away. A volume that ignores Unix modes applies its own mode. On Windows,
/// the directory gets the access rules of `parent`.
pub fn create(parent: &Path, prefix: &str) -> io::Result<TempDir> {
    let mut builder = Builder::new();
    builder.prefix(prefix);
    #[cfg(unix)]
    {
        use std::fs::Permissions;
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(Permissions::from_mode(0o700));
    }
    builder.tempdir_in(parent)
}
