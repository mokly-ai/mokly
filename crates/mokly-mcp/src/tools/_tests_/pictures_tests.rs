//! The limit of two pictures at a time, and the limit of 120 seconds of one
//! picture.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::pending;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::json;
use tokio::sync::{Notify, mpsc};
use tokio::time::{Instant, advance};
use unimock::{Clause, MockFn, Unimock, matching};
use url::Url;

use crate::browser::{BrowserCaptureMock, CaptureError, Picture, PictureRequest, PictureSlot};
use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{fixture, no_build_state, tools};
use crate::tools::{ToolName, ToolOutput, Tools};

/// A serve that answers each read with the index fixture, and tells
/// `documents` of each document read.
fn serve(documents: mpsc::UnboundedSender<()>, build_state: impl Clause) -> Unimock {
    let body = fixture().into_bytes();
    Unimock::new((
        ServeReaderMock::index
            .each_call(matching!(_))
            .answers_arc(Arc::new(
                move |_, _: &ServeOrigin| -> Result<Vec<u8>, ServeError> { Ok(body.clone()) },
            )),
        ServeReaderMock::document
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(
                move |_, _: &ServeOrigin, _: &Url| -> Result<u16, ServeError> {
                    let _ = documents.send(());
                    Ok(200)
                },
            )),
        build_state,
    ))
}

#[tokio::test]
async fn at_most_two_pictures_run_at_a_time_and_a_later_call_waits() {
    let (documents, mut read) = mpsc::unbounded_channel();
    let (starts, mut started) = mpsc::unbounded_channel();
    let log = Arc::new(Mutex::new(Vec::new()));
    let release = Arc::new(Notify::new());
    let capture = {
        let (log, release) = (log.clone(), release.clone());
        Unimock::new(
            BrowserCaptureMock::capture
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, _: PictureRequest, slot: PictureSlot| {
                    log.lock().unwrap().push("start");
                    let _ = starts.send(());
                    let release = release.clone();
                    Box::pin(async move {
                        let _slot = slot;
                        release.notified().await;
                        Ok(Picture {
                            png: "UE5H".into(),
                            width: 390,
                            height: 844,
                            cut: false,
                            serve_only: false,
                        })
                    })
                })),
        )
    };
    let tools = tools(serve(documents, no_build_state()), capture);
    let render = || tokio::spawn(tools.call(ToolName::RenderEntry, json!({"path": "shop/cart"})));
    let (first, second) = (render(), render());
    for _ in 0..2 {
        started.recv().await.unwrap();
        read.recv().await.unwrap();
    }
    let third = render();
    // The third call has read its document, so it now waits for a picture.
    read.recv().await.unwrap();
    log.lock().unwrap().push("release");
    release.notify_one();
    started.recv().await.unwrap();
    assert_eq!(*log.lock().unwrap(), ["start", "start", "release", "start"]);
    release.notify_one();
    release.notify_one();
    for call in [first, second, third] {
        assert!(!call.await.unwrap().is_error);
    }
}

/// Marks the flag when the future that holds it drops.
struct Dropped(Arc<AtomicBool>);

impl Drop for Dropped {
    fn drop(&mut self) {
        self.0.store(true, Ordering::SeqCst);
    }
}

#[tokio::test(start_paused = true)]
async fn a_picture_that_passes_120_seconds_stops_and_gives_its_tool_error() {
    let (documents, _read) = mpsc::unbounded_channel();
    let stopped = Arc::new(AtomicBool::new(false));
    let capture = {
        let stopped = stopped.clone();
        Unimock::new(
            BrowserCaptureMock::capture
                .some_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, _: PictureRequest, _: PictureSlot| {
                    let dropped = Dropped(stopped.clone());
                    Box::pin(async move {
                        let _dropped = dropped;
                        pending::<Result<Picture, CaptureError>>().await
                    })
                })),
        )
    };
    let tools = tools(serve(documents, ()), capture);
    let start = Instant::now();
    let call = tokio::spawn(tools.call(ToolName::RenderEntry, json!({"path": "shop/cart"})));
    tokio::task::yield_now().await;
    advance(Duration::from_secs(119)).await;
    assert!(!call.is_finished(), "the picture ended before its limit");
    let output = call.await.unwrap();
    assert_eq!(start.elapsed(), Duration::from_secs(120));
    assert_eq!(
        output,
        ToolOutput::error("The browser did not finish the picture in 120 seconds.".into())
    );
    assert!(stopped.load(Ordering::SeqCst), "the picture still runs");
}
