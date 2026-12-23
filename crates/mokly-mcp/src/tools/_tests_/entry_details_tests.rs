//! `entry_details`: the details of an entry from the index and its family's
//! detail file, and each refusal.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::ToolName;
use crate::tools::support::{fixture, index_read, no_build_state, text, tools};

/// The detail file of the `shop/cart` family: one Button in each view.
const CART: &str = include_str!("fixtures/cart-detail.json");

/// A serve whose index is the fixture, and whose detail read records the
/// family that it reads and gives `body`.
/// A call that answers also reads the build state, which this serve lacks.
fn serve(
    body: Result<Vec<u8>, ServeError>,
    families: Arc<Mutex<Vec<String>>>,
    answers: bool,
) -> Unimock {
    let body = Mutex::new(Some(body));
    let detail = ServeReaderMock::detail
        .some_call(matching!(_, _, _))
        .answers_arc(Arc::new(
            move |_, _: &ServeOrigin, family: &str, _: &str| {
                families.lock().unwrap().push(family.to_owned());
                body.lock().unwrap().take().unwrap()
            },
        ));
    if answers {
        Unimock::new((index_read(&fixture()), detail, no_build_state()))
    } else {
        Unimock::new((index_read(&fixture()), detail))
    }
}

async fn call(body: Result<Vec<u8>, ServeError>, path: &str) -> (String, bool, Vec<String>) {
    let answers = body
        .as_ref()
        .is_ok_and(|body| body.as_slice() == CART.as_bytes());
    let families = Arc::new(Mutex::new(Vec::new()));
    let tools = tools(serve(body, families.clone(), answers), Unimock::new(()));
    let (text, error) = text(&tools, ToolName::EntryDetails, json!({ "path": path })).await;
    let families = families.lock().unwrap().clone();
    (text, error, families)
}

#[tokio::test]
async fn a_screen_gives_its_fields_components_and_the_instances_of_each_view() {
    let (text, error, families) = call(Ok(CART.as_bytes().to_vec()), "shop/cart").await;
    assert!(!error, "{text}");
    assert_eq!(families, ["shop/cart"]);
    let answer: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(answer["revision"], 7);
    assert_eq!(answer["path"], "shop/cart");
    assert_eq!(answer["kind"], "screen");
    assert_eq!(answer["sourcePath"], "specs/cart.tsx");
    assert_eq!(answer["description"], "The cart with two items.");
    assert_eq!(answer["props"], json!({}));
    assert_eq!(
        answer["components"],
        json!([{ "path": "kit/button", "title": "Button", "sourcePath": "src/button.tsx" }])
    );
    let views = answer["views"].as_array().unwrap();
    assert_eq!(views.len(), 4);
    assert_eq!(views[0]["viewport"], "mobile");
    assert_eq!(views[0]["colorScheme"], "light");
    let instance = &views[0]["instances"][0];
    assert_eq!(instance["id"], "checkout");
    assert_eq!(instance["component"], "kit/button");
    assert_eq!(instance["owner"], Value::Null);
    assert_eq!(
        instance["props"],
        json!({ "label": ["string", "Check out"] })
    );
    assert_eq!(instance["key"].as_str().unwrap().len(), 64);
    assert!(answer.get("omitted").is_none());
}

#[tokio::test]
async fn a_variant_reads_the_file_of_its_parent_and_gives_no_empty_description() {
    let (text, error, families) = call(Ok(CART.as_bytes().to_vec()), "shop/cart/empty").await;
    assert!(!error, "{text}");
    assert_eq!(families, ["shop/cart"]);
    let answer: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(answer["variantOf"], "shop/cart");
    assert!(answer.get("description").is_none());
}

#[tokio::test]
async fn an_unknown_path_names_list_entries() {
    let tools = tools(Unimock::new(index_read(&fixture())), Unimock::new(()));
    let (text, error) = text(&tools, ToolName::EntryDetails, json!({ "path": "absent" })).await;
    assert!(error);
    assert_eq!(
        text,
        "The catalogue has no current entry at absent. Call list_entries for the paths."
    );
}

#[tokio::test]
async fn each_failed_read_of_the_file_gives_its_text() {
    let status = |status| {
        Err(ServeError::DetailStatus {
            path: "shop/cart".into(),
            status,
        })
    };
    let (text, error, _) = call(status(404), "shop/cart").await;
    assert!(error);
    assert_eq!(
        text,
        "Serve has no details for shop/cart now. The catalogue changed. Try again."
    );
    let (text, _, _) = call(status(500), "shop/cart").await;
    assert_eq!(text, "Serve answered 500 for the details of shop/cart.");
    let older = CART.replacen("\"schemaVersion\": 6", "\"schemaVersion\": 5", 1);
    let (text, _, _) = call(Ok(older.into_bytes()), "shop/cart").await;
    assert_eq!(
        text,
        "Serve gives entry detail version 5; this Mokly reads version 6."
    );
    let (text, _, _) = call(Ok(b"{}".to_vec()), "shop/cart").await;
    assert!(
        text.starts_with("Serve gives entry detail version none"),
        "{text}"
    );
    let (text, _, _) = call(Ok(b"{\"schemaVersion\": 6}".to_vec()), "shop/cart").await;
    assert!(
        text.starts_with("Serve gave details of shop/cart that this Mokly cannot read: "),
        "{text}"
    );
}

#[tokio::test]
async fn a_long_answer_keeps_the_instances_that_fit_and_counts_the_others() {
    let mut file: Value = serde_json::from_str(CART).unwrap();
    let label = "x".repeat(200);
    let count = 600;
    file["records"]["instances"] = (0..count)
        .map(|index| {
            json!({
                "id": format!("button-{index}"),
                "componentId": "kit/button",
                "owner": { "kind": "entry" },
                "props": { "label": ["string", label] },
            })
        })
        .collect();
    for entry in file["entries"].as_array_mut().unwrap() {
        for view in entry["views"].as_array_mut().unwrap() {
            view["usage"]["instances"] = (0..count).collect();
        }
    }
    let body = serde_json::to_vec(&file).unwrap();
    let families = Arc::new(Mutex::new(Vec::new()));
    let tools = tools(serve(Ok(body), families, true), Unimock::new(()));
    let (text, error) = text(
        &tools,
        ToolName::EntryDetails,
        json!({ "path": "shop/cart" }),
    )
    .await;
    assert!(!error, "{text}");
    assert!(text.chars().count() <= 50_000);
    let answer: Value = serde_json::from_str(&text).unwrap();
    let views = answer["views"].as_array().unwrap();
    assert_eq!(views.len(), 4);
    let kept: usize = views
        .iter()
        .map(|view| view["instances"].as_array().unwrap().len())
        .sum();
    assert!(kept > 0 && kept < 4 * count);
    assert_eq!(answer["omitted"], 4 * count - kept);
    assert_eq!(
        answer["hint"],
        "Call describe_element for one element, or render_entry for one view."
    );
    assert_eq!(views[3]["instances"], json!([]));
}
