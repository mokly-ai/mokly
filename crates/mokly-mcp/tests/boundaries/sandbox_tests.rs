//! `ChromiumCapture` with a fake browser that cannot start in Chromium's
//! sandbox: the start without the sandbox and its one warning, the error line
//! of a browser that also stops without the sandbox, and a server that runs as
//! root.

use mokly_mcp::browser::{BrowserCapture, ServerProcess};
use mokly_test_support::capture::Trace;
use tracing::Level;

use super::endings::{ANSWERED, Ending, NO_LIBRARY, NO_SANDBOX};
use super::fake_browser::{FakeBrowser, request, server, slot};

/// The fields of each warning that the capture saw, in order.
fn warnings(trace: &Trace) -> Vec<Vec<(String, String)>> {
    trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::WARN)
        .map(|event| event.fields)
        .collect()
}

/// The fields of the warning with `cause`.
fn warning(cause: &str) -> Vec<(String, String)> {
    vec![(
        "message".to_owned(),
        format!("The picture browser runs without Chromium's sandbox: {cause}."),
    )]
}

/// The tool error of a browser that stops with `line` as its error line.
fn stopped(browser: &FakeBrowser, line: &str) -> Result<(), String> {
    Err(format!(
        "The browser {} stopped before it answered: {line}.",
        browser.program().display()
    ))
}

#[tokio::test]
async fn a_browser_that_stops_in_the_sandbox_starts_without_it_for_the_rest_of_the_run() {
    let trace = Trace::default();
    let _capture = tracing::dispatcher::set_default(&trace.dispatcher());
    let browser = FakeBrowser::each(Ending::Aborts(NO_SANDBOX), Ending::Answers);
    let capture = browser.capture(server());
    for _ in 0..2 {
        let picture = capture.capture(request(), slot().await).await;
        assert_eq!(
            picture.map(|_| ()).map_err(|error| error.message()),
            stopped(&browser, ANSWERED)
        );
    }
    assert_eq!(browser.starts(), ["sandbox", "no-sandbox", "no-sandbox"]);
    assert_eq!(warnings(&trace), [warning(NO_SANDBOX)]);
}

#[tokio::test]
async fn a_browser_that_also_stops_without_the_sandbox_names_its_fatal_line_and_keeps_the_sandbox()
{
    let trace = Trace::default();
    let _capture = tracing::dispatcher::set_default(&trace.dispatcher());
    let browser = FakeBrowser::each(Ending::Aborts(NO_SANDBOX), Ending::Aborts(NO_LIBRARY));
    let capture = browser.capture(server());
    for _ in 0..2 {
        let picture = capture.capture(request(), slot().await).await;
        assert_eq!(
            picture.map(|_| ()).map_err(|error| error.message()),
            stopped(&browser, NO_LIBRARY)
        );
    }
    assert_eq!(
        browser.starts(),
        ["sandbox", "no-sandbox", "sandbox", "no-sandbox"]
    );
    assert_eq!(warnings(&trace), Vec::<Vec<(String, String)>>::new());
}

#[tokio::test]
async fn as_root_each_browser_starts_without_the_sandbox_and_the_server_warns_once() {
    let trace = Trace::default();
    let _capture = tracing::dispatcher::set_default(&trace.dispatcher());
    let browser = FakeBrowser::each(Ending::Aborts(NO_SANDBOX), Ending::Answers);
    let capture = browser.capture(ServerProcess {
        root: true,
        ..server()
    });
    for _ in 0..2 {
        let picture = capture.capture(request(), slot().await).await;
        assert_eq!(
            picture.map(|_| ()).map_err(|error| error.message()),
            stopped(&browser, ANSWERED)
        );
    }
    assert_eq!(browser.starts(), ["no-sandbox", "no-sandbox"]);
    assert_eq!(warnings(&trace), [warning("the server runs as root")]);
}
