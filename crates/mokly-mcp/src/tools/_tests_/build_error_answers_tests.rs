//! The JSON and errors that `build_errors` gives the caller.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::serve::{OriginError, ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{build_once, build_reply, refused, state, text, tools};
use crate::tools::{McpTools, ToolName};

fn serving(body: Vec<u8>) -> McpTools {
    let serve = Unimock::new(
        ServeReaderMock::build_state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _: &ServeOrigin| {
                build_reply(Ok(body.clone()))
            })),
    );
    tools(serve, Unimock::new(()))
}

async fn build_text(tools: &McpTools) -> (String, bool) {
    text(tools, ToolName::BuildErrors, json!({})).await
}

/// Read the build errors tool's JSON text and its parsed fields.
pub(super) async fn json_text(fields: Value) -> (String, Value) {
    let (text, error) = build_text(&serving(state(fields))).await;
    assert!(!error, "{text}");
    let json = serde_json::from_str(&text).unwrap();
    (text, json)
}

#[tokio::test(start_paused = true)]
async fn a_failed_rebuild_settles_with_its_diagnostics() {
    let (_, answer) = json_text(json!({
        "rebuild": {"number": 3,"state": "failed"},
        "failedRebuild": {"number": 3,"diagnostics": [
            {"code": "build-invalid", "text": "[mokly/build-invalid] Bad screen\nCheck its props."}
        ]}
    }))
    .await;
    assert_eq!(
        answer,
        json!({
            "settled": true, "revision": 7,
            "rebuild": {"number": 3,"state": "failed"},
            "failedRebuild": {"number": 3,"diagnostics": [
                {"code": "build-invalid", "text": "[mokly/build-invalid] Bad screen\nCheck its props."}
            ]},
            "failedViews": [], "pendingViews": []
        })
    );
}

#[tokio::test(start_paused = true)]
async fn failed_views_settle_with_their_diagnostics() {
    let (_, answer) = json_text(json!({"failedViews": [
        {"path": "home", "viewport": "desktop", "colorScheme": "dark", "diagnostics": [
            {"code": "build-invalid", "text": "[mokly/build-invalid] Bad render"}
        ]},
        {"path": "guide", "colorScheme": "light", "diagnostics": []}
    ]}))
    .await;
    assert_eq!(
        answer,
        json!({
            "settled": true, "revision": 7, "pendingViews": [], "failedViews": [
                {"path": "home", "viewport": "desktop", "colorScheme": "dark", "diagnostics": [
                    {"code": "build-invalid", "text": "[mokly/build-invalid] Bad render"}
                ]},
                {"path": "guide", "colorScheme": "light", "diagnostics": []}
            ]
        })
    );
}

#[tokio::test(start_paused = true)]
async fn each_failed_build_state_request_gives_its_tool_error() {
    for (failure, message) in [
        (
            ServeError::BuildStateStatus { status: 404 },
            "This serve cannot report build errors, because it has no build state. To check the catalogue, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores.",
        ),
        (
            ServeError::BuildStateStatus { status: 500 },
            "Serve answered 500 for its build state.",
        ),
        (
            refused(),
            "Serve did not answer at http://127.0.0.1:4173: refused.",
        ),
    ] {
        let serve = Unimock::new(
            ServeReaderMock::build_state
                .some_call(matching!(_))
                .answers_arc(build_once(Err(failure))),
        );
        assert_eq!(
            build_text(&tools(serve, Unimock::new(()))).await,
            (message.to_owned(), true)
        );
    }
}

#[tokio::test(start_paused = true)]
async fn a_bad_build_state_body_gives_the_version_error_before_the_shape_error() {
    for (body, message) in [
        (
            r#"{"schemaVersion":2}"#,
            "Serve gives build state version 2; this Mokly reads version 1.",
        ),
        (
            "{}",
            "Serve gives build state version none; this Mokly reads version 1.",
        ),
        (
            r#"{"schemaVersion":1}"#,
            "Serve gave a build state that this Mokly cannot read: missing field `revision`.",
        ),
        (
            "not json",
            "Serve gave a build state that this Mokly cannot read: expected ident at line 1 column 2.",
        ),
    ] {
        assert_eq!(
            build_text(&serving(body.as_bytes().to_vec())).await,
            (message.to_owned(), true),
            "{body}"
        );
    }
}

#[tokio::test]
async fn build_errors_refuses_an_unknown_argument_before_reading_serve() {
    let tools = McpTools::new(
        Err(OriginError::Missing),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
    );
    assert_eq!(text(&tools, ToolName::BuildErrors, json!({"query": "home"})).await, (
        "The arguments of build_errors are not valid: unknown field `query`, there are no fields.".to_owned(), true
    ));
}
