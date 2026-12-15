//! The variables of the server's environment that each browser gets.

use std::ffi::{OsStr, OsString};

/// The variables that a browser gets when the server has them: the home and
/// temporary folders, the search path, the time zone, the language, the
/// display, and the proxy settings.
const NAMES: [&str; 16] = [
    "HOME",
    "PATH",
    "TMPDIR",
    "TZ",
    "LANG",
    "LANGUAGE",
    "DISPLAY",
    "WAYLAND_DISPLAY",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "NO_PROXY",
    "http_proxy",
    "https_proxy",
    "all_proxy",
    "no_proxy",
];

/// The prefixes of the other variables that a browser gets: the locale, the
/// base folders of the desktop, and the font settings.
const PREFIXES: [&str; 3] = ["LC_", "XDG_", "FONTCONFIG_"];

/// Keep the variables of `server` that a browser needs, in their order. No
/// other variable of the server, such as a credential of the agent, reaches
/// the browser.
pub(super) fn browser_environment(server: Vec<(OsString, OsString)>) -> Vec<(OsString, OsString)> {
    server
        .into_iter()
        .filter(|(name, _)| needed(name))
        .collect()
}

/// Whether a browser gets the variable `name`.
fn needed(name: &OsStr) -> bool {
    let name = name.as_encoded_bytes();
    NAMES.iter().any(|needed| name == needed.as_bytes())
        || PREFIXES
            .iter()
            .any(|prefix| name.starts_with(prefix.as_bytes()))
}
