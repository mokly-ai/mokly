//! Find the Chromium executable of each picture.

use std::env;
use std::ffi::OsString;
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use super::capture::CaptureError;

/// The executable names that the search tries on `PATH`, in this order.
const NAMES: [&str; 6] = [
    "chrome-headless-shell",
    "chromium",
    "chromium-browser",
    "google-chrome-stable",
    "google-chrome",
    "chrome",
];

/// The app bundles that the search tries on macOS, after `PATH`.
pub const MACOS_BUNDLES: [&str; 2] = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
];

/// Tells whether a path names an executable file.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ExecutablesMock))]
pub trait Executables: Send + Sync {
    /// Whether `path` names a file with an execute permission.
    fn executable(&self, path: &Path) -> bool;
}

/// Reads the file system.
pub struct SystemExecutables;

impl Executables for SystemExecutables {
    fn executable(&self, path: &Path) -> bool {
        fs::metadata(path)
            .is_ok_and(|metadata| metadata.is_file() && metadata.permissions().mode() & 0o111 != 0)
    }
}

/// The browser settings of the process: `MOKLY_BROWSER`, `PATH`, and the app
/// bundles of the platform.
pub struct BrowserLookup {
    setting: Option<OsString>,
    path: Option<OsString>,
    bundles: &'static [&'static str],
    executables: Arc<dyn Executables>,
}

impl BrowserLookup {
    /// Keep the settings. Pass [`MACOS_BUNDLES`] on macOS and no bundles on
    /// other platforms.
    pub fn new(
        setting: Option<OsString>,
        path: Option<OsString>,
        bundles: &'static [&'static str],
        executables: Arc<dyn Executables>,
    ) -> Self {
        Self {
            setting,
            path,
            bundles,
            executables,
        }
    }

    /// Find the browser of one picture. A set `MOKLY_BROWSER` must name an
    /// absolute executable. Otherwise the search takes each name in order, and
    /// for each name the absolute entries of `PATH` in order, then the bundles.
    pub fn find(&self) -> Result<PathBuf, CaptureError> {
        if let Some(setting) = self
            .setting
            .as_deref()
            .filter(|setting| !setting.is_empty())
        {
            let program = Path::new(setting);
            return if program.is_absolute() && self.executables.executable(program) {
                Ok(program.to_owned())
            } else {
                Err(CaptureError::BrowserSetting)
            };
        }
        let directories: Vec<PathBuf> = self
            .path
            .as_deref()
            .map(|path| {
                env::split_paths(path)
                    .filter(|directory| directory.is_absolute())
                    .collect()
            })
            .unwrap_or_default();
        let on_path = NAMES.into_iter().flat_map(|name| {
            directories
                .iter()
                .map(move |directory| directory.join(name))
        });
        on_path
            .chain(self.bundles.iter().map(PathBuf::from))
            .find(|program| self.executables.executable(program))
            .ok_or(CaptureError::NoBrowser)
    }
}

#[cfg(test)]
#[path = "_tests_/lookup_tests.rs"]
mod lookup_tests;
