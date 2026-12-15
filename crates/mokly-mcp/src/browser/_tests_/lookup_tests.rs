//! The order of the browser search and its two refusals.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::browser::capture::CaptureError;

use super::{BrowserLookup, ExecutablesMock, MACOS_BUNDLES};

/// A lookup whose file system has these executable files and nothing else.
fn lookup(
    setting: Option<&str>,
    path: Option<&str>,
    bundles: &'static [&'static str],
    executables: &[&str],
) -> BrowserLookup {
    let executables: Vec<PathBuf> = executables.iter().map(PathBuf::from).collect();
    let files = Unimock::new(
        ExecutablesMock::executable
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, candidate: &Path| {
                executables.iter().any(|file| file == candidate)
            })),
    );
    BrowserLookup::new(
        setting.map(OsString::from),
        path.map(OsString::from),
        bundles,
        Arc::new(files),
    )
}

#[test]
fn a_set_mokly_browser_wins_over_path() {
    let found = lookup(
        Some("/opt/browser/chrome"),
        Some("/usr/bin"),
        &[],
        &["/opt/browser/chrome", "/usr/bin/chromium"],
    )
    .find();
    assert_eq!(
        found.ok().as_deref(),
        Some(Path::new("/opt/browser/chrome"))
    );
}

#[test]
fn a_set_mokly_browser_must_be_an_absolute_executable() {
    let not_executable = lookup(
        Some("/opt/browser/chrome"),
        Some("/usr/bin"),
        &[],
        &["/usr/bin/chromium"],
    );
    assert!(matches!(
        not_executable.find(),
        Err(CaptureError::BrowserSetting)
    ));
    let relative = BrowserLookup::new(
        Some(OsString::from("chromium")),
        Some(OsString::from("/usr/bin")),
        &[],
        Arc::new(Unimock::new(())),
    );
    assert!(matches!(relative.find(), Err(CaptureError::BrowserSetting)));
    assert_eq!(
        CaptureError::BrowserSetting.message(),
        "MOKLY_BROWSER must be the absolute path of a Chromium executable."
    );
}

#[test]
fn path_is_searched_by_name_first_and_only_in_its_absolute_entries() {
    let found = lookup(
        Some(""),
        Some("bin:/usr/bin::/opt/bin"),
        &MACOS_BUNDLES,
        &[
            "bin/chrome-headless-shell",
            "/usr/bin/google-chrome",
            "/opt/bin/chromium",
            MACOS_BUNDLES[0],
        ],
    )
    .find();
    assert_eq!(found.ok().as_deref(), Some(Path::new("/opt/bin/chromium")));
}

#[test]
fn the_bundles_come_after_path_and_none_found_is_refused() {
    let bundle = lookup(None, Some("/usr/bin"), &MACOS_BUNDLES, &[MACOS_BUNDLES[1]]).find();
    assert_eq!(bundle.ok().as_deref(), Some(Path::new(MACOS_BUNDLES[1])));
    let none = lookup(None, Some("/usr/bin"), &[], &[MACOS_BUNDLES[1]]).find();
    assert!(matches!(none, Err(CaptureError::NoBrowser)));
    assert_eq!(
        CaptureError::NoBrowser.message(),
        "No Chromium browser was found. Install Chromium or Google Chrome, or set MOKLY_BROWSER to the path of one."
    );
}
