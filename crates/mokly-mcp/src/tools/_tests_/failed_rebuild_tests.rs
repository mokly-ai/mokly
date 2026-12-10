//! The failed rebuild line after a list or picture.

use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::browser::{BrowserCaptureMock, Picture};
use crate::serve::{ServeError, ServeReaderMock};
use crate::tools::support::{fixture, refused, state, tools};
use crate::tools::{Content, ToolName, ToolOutput, Tools};

const LINE: &str = "Serve's newest rebuild 3 failed, so this shows the last good catalogue. Call build_errors for each error.";
const DIAGNOSTIC_LINE: &str = "Serve's newest rebuild 3 failed, so this shows the last good catalogue. Call build_errors for each error. The first error: [mokly/build-invalid] Bad props";

type Example = (Result<Vec<u8>, ServeError>, Option<&'static str>);

fn examples() -> [Example; 5] {
    [
        (
            Ok(state(
                json!({"failedRebuild": {"number": 3, "diagnostics": [
                    {"code": "build-invalid", "text": "[mokly/build-invalid] Bad props\nCheck the view."},
                    {"code": "build-invalid", "text": "[mokly/build-invalid] Bad screen"}
                ]}}),
            )),
            Some(DIAGNOSTIC_LINE),
        ),
        (
            Ok(state(
                json!({"failedRebuild": {"number": 3, "diagnostics": []}}),
            )),
            Some(LINE),
        ),
        (Ok(state(json!({}))), None),
        (Err(ServeError::BuildStateStatus { status: 404 }), None),
        (Err(refused()), None),
    ]
}

fn expected(mut output: ToolOutput, line: Option<&str>) -> ToolOutput {
    output.content.extend(line.map(|line| Content::Text {
        text: line.to_owned(),
    }));
    output
}

#[tokio::test]
async fn list_entries_ends_with_a_line_only_for_a_reported_failed_rebuild() {
    for (build, line) in examples() {
        let serve = Unimock::new((
            ServeReaderMock::index
                .next_call(matching!(_))
                .returns(Ok(fixture().into_bytes())),
            ServeReaderMock::build_state
                .next_call(matching!(_))
                .returns(build),
        ));
        let tools = tools(serve, Unimock::new(()));
        let output = tools
            .call(ToolName::ListEntries, json!({"query": "nothing"}))
            .await;
        assert_eq!(
            output,
            expected(
                ToolOutput::text(r#"{"revision":7,"changesStatus":"ready","entries":[]}"#.into()),
                line
            )
        );
    }
}

#[tokio::test]
async fn render_entry_ends_with_a_line_only_for_a_reported_failed_rebuild() {
    for (build, line) in examples() {
        let serve = Unimock::new((
            ServeReaderMock::index
                .next_call(matching!(_))
                .returns(Ok(fixture().into_bytes())),
            ServeReaderMock::document
                .next_call(matching!(_, _))
                .returns(Ok(200)),
            ServeReaderMock::build_state
                .next_call(matching!(_))
                .returns(build),
        ));
        let browser = Unimock::new(BrowserCaptureMock::capture.some_call(matching!(_)).answers(
            &|_, _| {
                Box::pin(async {
                    Ok(Picture {
                        png: "UE5H".into(),
                        width: 390,
                        height: 844,
                        cut: false,
                        serve_only: false,
                    })
                })
            },
        ));
        let tools = tools(serve, browser);
        let output = tools
            .call(ToolName::RenderEntry, json!({"path": "shop/cart"}))
            .await;
        assert_eq!(
            output,
            expected(
                ToolOutput::picture(
                    "UE5H".into(),
                    "shop/cart · Mobile · Light · 390 × 844 · revision 7".into()
                ),
                line
            )
        );
    }
}
