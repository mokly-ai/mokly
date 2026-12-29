//! A pseudo-terminal and a small HTML catalogue for tests of terminal output.

use std::fs::{self, File};
use std::os::fd::FromRawFd;
use std::path::Path;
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

/// Write the catalogue and its viewer files under `root`.
pub(super) fn fixture(root: &Path) {
    for (path, bytes) in [
        ("mokly.config.json", "{}"),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<h1>Home</h1>",
        ),
        (
            "viewer/browser.manifest.json",
            r#"{"schemaVersion":1,"modules":["shell.js","frame-probe.js"]}"#,
        ),
        ("viewer/browser/shell.js", ""),
        ("viewer/browser/frame-probe.js", ""),
        ("viewer/shell.css", ""),
        ("viewer/assets/fonts/Geist-Variable.woff2", ""),
        ("viewer/assets/fonts/GeistMono-Variable.woff2", ""),
        ("viewer/assets/brand.svg", "<svg/>"),
    ] {
        let path = root.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }
}
