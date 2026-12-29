//! The limit of 120 seconds covers each retry of `render_entry`: its reads, its
//! wait for a picture slot and its browser. The index read after a picture is
//! outside it.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use serde_json::json;
use tokio::time::{Instant, sleep};
use unimock::{MockFn, Unimock, matching};
use url::Url;

use crate::BoxFuture;
use crate::browser::{BrowserCaptureMock, PictureRequest, PictureSlot};
use crate::serve::{ServeError, ServeOrigin, ServeReader};
use crate::tools::support::{build_reply, origin, tools};
use crate::tools::{McpTools, ToolName, ToolOutput, Tools};

use super::support::{Log, in_turn, live, picture, pictured, pictures, serve};

const RENDER: ToolName = ToolName::RenderEntry;

fn seconds(seconds: u64) -> Duration {
    Duration::from_secs(seconds)
}

fn past_the_limit() -> ToolOutput {
    ToolOutput::error("The browser did not finish the picture in 120 seconds.".into())
}

/// A browser whose loads take each time of `loads` in turn. The log holds each
/// load.
fn timed_browser(loads: Vec<Duration>, log: &Log) -> Unimock {
    let (loads, log) = (Mutex::new(VecDeque::from(loads)), log.clone());
    Unimock::new(
        BrowserCaptureMock::capture
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _: PictureRequest, slot: PictureSlot| {
                log.lock().unwrap().push("picture".into());
                let load = loads.lock().unwrap().pop_front().unwrap();
                Box::pin(async move {
                    let _slot = slot;
                    sleep(load).await;
                    Ok(picture("first"))
                })
            })),
    )
}

/// A serve whose index reads take each time of `reads` in turn, and which has
/// no build state.
struct SlowIndex {
    serve: Unimock,
    reads: Mutex<VecDeque<Duration>>,
}

#[async_trait]
impl ServeReader for SlowIndex {
    async fn index(&self, origin: &ServeOrigin) -> Result<Vec<u8>, ServeError> {
        let read = self.reads.lock().unwrap().pop_front().unwrap();
        sleep(read).await;
        self.serve.index(origin).await
    }

    fn build_state(&self, _: &ServeOrigin) -> BoxFuture<'static, Result<Vec<u8>, ServeError>> {
        build_reply(Err(ServeError::BuildStateStatus { status: 404 }))
    }

    async fn detail(
        &self,
        origin: &ServeOrigin,
        family: &str,
        path: &str,
    ) -> Result<Vec<u8>, ServeError> {
        self.serve.detail(origin, family, path).await
    }

    async fn document(&self, origin: &ServeOrigin, url: &Url) -> Result<u16, ServeError> {
        self.serve.document(origin, url).await
    }
}

#[tokio::test(start_paused = true)]
async fn a_retry_whose_picture_slot_other_calls_hold_ends_at_120_seconds_without_a_browser() {
    for (case, other_starts) in [
        ("a slot that frees at 130 seconds", seconds(10)),
        ("a slot that frees at 120 seconds", seconds(0)),
    ] {
        let log = Log::default();
        let published = Arc::new(Mutex::new(live(1, 3, 1)));
        let tools = {
            let published = published.clone();
            tools(
                serve(move || *published.lock().unwrap(), &log, ()),
                timed_browser(
                    vec![seconds(50), seconds(500), seconds(500), seconds(500)],
                    &log,
                ),
            )
        };
        let render = || tokio::spawn(tools.call(RENDER, json!({"path": "shop/cart"})));
        let start = Instant::now();
        let call = render();
        sleep(other_starts).await;
        // One call holds the second slot until its own limit. The other takes
        // the slot of the first picture at 50 seconds.
        let others = [render(), render()];
        sleep(seconds(20)).await;
        *published.lock().unwrap() = live(1, 4, 2);
        assert_eq!(call.await.unwrap(), past_the_limit(), "{case}");
        assert_eq!(start.elapsed(), seconds(120), "{case}");
        assert_eq!(pictures(&log), 3, "{case}");
        for other in others {
            assert_eq!(other.await.unwrap(), past_the_limit(), "{case}");
        }
    }
}

#[tokio::test(start_paused = true)]
async fn an_index_read_that_ends_after_the_limit_gives_the_finished_picture_but_no_retry() {
    for (case, after, answer) in [
        (
            "the same render inputs",
            live(1, 4, 1),
            pictured("first", 3),
        ),
        ("a rebuild", live(1, 4, 2), past_the_limit()),
    ] {
        let log = Log::default();
        let slow = SlowIndex {
            serve: serve(in_turn(vec![live(1, 3, 1), after]), &log, ()),
            reads: Mutex::new(VecDeque::from([seconds(0), seconds(20)])),
        };
        let tools = McpTools::new(
            Ok(origin()),
            Arc::new(slow),
            Arc::new(timed_browser(vec![seconds(110)], &log)),
        );
        let start = Instant::now();
        let output = tools.call(RENDER, json!({"path": "shop/cart"})).await;
        assert_eq!(output, answer, "{case}");
        assert_eq!(start.elapsed(), seconds(130), "{case}");
        assert_eq!(
            *log.lock().unwrap(),
            ["index 3", "document", "picture", "index 4"],
            "{case}"
        );
    }
}
