//! The bound of 50,000 characters on the answer of `list_entries`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use mokly_model::readers;
use serde_json::{Value, json};
use unimock::Unimock;

use crate::tools::ToolName;
use crate::tools::support::{index, text, tools};

/// A content ID of 64 hexadecimal digits.
fn hash(number: usize) -> String {
    format!("{number:064x}")
}

/// An index of `count` pages, `a/00000` and on, while Changes is pending.
/// Each page gives an entry line of 86 characters.
fn pages(count: usize) -> String {
    let path = |number: usize| format!("a/{number:05}");
    let pages: Vec<Value> = (0..count)
        .map(|number| {
            json!({
                "kind": "page",
                "path": path(number),
                "detailId": hash(1_000_000 + number),
                "title": format!("Page {number:05}"),
                "tags": [],
                "details": {"description": "", "relatedDocs": [], "sourcePath": format!("{}.page.html", path(number))},
                "changes": {"status": "pending"},
                "documentKey": hash(2_000_000 + number),
            })
        })
        .collect();
    let children: Vec<Value> = (0..count)
        .map(|number| json!({"kind": "entry", "path": path(number)}))
        .collect();
    let body = json!({
        "schemaVersion": 10,
        "identity": {"id": hash(1), "title": "Mokly"},
        "deploymentId": hash(2),
        "revision": 1,
        "changesStatus": "pending",
        "comparisonUrl": null,
        "tree": [{"kind": "folder", "path": "a", "title": "A", "children": children}],
        "screens": [],
        "pages": pages,
        "documents": [],
        "useCases": [],
        "components": [],
        "removedEntries": [],
    })
    .to_string();
    if let Err(error) = readers::index(&body) {
        panic!("serve cannot give the index of {count} pages: {error}");
    }
    body
}

/// The paths of the entries of a list.
fn paths(listed: &Value) -> Vec<&str> {
    listed["entries"]
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| entry["path"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn a_list_past_50000_characters_keeps_its_first_entries_and_counts_the_others() {
    let tools = tools(index(&pages(1000)), Unimock::new(()));
    let (answer, error) = text(&tools, ToolName::ListEntries, json!({})).await;
    assert!(!error, "{answer}");
    assert!(
        answer.chars().count() <= 50_000,
        "{}",
        answer.chars().count()
    );
    let listed: Value = serde_json::from_str(&answer).unwrap();
    let first: Vec<_> = (0..573).map(|number| format!("a/{number:05}")).collect();
    assert_eq!(paths(&listed), first);
    assert_eq!(listed["omitted"], 427);
    assert_eq!(
        listed["hint"],
        "Give query to narrow the list, such as a folder of the paths."
    );
}

#[tokio::test]
async fn a_query_that_narrows_the_list_below_the_bound_gives_each_entry() {
    let tools = tools(index(&pages(1000)), Unimock::new(()));
    let (answer, error) = text(&tools, ToolName::ListEntries, json!({"query": "a/0099"})).await;
    assert!(!error, "{answer}");
    let listed: Value = serde_json::from_str(&answer).unwrap();
    let last: Vec<_> = (990..1000).map(|number| format!("a/{number:05}")).collect();
    assert_eq!(paths(&listed), last);
    assert_eq!(listed.get("omitted"), None);
    assert_eq!(listed.get("hint"), None);
}
