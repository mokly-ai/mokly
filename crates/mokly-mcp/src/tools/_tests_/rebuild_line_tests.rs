//! The newest rebuild line after a list or picture.

use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::browser::{BrowserCaptureMock, Picture};
use crate::serve::{ServeError, ServeReaderMock};
use crate::tools::support::{build_once, fixture, refused, state, tools};
use crate::tools::{Content, ToolName, ToolOutput, Tools};

const LINE: &str = "Serve's newest rebuild 3 failed, so this shows the last good catalogue. Call build_errors for each error.";
const DIAGNOSTIC_LINE: &str = "Serve's newest rebuild 3 failed, so this shows the last good catalogue. Call build_errors for each error. The first error: [mokly/build-invalid] Bad props";
const PENDING: &str = "Serve's rebuild 4 has not finished, so this can show the catalogue before the newest edit. Call build_errors to wait for it.";

type Example = (
    &'static str,
    Result<Vec<u8>, ServeError>,
    Option<&'static str>,
);

fn examples() -> [Example; 9] {
    let earlier =
        json!({"number": 3, "diagnostics": [{"code": "build-invalid", "text": "Bad props"}]});
    [
        (
            "waiting",
            Ok(state(
                json!({"rebuild": {"number": 4, "state": "waiting"}, "failedRebuild": earlier}),
            )),
            Some(PENDING),
        ),
        (
            "running",
            Ok(state(json!({"rebuild": {"number": 4, "state": "running"}}))),
            Some(PENDING),
        ),
        (
            "failed with diagnostics",
            Ok(state(
                json!({"rebuild": {"number": 3, "state": "failed"}, "failedRebuild": {"number": 3, "diagnostics": [
                    {"code": "build-invalid", "text": "[mokly/build-invalid] Bad props\nCheck the view."},
                    {"code": "build-invalid", "text": "[mokly/build-invalid] Bad screen"}
                ]}}),
            )),
            Some(DIAGNOSTIC_LINE),
        ),
        (
            "failed without diagnostics",
            Ok(state(
                json!({"rebuild": {"number": 3, "state": "failed"}, "failedRebuild": {"number": 3, "diagnostics": []}}),
            )),
            Some(LINE),
        ),
        (
            "succeeded with an earlier failure",
            Ok(state(
                json!({"rebuild": {"number": 4, "state": "succeeded"}, "failedRebuild": earlier}),
            )),
            None,
        ),
        (
            "absent with an earlier failure",
            Ok(state(json!({"failedRebuild": earlier}))),
            None,
        ),
        ("absent", Ok(state(json!({}))), None),
        (
            "404",
            Err(ServeError::BuildStateStatus { status: 404 }),
            None,
        ),
        ("failed read", Err(refused()), None),
    ]
}

fn expected(mut output: ToolOutput, line: Option<&str>) -> ToolOutput {
    output.content.extend(line.map(|line| Content::Text {
        text: line.to_owned(),
    }));
    output
}

async fn list(build: Result<Vec<u8>, ServeError>) -> ToolOutput {
    let serve = Unimock::new((
        ServeReaderMock::index
            .next_call(matching!(_))
            .returns(Ok(fixture().into_bytes())),
        ServeReaderMock::build_state
            .next_call(matching!(_))
            .answers_arc(build_once(build)),
    ));
    tools(serve, Unimock::new(()))
        .call(ToolName::ListEntries, json!({"query": "nothing"}))
        .await
}

#[tokio::test]
async fn list_entries_ends_with_a_line_for_the_newest_rebuild_state() {
    for (case, build, line) in examples() {
        assert_eq!(
            list(build).await,
            expected(
                ToolOutput::text(r#"{"revision":7,"changesStatus":"ready","entries":[]}"#.into()),
                line
            ),
            "{case}"
        );
    }
}

#[tokio::test]
async fn render_entry_ends_with_a_line_for_the_newest_rebuild_state() {
    for (case, build, line) in examples() {
        // The tool reads the index again after the picture, and then the
        // build state.
        let serve = Unimock::new((
            ServeReaderMock::index
                .next_call(matching!(_))
                .returns(Ok(fixture().into_bytes())),
            ServeReaderMock::document
                .next_call(matching!(_, _))
                .returns(Ok(200)),
            ServeReaderMock::index
                .next_call(matching!(_))
                .returns(Ok(fixture().into_bytes())),
            ServeReaderMock::build_state
                .next_call(matching!(_))
                .answers_arc(build_once(build)),
        ));
        let browser = Unimock::new(
            BrowserCaptureMock::capture
                .some_call(matching!(_, _))
                .answers(&|_, _, _| {
                    Box::pin(async {
                        Ok(Picture {
                            png: "UE5H".into(),
                            width: 390,
                            height: 844,
                            cut: false,
                            serve_only: false,
                        })
                    })
                }),
        );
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
            ),
            "{case}"
        );
    }
}

#[tokio::test]
async fn a_long_first_line_of_a_failed_rebuild_is_cut() {
    let diagnostic = format!("{}\nDo not include the next line", "é".repeat(8_003));
    let output = list(Ok(state(json!({
        "rebuild": {"number": 3, "state": "failed"},
        "failedRebuild": {"number": 3, "diagnostics": [{"code": "build-invalid", "text": diagnostic}]}
    })))).await;
    assert!(!output.is_error);
    let line = match output.content.as_slice() {
        [_, Content::Text { text }] => Some(text.as_str()),
        _ => None,
    };
    let shown = line.and_then(|text| text.strip_prefix(concat!("Serve's newest rebuild 3 failed, so this shows the last good catalogue. Call build_errors for each error.", " The first error: ")));
    assert_eq!(shown.map(|error| error.chars().count()), Some(8_000));
    let kept = shown.and_then(|error| error.strip_suffix(" … 24 more characters"));
    assert_eq!(kept.map(|line| line.chars().count()), Some(7_979));
    assert!(kept.is_some_and(|line| line.chars().all(|character| character == 'é')));
}
