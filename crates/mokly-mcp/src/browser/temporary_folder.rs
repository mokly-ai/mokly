//! The temporary folder that Chromium makes files of its own in, inside the
//! profile folder of its browser.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/// The longest path of a socket, in bytes, without its final NUL.
const SOCKET_PATH_LIMIT: usize = if cfg!(target_os = "macos") { 103 } else { 107 };

/// The longest path that Chromium makes for the socket of a profile, below its
/// temporary folder. The name of the folder starts with the name of the build.
/// On macOS, that is the bundle ID, and Chrome for Testing has the longest one.
const SOCKET: &str = if cfg!(target_os = "macos") {
    "com.google.chrome.for.testing.XXXXXX/SingletonSocket"
} else {
    "org.chromium.Chromium.XXXXXX/SingletonSocket"
};

/// Make a temporary folder inside the folder `profile`, whose deletion then
/// takes each file that a killed browser leaves. It is `None` when the path of
/// the socket would be too long there, because Chromium then does not start.
pub(super) fn make(profile: &Path) -> io::Result<Option<PathBuf>> {
    let folder = profile.join("tmp");
    if !takes_socket(&folder) {
        return Ok(None);
    }
    fs::create_dir(&folder)?;
    Ok(Some(folder))
}

/// Whether Chromium can listen on its socket below `folder`.
fn takes_socket(folder: &Path) -> bool {
    folder.join(SOCKET).as_os_str().len() <= SOCKET_PATH_LIMIT
}

#[cfg(test)]
#[path = "_tests_/temporary_folder_tests.rs"]
mod temporary_folder_tests;
