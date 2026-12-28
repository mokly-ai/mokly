//! Temporary directories for data that only the current user may read.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use tempfile::{Builder, TempDir};

/// The roots that replace a default temporary folder inside the checkout, in order.
#[cfg(unix)]
const OTHER_ROOTS: [&str; 2] = ["/tmp", "/var/tmp"];
#[cfg(not(unix))]
const OTHER_ROOTS: [&str; 0] = [];

/// A private directory outside a checkout, with the temporary folder that holds it.
#[derive(Debug)]
pub struct Outside {
    /// The directory. It is an absolute path without symbolic links.
    pub directory: TempDir,
    /// The temporary folder that holds the directory: the default one as the system names
    /// it, or the one that replaced it. A child program that writes temporary files of its
    /// own needs it as its `TMPDIR`.
    pub root: PathBuf,
}

/// Create an empty directory as [`create`] does, below a temporary folder that is outside
/// `checkout`, the path that `fs::canonicalize` gives for the root of the checkout.
///
/// The default temporary folder of `tempfile` comes first. When it is inside the checkout,
/// Unix tries `/tmp` and then `/var/tmp`. The call fails when the default folder does not
/// exist, and when no folder outside the checkout takes the directory.
pub fn create_outside(checkout: &Path, prefix: &str) -> io::Result<Outside> {
    let default = tempfile::env::temp_dir();
    let resolved = fs::canonicalize(&default).map_err(|error| {
        let text = format!(
            "could not resolve the temporary folder {}: {error}",
            default.display()
        );
        io::Error::new(error.kind(), text)
    })?;
    if !resolved.starts_with(checkout) {
        return Ok(Outside {
            directory: create(&resolved, prefix)?,
            root: default,
        });
    }
    for other in OTHER_ROOTS {
        if let Ok(root) = fs::canonicalize(other)
            && !root.starts_with(checkout)
            && let Ok(directory) = create(&root, prefix)
        {
            return Ok(Outside { directory, root });
        }
    }
    Err(io::Error::other(
        "could not create a temporary folder outside the checkout",
    ))
}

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
