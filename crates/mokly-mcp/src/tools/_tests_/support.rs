//! The index fixture, the origin, and the doubles that the tool tests share.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::ffi::OsStr;
use std::future::{poll_fn, ready};
use std::io;
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use mokly_model::readers;
use serde_json::{Value, json};
use tokio::time::{Instant, advance};
use unimock::{Clause, MockFn, Unimock, matching};

use crate::BoxFuture;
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

/// Give `body` to one index read.
pub(crate) fn index_read(body: &str) -> impl Clause {
    ServeReaderMock::index
        .some_call(matching!(_))
        .returns(Ok(body.as_bytes().to_vec()))
}

/// A serve whose index read succeeds and whose build state route is absent.
pub(crate) fn index(body: &str) -> Unimock {
    Unimock::new((index_read(body), no_build_state()))
}

/// A serve without the build state route, when the call needs to read it.
pub(crate) fn no_build_state() -> impl Clause {
    ServeReaderMock::build_state
        .each_call(matching!(_))
        .answers(&|_, _| build_reply(Err(ServeError::BuildStateStatus { status: 404 })))
}

/// A reply of the mock build state reader, which can stay pending.
pub(crate) type BuildReply = BoxFuture<'static, Result<Vec<u8>, ServeError>>;

/// Give a build state reply on its first poll.
pub(crate) fn build_reply(result: Result<Vec<u8>, ServeError>) -> BuildReply {
    Box::pin(ready(result))
}

type BuildAnswer = dyn Fn(&Unimock, &ServeOrigin) -> BuildReply + Send + Sync;

/// Create the future inside the mock when it gives its one reply.
pub(crate) fn build_once(result: Result<Vec<u8>, ServeError>) -> Arc<BuildAnswer> {
    let result = Mutex::new(Some(result));
    Arc::new(move |_, _| build_reply(result.lock().unwrap().take().unwrap()))
}

/// Call `build_errors` with a reader that can use the time of each request.
pub(crate) fn build_call(
    read: impl Fn(u128) -> BuildReply + Send + Sync + 'static,
) -> BoxFuture<'static, ToolOutput> {
    let start = Instant::now();
    let serve = Unimock::new(
        ServeReaderMock::build_state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _: &ServeOrigin| {
                read(start.elapsed().as_millis())
            })),
    );
    tools(serve, Unimock::new(())).call(ToolName::BuildErrors, json!({}))
}

/// Poll a call once without waiting for its result.
pub(crate) async fn poll_call(call: &mut BoxFuture<'static, ToolOutput>) -> Poll<ToolOutput> {
    poll_fn(|cx| Poll::Ready(call.as_mut().poll(cx))).await
}

/// Check that the call is pending before each advance of the fake clock.
pub(crate) async fn waiting(call: &mut BoxFuture<'static, ToolOutput>, reads: usize) {
    for _ in 0..reads {
        let polled = poll_call(call).await;
        assert!(polled.is_pending(), "the call answered early: {polled:?}");
        advance(Duration::from_millis(250)).await;
    }
}

/// Read the single JSON text from a successful build state call.
pub(crate) fn answer(output: ToolOutput) -> Value {
    assert!(!output.is_error, "{output:?}");
    let [Content::Text { text }] = output.content.as_slice() else {
        panic!("expected one text: {output:?}");
    };
    serde_json::from_str(text).unwrap()
}

/// Build state version 1 for a test, with the given fields over the defaults.
pub(crate) fn state(fields: Value) -> Vec<u8> {
    let mut body =
        json!({"schemaVersion": 1, "revision": 7, "failedViews": [], "pendingViews": []});
    let body = body.as_object_mut().unwrap();
    body.extend(fields.as_object().unwrap().clone());
    serde_json::to_vec(body).unwrap()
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
