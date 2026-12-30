//! The kind of a Windows link.

use std::path::Path;

#[cfg(windows)]
use windows_sys::Win32::System::SystemServices::IO_REPARSE_TAG_MOUNT_POINT;

/// Whether `path` is a Windows junction or a volume mount point. The standard library calls it a
/// symbolic link, but other programs, such as Git, read it as a folder. A path that cannot be
/// opened is no junction, and only Windows has junctions.
pub fn is_junction(path: &Path) -> bool {
    #[cfg(windows)]
    return crate::windows::reparse_tag(path).is_ok_and(|tag| tag == IO_REPARSE_TAG_MOUNT_POINT);
    #[cfg(not(windows))]
    {
        let _ = path;
        false
    }
}
