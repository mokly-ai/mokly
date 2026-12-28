//! `list_entries` over the index fixture, its query, and each failure of the
//! index read.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::ffi::OsStr;
use std::sync::Arc;

use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{fixture, index, index_read, origin, refused, text, tools};
use crate::tools::{McpTools, ToolName};

#[tokio::test]
async fn lists_each_current_entry_by_path_with_its_views_and_its_change() {
    let tools = tools(index(&fixture()), Unimock::new(()));
    let (listed, error) = text(&tools, ToolName::ListEntries, json!({})).await;
    assert!(!error, "{listed}");
    assert_eq!(
        serde_json::from_str::<Value>(&listed).unwrap(),
        json!({"revision": 7, "changesStatus": "ready", "entries": [
            {"path": "flow/buy", "kind": "use-case", "title": "Buy", "sourcePath": "specs/buy.use-case.yaml",
             "change": "unmodified", "steps": ["shop/cart", "shop/cart/empty"]},
            {"path": "guide/notes", "kind": "document", "title": "Notes", "sourcePath": "specs/notes.md",
             "change": "changed", "colorSchemes": ["light", "dark"]},
            {"path": "guide/plain", "kind": "document", "title": "Plain", "sourcePath": "specs/plain.md",
             "colorSchemes": ["light"]},
            {"path": "guide/start", "kind": "page", "title": "Start here", "sourcePath": "specs/start.page.html",
             "change": "unmodified"},
            {"path": "kit/button", "kind": "component", "title": "Button", "sourcePath": "src/button.tsx",
             "colorSchemes": ["light", "dark"]},
            {"path": "kit/button/primary", "kind": "component", "title": "Primary", "sourcePath": "src/button.tsx",
             "variantOf": "kit/button", "change": "added", "colorSchemes": ["light"]},
            {"path": "shop/cart", "kind": "screen", "title": "Cart", "sourcePath": "specs/cart.tsx",
             "change": "changed", "viewports": ["mobile", "desktop"], "colorSchemes": ["light", "dark"]},
            {"path": "shop/cart/empty", "kind": "screen", "title": "Empty cart", "sourcePath": "specs/cart.tsx",
             "variantOf": "shop/cart", "change": "added", "viewports": ["mobile", "desktop"], "colorSchemes": ["light"]}
        ]})
    );
}

