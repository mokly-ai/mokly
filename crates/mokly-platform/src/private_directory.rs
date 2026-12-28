//! Temporary directories for data that only the current user may read.

use std::io;
use std::path::Path;

use tempfile::{Builder, TempDir};

/// Create an empty directory with a new name below `parent`. Its value removes it on
/// drop, unless the caller keeps it.
///
/// On Unix, the directory gets mode 0700, whatever the umask is. A volume that ignores
/// Unix modes applies its own mode. On Windows, the directory gets the access rules of
/// `parent`.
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
