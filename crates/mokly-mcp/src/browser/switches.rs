//! The command line of one headless Chromium: the pipe, the profile folder,
//! the switches of a picture, and the switches of a browser without the
//! sandbox of Chromium.

use std::ffi::OsString;
use std::path::Path;

use url::Url;

/// The switches of Playwright's default headless Chromium that the picture
/// needs, after the pipe and the profile folder, except its `--no-sandbox`.
/// `scriptEnabled=false` turns scripts off in each renderer process from its
/// start, so a frame in another process, such as a frame from another site or
/// a sandboxed frame, runs no script either.
const SWITCHES: [&str; 16] = [
    "--hide-scrollbars",
    "--mute-audio",
    "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4,scriptEnabled=false",
    "--force-color-profile=srgb",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-default-apps",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--disable-sync",
    "--disable-breakpad",
    "--metrics-recording-only",
    "--password-store=basic",
    "--use-mock-keychain",
];

/// The proxy of each request of a browser without the sandbox, except a
/// request to the origin of its document. No socket can listen on port 0,
/// because a bind to port 0 takes a free port. So each connection to this
/// proxy fails at once on every host, with a refusal on Linux and an address
/// error on macOS, and no other process can answer it, as it could on a port
/// that a container or macOS lets each user listen on. The browser spec checks
/// with a real Chromium that such a browser sends no request to another
/// origin.
const DEAD_PROXY: &str = "--proxy-server=http://127.0.0.1:0";

/// The start of the proxy bypass list. `<-loopback>` ends the bypass of each
/// loopback host that Chromium has by default, so another port or another
/// name of the same machine also goes to the dead proxy.
const BYPASS: &str = "--proxy-bypass-list=<-loopback>";

/// Whether a browser starts in the sandbox of Chromium.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Sandbox {
    /// The sandbox of Chromium holds each renderer process.
    On,
    /// The browser starts with `--no-sandbox`, and it reaches only the origin
    /// of its document.
    Off,
}

/// The arguments of a browser with the profile folder `profile`, for the
/// picture of `document`. A browser without the sandbox sends each request
/// to a proxy that does not answer, except a request to the origin of
/// `document`, so its renderers parse no content from other sites.
pub(super) fn arguments(profile: &Path, sandbox: Sandbox, document: &Url) -> Vec<OsString> {
    let mut profile_switch = OsString::from("--user-data-dir=");
    profile_switch.push(profile);
    let mut arguments: Vec<OsString> = [
        "--headless",
        "--remote-debugging-pipe",
        "--no-startup-window",
    ]
    .into_iter()
    .map(OsString::from)
    .collect();
    arguments.push(profile_switch);
    if sandbox == Sandbox::Off {
        arguments.push("--no-sandbox".into());
        arguments.push(DEAD_PROXY.into());
        arguments.push(bypass_list(document).into());
    }
    arguments.extend(SWITCHES.into_iter().map(OsString::from));
    arguments
}

/// The proxy bypass list: `<-loopback>`, and the origin of `document` with
/// its port always written, as `{scheme}://{host}:{port}`. An IPv6 host keeps
/// its brackets. A document without a host or a port bypasses nothing, so
/// each of its requests goes to the dead proxy.
fn bypass_list(document: &Url) -> String {
    match (document.host_str(), document.port_or_known_default()) {
        (Some(host), Some(port)) => format!("{BYPASS};{}://{host}:{port}", document.scheme()),
        _ => BYPASS.to_owned(),
    }
}

#[cfg(test)]
#[path = "_tests_/switches_tests.rs"]
mod switches_tests;
