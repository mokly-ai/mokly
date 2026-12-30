//! `describe_element`: the view of a description, its regions, the found
//! element with its holding instance, and each refusal.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};
use url::Url;

use crate::browser::{
    BrowserCaptureMock, DescribeRequest, Described, DescribedBox, DescribedPart, Frame, PictureSlot,
};
use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::ToolName;
use crate::tools::support::{fixture, index_read, no_build_state, text, tools};

/// The detail file of the `shop/cart` family: one Button in each view.
const CART: &str = include_str!("fixtures/cart-detail.json");

/// The description of the Check out button of the cart on desktop in light.
fn element() -> Value {
    json!({
        "screenPath": "shop/cart",
        "viewport": "desktop",
        "colorScheme": "light",
        "owner": { "kind": "instance", "key": "k".repeat(64), "copy": 0 },
        "path": [0],
        "tag": "button",
        "id": null,
        "className": "checkout",
        "text": 1,
    })
}

/// A serve with the fixture index, whose documents answer 200, and whose
/// detail file is the cart's. A call that answers reads the build state.
fn serve(answers: bool) -> Unimock {
    let document = ServeReaderMock::document
        .some_call(matching!(_, _))
        .answers(&|_, _, _| Ok(200));
    let detail = ServeReaderMock::detail
        .some_call(matching!(_, _, _))
        .answers(
            &|_, _: &ServeOrigin, _: &str, _: &str| -> Result<Vec<u8>, ServeError> {
                Ok(CART.as_bytes().to_vec())
            },
        );
    if answers {
        Unimock::new((index_read(&fixture()), document, detail, no_build_state()))
    } else {
        Unimock::new((index_read(&fixture()), document, detail))
    }
}

/// A browser that records its request and gives `described`.
fn browser(described: Option<Described>, requests: Arc<Mutex<Vec<DescribeRequest>>>) -> Unimock {
    let described = Mutex::new(Some(described));
    Unimock::new(
        BrowserCaptureMock::describe
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(
                move |_, request: DescribeRequest, _: PictureSlot| {
                    requests.lock().unwrap().push(request);
                    let described = described.lock().unwrap().take().unwrap();
                    Box::pin(async move { Ok(described) })
                },
            )),
    )
}

fn part(value: &str, length: usize) -> DescribedPart {
    DescribedPart {
        value: value.into(),
        length,
    }
}

fn found(region: Option<usize>) -> Described {
    Described {
        matched: "exact".into(),
        tag: "button".into(),
        id: None,
        class_name: Some("checkout".into()),
        text: part("Check out", 9),
        html: part(&"h".repeat(2000), 2600),
        border_box: DescribedBox {
            x: 10.0,
            y: 20.0,
            width: 120.0,
            height: 40.0,
        },
        styles: BTreeMap::from([("border-radius".into(), "4px".into())]),
        region,
    }
}

#[tokio::test]
async fn a_found_element_gives_its_fields_and_its_holding_instance() {
    let requests = Arc::new(Mutex::new(Vec::new()));
    let tools = tools(serve(true), browser(Some(found(Some(0))), requests.clone()));
    let (text, error) = text(
        &tools,
        ToolName::DescribeElement,
        json!({ "element": element() }),
    )
    .await;
    assert!(!error, "{text}");
    let requests = requests.lock().unwrap();
    let request = &requests[0];
    assert_eq!(request.page.frame, Frame::Desktop);
    assert_eq!(request.element, element());
    assert!(!request.root);
    assert_eq!(request.regions.len(), 1);
    assert_eq!(request.regions[0].kind, "instance");
    let key = request.regions[0].key.clone().unwrap();
    let url: &Url = &request.page.url;
    assert!(url.path().contains("shop/cart"), "{url}");
    let answer: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(answer["match"], "exact");
    assert_eq!(answer["tag"], "button");
    assert_eq!(answer["id"], Value::Null);
    assert_eq!(answer["className"], "checkout");
    assert_eq!(answer["text"], "Check out");
    assert_eq!(
        answer["html"],
        format!("{} … 600 more characters", "h".repeat(2000))
    );
    assert_eq!(
        answer["box"],
        json!({ "x": 10.0, "y": 20.0, "width": 120.0, "height": 40.0 })
    );
    assert_eq!(answer["styles"], json!({ "border-radius": "4px" }));
    assert_eq!(
        answer["component"],
        json!({
            "key": key,
            "id": "checkout",
            "path": "kit/button",
            "title": "Button",
            "sourcePath": "src/button.tsx",
            "props": { "label": ["string", "Check out"] },
        })
    );
}

#[tokio::test]
async fn an_element_outside_every_region_has_no_component() {
    let requests = Arc::new(Mutex::new(Vec::new()));
    let tools = tools(serve(true), browser(Some(found(None)), requests));
    let (text, _) = text(
        &tools,
        ToolName::DescribeElement,
        json!({ "element": element() }),
    )
    .await;
    let answer: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(answer["component"], Value::Null);
}

#[tokio::test]
async fn no_match_tells_that_the_page_changed() {
    let requests = Arc::new(Mutex::new(Vec::new()));
    let tools = tools(serve(false), browser(None, requests));
    let (text, error) = text(
        &tools,
        ToolName::DescribeElement,
        json!({ "element": element() }),
    )
    .await;
    assert!(error);
    assert_eq!(
        text,
        "No element of shop/cart matches this description now. The page changed since it was described. Call render_entry."
    );
}

#[tokio::test]
async fn a_use_case_without_the_step_lists_its_steps() {
    let mut element = element();
    element["screenPath"] = json!("flow/buy");
    element["stepIndex"] = json!(9);
    let tools = tools(Unimock::new(index_read(&fixture())), Unimock::new(()));
    let (text, error) = text(
        &tools,
        ToolName::DescribeElement,
        json!({ "element": element }),
    )
    .await;
    assert!(error);
    assert!(
        text.starts_with("flow/buy has no step 9. Its steps by stepIndex from 0: "),
        "{text}"
    );
}

#[tokio::test]
async fn an_unknown_argument_is_refused() {
    let tools = tools(Unimock::new(()), Unimock::new(()));
    let (text, error) = text(
        &tools,
        ToolName::DescribeElement,
        json!({ "element": element(), "extra": 1 }),
    )
    .await;
    assert!(error);
    assert!(
        text.starts_with("The arguments of describe_element are not valid"),
        "{text}"
    );
}
