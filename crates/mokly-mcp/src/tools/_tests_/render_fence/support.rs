//! The doubles of the fence tests: a serve whose index changes between reads,
//! and a browser that gives pictures in turn.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

use mokly_model::readers;
use serde_json::{Value, json};
use tokio::sync::{Notify, mpsc};
use unimock::{Clause, MockFn, Unimock, matching};
use url::Url;

use crate::browser::{BrowserCaptureMock, CaptureError, Picture, PictureRequest, PictureSlot};
use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{fixture, refused};
use crate::tools::{Content, ToolOutput};

/// The reads and the loads of one call, in order.
pub(super) type Log = Arc<Mutex<Vec<String>>>;

/// One index read of serve.
#[derive(Clone, Copy)]
pub(super) enum Read {
    /// The index of the serve run `run` at `revision`, with the render
    /// generation `generation` when it has one.
    Index {
        run: u8,
        revision: u64,
        generation: Option<u8>,
    },
    /// Serve does not answer.
    Refused,
}

/// The index of the serve run `run` at `revision`, with a render generation.
pub(super) fn live(run: u8, revision: u64, generation: u8) -> Read {
    Read::Index {
        run,
        revision,
        generation: Some(generation),
    }
}

/// The index fixture of the serve run `run` at `revision`, with the render
/// generation `generation` when it has one. The strict index reader of the
/// model must accept it, so that serve can give it.
fn body(run: u8, revision: u64, generation: Option<u8>) -> Vec<u8> {
    let hash = |value: u8| format!("{value:064x}");
    let mut index: Value = serde_json::from_str(&fixture()).unwrap();
    index["deploymentId"] = json!(hash(run));
    index["revision"] = json!(revision);
    if let Some(generation) = generation {
        index["live"] = json!({ "generation": hash(generation) });
    }
    let body = index.to_string();
    if let Err(error) = readers::index(&body) {
        panic!("serve cannot give the index: {error}");
    }
    body.into_bytes()
}

/// The reads `reads` in turn, and then the last one again.
pub(super) fn in_turn(reads: Vec<Read>) -> impl Fn() -> Read + Send + Sync + 'static {
    let reads = Mutex::new(VecDeque::from(reads));
    move || {
        let mut reads = reads.lock().unwrap();
        if reads.len() > 1 {
            reads.pop_front().unwrap()
        } else {
            reads[0]
        }
    }
}

/// A serve whose index read gives what `next` gives at that moment, and whose
/// document read answers 200. The log holds each read.
pub(super) fn serve(
    next: impl Fn() -> Read + Send + Sync + 'static,
    log: &Log,
    build_state: impl Clause,
) -> Unimock {
    let (indexes, documents) = (log.clone(), log.clone());
    Unimock::new((
        ServeReaderMock::index
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _: &ServeOrigin| match next() {
                Read::Index {
                    run,
                    revision,
                    generation,
                } => {
                    indexes.lock().unwrap().push(format!("index {revision}"));
                    Ok(body(run, revision, generation))
                }
                Read::Refused => {
                    indexes.lock().unwrap().push("index refused".into());
                    Err(refused())
                }
            })),
        ServeReaderMock::document
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(
                move |_, _: &ServeOrigin, _: &Url| -> Result<u16, ServeError> {
                    documents.lock().unwrap().push("document".into());
                    Ok(200)
                },
            )),
        build_state,
    ))
}

/// What the first load waits for, and where it tells that it started.
pub(super) type Release = (Arc<Notify>, mpsc::UnboundedSender<()>);

/// A browser that gives the picture of each PNG of `pngs` in turn, or, for
/// `None`, the status 404 of serve. With `release`, the first load tells that
/// it started and then waits for the release. The log holds each load.
pub(super) fn browser(
    pngs: Vec<Option<&'static str>>,
    log: &Log,
    release: Option<Release>,
) -> Unimock {
    let pngs = Mutex::new(VecDeque::from(pngs));
    let (log, release) = (log.clone(), Mutex::new(release));
    Unimock::new(
        BrowserCaptureMock::capture
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(
                move |_, request: PictureRequest, _: PictureSlot| {
                    log.lock().unwrap().push("picture".into());
                    let png = pngs.lock().unwrap().pop_front().unwrap();
                    let release = release.lock().unwrap().take();
                    Box::pin(async move {
                        if let Some((release, started)) = release {
                            started.send(()).unwrap();
                            release.notified().await;
                        }
                        match png {
                            Some(png) => Ok(picture(png)),
                            None => Err(CaptureError::Status {
                                url: request.url,
                                status: 404,
                            }),
                        }
                    })
                },
            )),
    )
}

/// The picture of the first view of `shop/cart`.
pub(super) fn picture(png: &str) -> Picture {
    Picture {
        png: png.into(),
        width: 390,
        height: 844,
        cut: false,
        serve_only: false,
    }
}

/// The answer of the picture `png` with the line of `revision`.
pub(super) fn pictured(png: &str, revision: u64) -> ToolOutput {
    let text = format!("shop/cart · Mobile · Light · 390 × 844 · revision {revision}");
    ToolOutput {
        content: vec![
            Content::Image {
                data: png.into(),
                mime_type: "image/png".into(),
            },
            Content::Text { text },
        ],
        is_error: false,
    }
}

/// The number of loads of the browser in the log.
pub(super) fn pictures(log: &Log) -> usize {
    log.lock()
        .unwrap()
        .iter()
        .filter(|event| *event == "picture")
        .count()
}
