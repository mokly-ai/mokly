//! `render_entry`: the view of each kind of entry, its picture request and
//! line, and each refusal.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::slice;
use std::sync::{Arc, Mutex};

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::{namespace, routes};
use serde_json::json;
use unimock::{Clause, MockFn, Unimock, matching};
use url::Url;

use crate::browser::{
    BrowserCaptureMock, CaptureError, Frame, Layout, Picture, PictureRequest, PictureSlot,
};
use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{fixture, index_read, no_build_state, refused, text, tools};
use crate::tools::{Content, ToolName, ToolOutput, Tools};

/// A serve whose index is the fixture at each read and whose document read
/// records its address and answers `status`.
fn serve(
    status: Result<u16, ServeError>,
    documents: Arc<Mutex<Vec<Url>>>,
    build_state: impl Clause,
) -> Unimock {
    let status = Mutex::new(Some(status));
    let body = fixture().into_bytes();
    Unimock::new((
        ServeReaderMock::index
            .each_call(matching!(_))
            .answers_arc(Arc::new(
                move |_, _: &ServeOrigin| -> Result<Vec<u8>, ServeError> { Ok(body.clone()) },
            )),
        ServeReaderMock::document
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _: &ServeOrigin, url: &Url| {
                documents.lock().unwrap().push(url.clone());
                status.lock().unwrap().take().unwrap()
            })),
        build_state,
    ))
}

/// A browser that records its request and gives `picture`.
fn browser(
    picture: Result<Picture, CaptureError>,
    requests: Arc<Mutex<Vec<PictureRequest>>>,
) -> Unimock {
    let picture = Mutex::new(Some(picture));
    Unimock::new(
        BrowserCaptureMock::capture
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(
                move |_, request: PictureRequest, _: PictureSlot| {
                    requests.lock().unwrap().push(request);
                    let picture = picture.lock().unwrap().take().unwrap();
                    Box::pin(async move { picture })
                },
            )),
    )
}

fn address(route: &str) -> Url {
    Url::parse(&format!(
        "http://127.0.0.1:4173/{}",
        routes::encode(&namespace::generated(route))
    ))
    .unwrap()
}

#[tokio::test]
async fn an_entry_without_a_matching_view_gives_its_refusal() {
    for (arguments, message) in [
        (
            json!({"path": "nope"}),
            "The catalogue has no current entry at nope. Call list_entries for the paths.",
        ),
        (
            json!({"path": "flow/buy"}),
            "flow/buy is a use case, which has no document of its own. Render one of its step screens: shop/cart, shop/cart/empty.",
        ),
        (
            json!({"path": "shop/cart/empty", "colorScheme": "dark"}),
            "shop/cart/empty has no any dark view. Its views: mobile light, desktop light.",
        ),
        (
            json!({"path": "kit/button/primary", "viewport": "mobile", "colorScheme": "dark"}),
            "kit/button/primary has no desktop dark view. Its views: desktop light.",
        ),
        (
            json!({"path": "guide/start", "colorScheme": "dark"}),
            "guide/start is a page, which has only a light document.",
        ),
        (
            json!({"path": "guide/plain", "colorScheme": "dark"}),
            "guide/plain has no dark document. Its schemes: light.",
        ),
    ] {
        let tools = tools(Unimock::new(index_read(&fixture())), Unimock::new(()));
        assert_eq!(
            text(&tools, ToolName::RenderEntry, arguments.clone()).await,
            (message.to_owned(), true),
            "{arguments}"
        );
    }
}

#[tokio::test]
async fn invalid_arguments_give_a_tool_error_before_any_read() {
    for (arguments, cause) in [
        (
            json!({"path": "shop/cart", "fullpage": true}),
            "unknown field `fullpage`, expected one of `path`, `viewport`, `colorScheme`, `fullPage`",
        ),
        (
            json!({"path": "shop/cart", "viewport": "tablet"}),
            "unknown variant `tablet`, expected `mobile` or `desktop`",
        ),
        (json!({}), "missing field `path`"),
        (
            json!("shop/cart"),
            "invalid type: string \"shop/cart\", expected an object",
        ),
    ] {
        let tools = tools(Unimock::new(()), Unimock::new(()));
        assert_eq!(
            text(&tools, ToolName::RenderEntry, arguments.clone()).await,
            (
                format!("The arguments of render_entry are not valid: {cause}."),
                true
            ),
            "{arguments}"
        );
    }
}

#[tokio::test]
async fn a_document_that_serve_does_not_give_ends_the_call() {
    for (status, message) in [
        (
            Ok(404),
            "Serve has no document for shop/cart now. The catalogue changed while the picture was made. Try again.",
        ),
        (
            Ok(500),
            "Serve could not render shop/cart. Serve shows the cause only on its terminal. To see it, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores.",
        ),
        (Ok(302), "Serve answered 302 for the document of shop/cart."),
        (
            Err(refused()),
            "Serve did not answer at http://127.0.0.1:4173: refused.",
        ),
    ] {
        let tools = tools(serve(status, Arc::default(), ()), Unimock::new(()));
        assert_eq!(
            text(&tools, ToolName::RenderEntry, json!({"path": "shop/cart"})).await,
            (message.to_owned(), true)
        );
    }
}

