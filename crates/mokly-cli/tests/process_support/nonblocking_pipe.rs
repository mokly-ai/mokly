//! Set and inspect the status flags of an inherited pipe end.

use std::os::fd::AsFd;

use rustix::fs::{OFlags, fcntl_getfl, fcntl_setfl};

/// Make the end passed to the child nonblocking.
pub(super) fn set_nonblocking(fd: &impl AsFd) {
    let flags = fcntl_getfl(fd).unwrap();
    fcntl_setfl(fd, flags | OFlags::NONBLOCK).unwrap();
}

/// Check the child's flags through a clone of the inherited end.
pub(super) fn assert_blocking(fd: &impl AsFd, stream: &str) {
    assert!(
        !fcntl_getfl(fd).unwrap().contains(OFlags::NONBLOCK),
        "the child left {stream} nonblocking",
    );
}
