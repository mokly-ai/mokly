//! A pseudo-terminal for tests of terminal output.

use std::fs::File;
use std::os::fd::FromRawFd;
use std::ptr;

/// Return the two ends of a pseudo-terminal: the test's end and the command's end.
pub(super) fn terminal() -> (File, File) {
    let mut master = -1;
    let mut slave = -1;
    // SAFETY: openpty initializes two descriptor slots. Null options select defaults.
    let result = unsafe {
        libc::openpty(
            &mut master,
            &mut slave,
            ptr::null_mut(),
            ptr::null_mut(),
            ptr::null_mut(),
        )
    };
    assert_eq!(result, 0);
    for descriptor in [master, slave] {
        // SAFETY: both live descriptors belong to this fixture.
        assert_eq!(
            unsafe { libc::fcntl(descriptor, libc::F_SETFD, libc::FD_CLOEXEC) },
            0
        );
    }
    // SAFETY: successful openpty gives two distinct owned descriptors.
    unsafe { (File::from_raw_fd(master), File::from_raw_fd(slave)) }
}