#[tokio::test]
async fn each_kind_of_entry_gets_its_picture_request_and_its_line() {
    let framed = Layout::Frame { full_page: false };
    for (arguments, route, frame, scheme, layout, taken, line) in [
        (
            json!({"path": "shop/cart"}),
            routes::view("shop/cart", Viewport::Mobile, ColorScheme::Light),
            Frame::Mobile,
            ColorScheme::Light,
            framed,
            (390, 844, false, false),
            "shop/cart · Mobile · Light · 390 × 844 · revision 7",
        ),
        (
            json!({"path": "shop/cart", "viewport": "desktop", "colorScheme": "dark", "fullPage": true}),
            routes::view("shop/cart", Viewport::Desktop, ColorScheme::Dark),
            Frame::Desktop,
            ColorScheme::Dark,
            Layout::Frame { full_page: true },
            (1280, 4000, true, true),
            "shop/cart · Desktop · Dark · 1280 × 4000 · revision 7 · cut at 4,000 pixels · without content from other sites",
        ),
        (
            json!({"path": "kit/button"}),
            routes::view("kit/button", Viewport::Desktop, ColorScheme::Light),
            Frame::Desktop,
            ColorScheme::Light,
            Layout::Component,
            (148, 88, false, false),
            "kit/button · Desktop · Light · 148 × 88 · revision 7",
        ),
        (
            json!({"path": "kit/button", "viewport": "mobile", "colorScheme": "dark", "fullPage": true}),
            routes::view("kit/button", Viewport::Desktop, ColorScheme::Dark),
            Frame::Desktop,
            ColorScheme::Dark,
            Layout::Component,
            (4000, 86, true, false),
            "kit/button · Desktop · Dark · 4000 × 86 · revision 7 · cut at 4,000 pixels",
        ),
        (
            json!({"path": "guide/start", "viewport": "mobile"}),
            routes::document("guide/start", ColorScheme::Light),
            Frame::Mobile,
            ColorScheme::Light,
            framed,
            (390, 844, false, false),
            "guide/start · Mobile · Light · 390 × 844 · revision 7",
        ),
        (
            json!({"path": "guide/start"}),
            routes::document("guide/start", ColorScheme::Light),
            Frame::Reading,
            ColorScheme::Light,
            framed,
            (760, 800, false, false),
            "guide/start · Reading · Light · 760 × 800 · revision 7",
        ),
        (
            json!({"path": "guide/notes", "colorScheme": "dark"}),
            routes::document("guide/notes", ColorScheme::Dark),
            Frame::Reading,
            ColorScheme::Dark,
            framed,
            (760, 800, false, true),
            "guide/notes · Reading · Dark · 760 × 800 · revision 7 · without content from other sites",
        ),
    ] {
        let (width, height, cut, serve_only) = taken;
        let documents = Arc::new(Mutex::new(Vec::new()));
        let requests = Arc::new(Mutex::new(Vec::new()));
        let picture = Picture {
            png: "UE5H".into(),
            width,
            height,
            cut,
            serve_only,
        };
        let tools = tools(
            serve(Ok(200), documents.clone(), no_build_state()),
            browser(Ok(picture), requests.clone()),
        );
        let output = tools.call(ToolName::RenderEntry, arguments.clone()).await;
        assert_eq!(
            output,
            ToolOutput {
                content: vec![
                    Content::Image {
                        data: "UE5H".into(),
                        mime_type: "image/png".into()
                    },
                    Content::Text { text: line.into() },
                ],
                is_error: false,
            },
            "{arguments}"
        );
        let url = address(&route);
        assert_eq!(
            *documents.lock().unwrap(),
            slice::from_ref(&url),
            "{arguments}"
        );
        assert_eq!(
            *requests.lock().unwrap(),
            [PictureRequest {
                url,
                frame,
                scheme,
                layout
            }],
            "{arguments}"
        );
    }
}

#[tokio::test]
async fn a_failed_picture_gives_the_browser_error() {
    let tools = tools(
        serve(Ok(200), Arc::default(), ()),
        browser(Err(CaptureError::NoBrowser), Arc::default()),
    );
    let (message, error) = text(&tools, ToolName::RenderEntry, json!({"path": "shop/cart"})).await;
    assert_eq!(
        (message.as_str(), error),
        (
            "No Chromium browser was found. Install Chromium or Google Chrome, or set MOKLY_BROWSER to the path of one.",
            true
        )
    );
}
