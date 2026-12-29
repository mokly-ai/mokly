//! `ChromiumCapture` with a fake browser: a picture that fails and a picture
//! whose future drops each end the browser, the child that it started, and its
//! profile folder, and each browser gets only the variables that it needs.

use std::collections::BTreeMap;
use std::env;
use std::ffi::OsString;

use mokly_mcp::browser::{BrowserCapture, ServerProcess};

use super::endings::{Ending, LAST_LINE};
use super::fake_browser::{FakeBrowser, request, server, slot};

#[tokio::test]
async fn a_browser_that_stops_early_gives_its_last_error_line_and_leaves_nothing() {
    let browser = FakeBrowser::write(Ending::Fails);
    let picture = browser
        .capture(server())
        .capture(request(), slot().await)
        .await;
    assert_eq!(
        picture.map_err(|error| error.message()),
        Err(format!(
            "The browser {} stopped before it answered: {LAST_LINE}.",
            browser.program().display()
        ))
    );
    browser.started().await.expect_gone().await;
}

#[tokio::test]
async fn a_dropped_picture_ends_its_browser_and_leaves_nothing() {
    let browser = FakeBrowser::write(Ending::Waits);
    let capture = browser.capture(server());
    // The picture runs until the browser has recorded its facts. Then the
    // select ends, and its drop ends the picture.
    let started = tokio::select! {
        picture = capture.capture(request(), slot().await) => {
            panic!("the picture ended: {:?}", picture.map_err(|error| error.message()))
        }
        started = browser.started() => started,
    };
    started.expect_gone().await;
}

#[tokio::test]
async fn a_checkout_that_holds_each_temporary_folder_gets_no_browser() {
    let browser = FakeBrowser::write(Ending::Fails);
    let capture = browser.capture(ServerProcess {
        checkout: Some("/".into()),
        ..server()
    });
    let picture = capture.capture(request(), slot().await).await;
    assert_eq!(
        picture.map_err(|error| error.message()),
        Err(format!(
            "The browser {} could not start: could not create a temporary folder outside the checkout.",
            browser.program().display()
        ))
    );
    assert_eq!(browser.starts(), Vec::<String>::new());
}

#[tokio::test]
async fn each_browser_gets_only_the_variables_of_the_server_that_it_needs() {
    let path = env::var("PATH").unwrap();
    let variable = |name: &str, value: &str| (OsString::from(name), OsString::from(value));
    let browser = FakeBrowser::write(Ending::Fails);
    let capture = browser.capture(ServerProcess {
        environment: vec![
            variable("PATH", &path),
            variable("MOKLY_MCP_TEST_SECRET", "a credential of the agent"),
            variable("HOME", "/home/agent"),
            variable("HOMEBREW_PREFIX", "/opt/homebrew"),
            variable("LC_ALL", "C"),
            variable("XDG_RUNTIME_DIR", "/run/user/1000"),
            variable("no_proxy", "localhost"),
        ],
        root: false,
        checkout: None,
    });
    capture.capture(request(), slot().await).await.unwrap_err();
    let mut environment = browser.environment();
    // The server gives the browser a temporary folder of its own.
    environment.retain(|name, _| !name.ends_with("TMPDIR"));
    // The names come first, so that a failure shows no value of a variable
    // that the test did not give.
    assert_eq!(
        environment.keys().collect::<Vec<_>>(),
        ["HOME", "LC_ALL", "PATH", "XDG_RUNTIME_DIR", "no_proxy"]
    );
    assert_eq!(
        environment,
        BTreeMap::from([
            ("HOME".to_owned(), "/home/agent".to_owned()),
            ("LC_ALL".to_owned(), "C".to_owned()),
            ("PATH".to_owned(), path),
            ("XDG_RUNTIME_DIR".to_owned(), "/run/user/1000".to_owned()),
            ("no_proxy".to_owned(), "localhost".to_owned()),
        ])
    );
}
