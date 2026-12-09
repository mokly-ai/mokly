//! `ChromiumCapture` with a fake browser: a picture that fails and a picture
//! whose future drops each end the browser, the child that it started, and its
//! profile folder.

use std::sync::Arc;

use mokly_mcp::browser::{
    BrowserCapture, BrowserLookup, ChromiumCapture, Frame, Layout, PictureRequest,
    SystemExecutables,
};
use mokly_model::axes::ColorScheme;
use mokly_platform::processes::SystemProcessGroups;
use url::Url;

use super::fake_browser::{Ending, FakeBrowser, LAST_LINE};

/// The capture of the system, with `MOKLY_BROWSER` set to the fake browser.
fn capture(browser: &FakeBrowser) -> ChromiumCapture {
    let lookup = BrowserLookup::new(
        Some(browser.program().into()),
        None,
        &[],
        Arc::new(SystemExecutables),
    );
    ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups))
}

/// A picture of a document that the fake browser never loads.
fn request() -> PictureRequest {
    PictureRequest {
        url: Url::parse("http://127.0.0.1:9/page/index.html").unwrap(),
        frame: Frame::Desktop,
        scheme: ColorScheme::Light,
        layout: Layout::Frame { full_page: false },
    }
}

#[tokio::test]
async fn a_browser_that_stops_early_gives_its_last_error_line_and_leaves_nothing() {
    let browser = FakeBrowser::write(Ending::Fails);
    let picture = capture(&browser).capture(request()).await;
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
    let capture = capture(&browser);
    // The picture runs until the browser has recorded its facts. Then the
    // select ends, and its drop ends the picture.
    let started = tokio::select! {
        picture = capture.capture(request()) => {
            panic!("the picture ended: {:?}", picture.map_err(|error| error.message()))
        }
        started = browser.started() => started,
    };
    started.expect_gone().await;
}