#[tokio::test]
async fn a_query_keeps_the_entries_whose_path_or_title_holds_it_in_any_letter_case() {
    for (query, paths) in [
        ("CART", vec!["shop/cart", "shop/cart/empty"]),
        ("here", vec!["guide/start"]),
        ("button/", vec!["kit/button/primary"]),
        ("nothing", vec![]),
    ] {
        let tools = tools(index(&fixture()), Unimock::new(()));
        let (listed, _) = text(&tools, ToolName::ListEntries, json!({"query": query})).await;
        let listed: Value = serde_json::from_str(&listed).unwrap();
        let found: Vec<_> = listed["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|entry| entry["path"].as_str().unwrap().to_owned())
            .collect();
        assert_eq!(found, paths, "{query}");
    }
    let tools = tools(index(&fixture()), Unimock::new(()));
    let (listed, _) = text(&tools, ToolName::ListEntries, json!({"query": "PLAIN"})).await;
    assert_eq!(
        listed,
        r#"{"revision":7,"changesStatus":"ready","entries":[{"path":"guide/plain","kind":"document","title":"Plain","sourcePath":"specs/plain.md","colorSchemes":["light"]}]}"#
    );
}

#[tokio::test]
async fn an_index_with_fields_that_this_mokly_does_not_know_still_lists_its_entries() {
    let mut body: Value = serde_json::from_str(&fixture()).unwrap();
    body["futureField"] = json!({"added": "by a later Mokly"});
    body["live"] = Value::Null;
    body["screens"][1]["futureField"] = json!(true);
    body["screens"][1]["views"][0]["futureField"] = json!(1);
    let tools = tools(index(&body.to_string()), Unimock::new(()));
    assert_eq!(
        text(&tools, ToolName::ListEntries, json!({"query": "empty"})).await,
        (
            r#"{"revision":7,"changesStatus":"ready","entries":[{"path":"shop/cart/empty","kind":"screen","title":"Empty cart","sourcePath":"specs/cart.tsx","variantOf":"shop/cart","change":"added","viewports":["mobile","desktop"],"colorSchemes":["light"]}]}"#.to_owned(),
            false
        )
    );
}

#[tokio::test]
async fn a_current_entry_with_a_removed_change_is_listed_without_a_change() {
    // Serve never gives a current entry the change `removed`, and the strict
    // reader refuses one. So the test changes the fixture after that check.
    let mut body: Value = serde_json::from_str(&fixture()).unwrap();
    body["screens"][1]["changes"] = json!({"status": "ready", "kind": "removed", "included": true});
    let tools = tools(index(&body.to_string()), Unimock::new(()));
    assert_eq!(
        text(&tools, ToolName::ListEntries, json!({"query": "empty"})).await,
        (
            r#"{"revision":7,"changesStatus":"ready","entries":[{"path":"shop/cart/empty","kind":"screen","title":"Empty cart","sourcePath":"specs/cart.tsx","variantOf":"shop/cart","viewports":["mobile","desktop"],"colorSchemes":["light"]}]}"#.to_owned(),
            false
        )
    );
}

#[tokio::test]
async fn each_failed_index_read_gives_its_tool_error() {
    for (body, message) in [
        (
            r#"{"schemaVersion":10}"#,
            "Serve gives catalogue index version 10; this Mokly reads version 11.",
        ),
        (
            r#"{"schemaVersion":"11"}"#,
            "Serve gives catalogue index version none; this Mokly reads version 11.",
        ),
        (
            "not json",
            "Serve gave an index that this Mokly cannot read: expected ident at line 1 column 2.",
        ),
        (
            r#"{"schemaVersion":11}"#,
            "Serve gave an index that this Mokly cannot read: missing field `identity`.",
        ),
    ] {
        let tools = tools(Unimock::new(index_read(body)), Unimock::new(()));
        assert_eq!(
            text(&tools, ToolName::ListEntries, json!({})).await,
            (message.to_owned(), true),
            "{body}"
        );
    }
    for (error, message) in [
        (
            refused(),
            "Serve did not answer at http://127.0.0.1:4173: refused.",
        ),
        (
            ServeError::IndexStatus { status: 503 },
            "Serve answered 503 for its catalogue index.",
        ),
    ] {
        let serve = Unimock::new(
            ServeReaderMock::index
                .some_call(matching!(_))
                .returns(Err(error)),
        );
        let tools = tools(serve, Unimock::new(()));
        assert_eq!(
            text(&tools, ToolName::ListEntries, json!({})).await,
            (message.to_owned(), true)
        );
    }
}

#[tokio::test]
async fn a_call_without_an_origin_or_with_an_unknown_argument_reads_no_index() {
    for (setting, arguments, message) in [
        (
            ServeOrigin::from_setting(None),
            json!({}),
            "MOKLY_SERVE_ORIGIN is not set, so the server cannot reach serve. mokly connect sets it. Or set it to the address of a running mokly serve, such as http://127.0.0.1:4173.",
        ),
        (
            ServeOrigin::from_setting(Some(OsStr::new("https://127.0.0.1:4173"))),
            json!({"query": "cart"}),
            "MOKLY_SERVE_ORIGIN must be an http: origin, such as http://127.0.0.1:4173.",
        ),
        (
            Ok(origin()),
            json!({"limit": 3}),
            "The arguments of list_entries are not valid: unknown field `limit`, expected `query`.",
        ),
    ] {
        let tools = McpTools::new(
            setting,
            Arc::new(Unimock::new(())),
            Arc::new(Unimock::new(())),
        );
        assert_eq!(
            text(&tools, ToolName::ListEntries, arguments).await,
            (message.to_owned(), true)
        );
    }
}
