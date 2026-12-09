//! The index fixture, the origin, and the doubles that the tool tests share.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::ffi::OsStr;
use std::io;
use std::sync::Arc;

use mokly_model::readers;
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};

use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::{Content, McpTools, ToolName, ToolOutput, Tools};

/// A small index of version 10 that serve can give.
const FIXTURE: &str = include_str!("fixtures/index.json");

/// The index fixture, after the strict index reader of the model accepts it.
/// So each tool test reads an index that serve can give.
pub(crate) fn fixture() -> String {
    if let Err(error) = readers::index(FIXTURE) {
        panic!("serve cannot give the index fixture: {error}");
    }
    FIXTURE.to_owned()
}

/// The origin of the tests.
pub(crate) fn origin() -> ServeOrigin {
    ServeOrigin::from_setting(Some(OsStr::new("http://127.0.0.1:4173"))).unwrap()
}

/// A serve whose index read answers `body`.
pub(crate) fn index(body: &str) -> Unimock {
    Unimock::new(
        ServeReaderMock::index
            .some_call(matching!(_))
            .returns(Ok(body.as_bytes().to_vec())),
    )
}

/// A failed request to serve.
pub(crate) fn refused() -> ServeError {
    ServeError::Unreachable {
        origin: origin(),
        source: Box::new(io::Error::new(io::ErrorKind::ConnectionRefused, "refused")),
    }
}

/// The tools of the origin, with these doubles of serve and of the browser.
pub(crate) fn tools(serve: Unimock, capture: Unimock) -> McpTools {
    McpTools::new(Ok(origin()), Arc::new(serve), Arc::new(capture))
}

/// Run one call, and give its single text and whether it is an error.
pub(crate) async fn text(tools: &McpTools, tool: ToolName, arguments: Value) -> (String, bool) {
    let output: ToolOutput = tools.call(tool, arguments).await;
    match output.content.as_slice() {
        [Content::Text { text }] => (text.clone(), output.is_error),
        content => panic!("expected one text, got {content:?}"),
    }
}
