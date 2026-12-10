//! The JSON and errors that `build_errors` gives the caller.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::serve::{OriginError, ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{refused, state, text, tools};
use crate::tools::{McpTools, ToolName};

fn serving(body: Vec<u8>) -> McpTools {
    let serve = Unimock::new(
        ServeReaderMock::build_state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _: &ServeOrigin| Ok(body.clone()))),
    );
    tools(serve, Unimock::new(()))
}

async fn build_text(tools: &McpTools) -> (String, bool) {
    text(tools, ToolName::BuildErrors, json!({})).await
}

async fn json_text(fields: Value) -> (String, Value) {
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
async fn a_large_answer_keeps_whole_diagnostics_then_failed_and_pending_views() {
    let large = "é".repeat(28_000);
    let diagnostic = |text: &str| json!({"code": "build-invalid", "text": text});
    let failed = |path: &str| json!({"path": path, "colorScheme": "light", "diagnostics": []});
    let pending = |path: &str| json!({"path": path, "colorScheme": "light"});
    let short = "short";
    for (group, diagnostics, failed_views, pending_views, omitted) in [
        (
            "diagnostics",
            vec![diagnostic(&large), diagnostic(&large)],
            vec![failed(short)],
            vec![pending(short)],
            3,
        ),
        (
            "failed views",
            vec![diagnostic(short)],
            vec![failed(&large), failed(&large)],
            vec![pending(short)],
            2,
        ),
        (
            "pending views",
            vec![diagnostic(short)],
            vec![failed(short)],
            vec![pending(&large), pending(&large)],
            1,
        ),
    ] {
        let (text, answer) = json_text(json!({
            "failedRebuild": {"number": 3, "diagnostics": diagnostics},
            "failedViews": failed_views,
            "pendingViews": pending_views
        }))
        .await;
        assert!(
            text.chars().count() <= 50_000,
            "{group}: {} characters",
            text.chars().count()
        );
        assert_eq!(answer["omitted"], omitted, "{group}");
        assert_eq!(
            answer["hint"], "Fix the errors of this answer, then call build_errors again.",
            "{group}"
        );
        assert_eq!(answer["failedRebuild"]["number"], 3, "{group}");
        assert_eq!(
            answer["failedRebuild"]["diagnostics"],
            json!([diagnostics[0]]),
            "{group}"
        );
        let kept_failed = if group == "diagnostics" {
            vec![]
        } else {
            vec![&failed_views[0]]
        };
        let kept_pending = if group == "pending views" {
            vec![&pending_views[0]]
        } else {
            vec![]
        };
        assert_eq!(answer["failedViews"], json!(kept_failed), "{group}");
        assert_eq!(answer["pendingViews"], json!(kept_pending), "{group}");
    }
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
                .returns(Err(failure)),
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
