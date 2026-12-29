//! `ChromiumCapture` with a fake browser that makes pictures: a browser
//! without the sandbox of Chromium sends each request but those of the origin
//! of its document to a dead proxy, and its picture says so. A browser in the
//! sandbox gets no proxy.

use mokly_mcp::browser::{BrowserCapture, Picture, PictureRequest, ServerProcess};
use url::Url;

use super::endings::{Ending, NO_SANDBOX, PNG};
use super::fake_browser::{FakeBrowser, request, server, slot};

/// The proxy switch of a browser without the sandbox.
const DEAD_PROXY: &str = "--proxy-server=http://127.0.0.1:0";

/// The proxy switches of a browser without the sandbox for a document of
/// `origin`.
fn serve_only(origin: &str) -> Vec<String> {
    vec![
        DEAD_PROXY.to_owned(),
        format!("--proxy-bypass-list=<-loopback>;{origin}"),
    ]
}

/// The picture of the fake browser in the desktop frame.
fn picture(serve_only: bool) -> Result<Picture, String> {
    Ok(Picture {
        png: PNG.to_owned(),
        width: 1280,
        height: 800,
        cut: false,
        serve_only,
    })
}

/// The picture request of `document`.
fn request_of(document: &str) -> PictureRequest {
    PictureRequest {
        url: Url::parse(document).unwrap(),
        ..request()
    }
}

#[tokio::test]
async fn each_browser_without_the_sandbox_reaches_only_the_origin_of_its_document_and_says_so() {
    let browser = FakeBrowser::each(Ending::Aborts(NO_SANDBOX), Ending::Pictures);
    let capture = browser.capture(server());
    for document in [
        "http://127.0.0.1:9/page/index.html",
        "http://localhost:4173/static/page/index.html",
    ] {
        let taken = capture.capture(request_of(document), slot().await).await;
        assert_eq!(
            taken.map_err(|error| error.message()),
            picture(true),
            "{document}"
        );
    }
    assert_eq!(browser.starts(), ["sandbox", "no-sandbox", "no-sandbox"]);
    assert_eq!(
        browser.proxies(),
        [
            vec![],
            serve_only("http://127.0.0.1:9"),
            serve_only("http://localhost:4173")
        ]
    );
}

#[tokio::test]
async fn a_browser_in_the_sandbox_gets_no_proxy_and_its_picture_no_note() {
    let browser = FakeBrowser::write(Ending::Pictures);
    let taken = browser
        .capture(server())
        .capture(request(), slot().await)
        .await;
    assert_eq!(taken.map_err(|error| error.message()), picture(false));
    assert_eq!(browser.starts(), ["sandbox"]);
    assert_eq!(browser.proxies(), [Vec::<String>::new()]);
}

#[tokio::test]
async fn as_root_the_first_browser_reaches_only_the_origin_of_its_document() {
    let browser = FakeBrowser::each(Ending::Aborts(NO_SANDBOX), Ending::Pictures);
    let capture = browser.capture(ServerProcess {
        root: true,
        ..server()
    });
    let taken = capture.capture(request(), slot().await).await;
    assert_eq!(taken.map_err(|error| error.message()), picture(true));
    assert_eq!(browser.starts(), ["no-sandbox"]);
    assert_eq!(browser.proxies(), [serve_only("http://127.0.0.1:9")]);
}
