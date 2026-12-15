//! A full stream window on fifteen screens leaves room for another stream.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use bytes::Bytes;
use futures_util::{StreamExt, stream};
use http::{Request, Response};
use http_body_util::BodyExt;
use mokly_link::channel::LinkBody;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::mpsc;

use support::{Handler, empty, from_chunks, full, idle_barrier, pair};

const STALLED: usize = 15;
const CHUNK: usize = 16 * 1024;

#[derive(Clone, Copy, Debug)]
enum Direction {
    Responses,
    Uploads,
}

#[tokio::test(start_paused = true)]
async fn fifteen_stalled_screen_responses_leave_room_for_runner_and_screen() {
    verify_isolation(Direction::Responses).await;
}

#[tokio::test(start_paused = true)]
async fn fifteen_stalled_screen_uploads_leave_room_for_runner_and_screen() {
    verify_isolation(Direction::Uploads).await;
}

async fn verify_isolation(direction: Direction) {
    let counts = Arc::new([const { AtomicUsize::new(0) }; STALLED]);
    let sent = counts.clone();
    let (unread, mut unread_uploads) = mpsc::unbounded_channel();
    let (handler, mut channels) = Handler::with_screen(move |request| {
        let sent = sent.clone();
        let unread = unread.clone();
        Box::pin(async move {
            match (request.uri().path().strip_prefix("/stall/"), direction) {
                (Some(index), Direction::Responses) => {
                    Response::new(stalled(sent, index.parse().unwrap()))
                }
                (Some(_), Direction::Uploads) => {
                    unread.send(request.into_body()).unwrap();
                    Response::new(empty())
                }
                (None, Direction::Responses) => Response::new(full(b"complete screen")),
                (None, Direction::Uploads) => Response::new(request.into_body()),
            }
        })
    });

    let pair = pair(handler).await;
    let mut held = Vec::new();
    for index in 0..STALLED {
        let path = format!("/stall/{index}");
        let request = match direction {
            Direction::Responses => Request::get(path).body(empty()),
            Direction::Uploads => Request::post(path).body(stalled(counts.clone(), index)),
        }
        .unwrap();
        let response = pair.host.link.screen(request).await.unwrap();
        assert_eq!(response.status().as_u16(), 200);
        match direction {
            Direction::Responses => held.push(response.into_body()),
            Direction::Uploads => held.push(unread_uploads.recv().await.unwrap()),
        }
    }
    idle_barrier().await;

    let link = pair.host.link.clone();
    let screen_link = link.clone();
    let screen = tokio::spawn(async move {
        let request = match direction {
            Direction::Responses => Request::get("/next").body(empty()),
            Direction::Uploads => Request::post("/next").body(full(b"complete screen")),
        }
        .unwrap();
        let response = screen_link.screen(request).await.unwrap();
        response.into_body().collect().await.unwrap().to_bytes()
    });
    let host_runner = tokio::spawn(async move {
        let mut runner = link.open_runner().await.unwrap();
        runner.writer.write_all(b"command").await.unwrap();
        let mut event = [0; 5];
        runner.reader.read_exact(&mut event).await.unwrap();
        event
    });
    let machine_runner = tokio::spawn(async move {
        let mut runner = channels.recv().await.unwrap();
        let mut command = [0; 7];
        runner.reader.read_exact(&mut command).await.unwrap();
        runner.writer.write_all(b"event").await.unwrap();
        command
    });
    idle_barrier().await;

    assert!(
        screen.is_finished(),
        "the next screen was blocked with fifteen stalled {direction:?}"
    );
    assert!(
        machine_runner.is_finished(),
        "the runner command was blocked with fifteen stalled {direction:?}"
    );
    assert!(
        host_runner.is_finished(),
        "the runner event was blocked with fifteen stalled {direction:?}"
    );
    assert_eq!(screen.await.unwrap(), b"complete screen"[..]);
    assert_eq!(&machine_runner.await.unwrap(), b"command");
    assert_eq!(&host_runner.await.unwrap(), b"event");
    for (index, count) in counts.iter().enumerate() {
        let count = count.load(Ordering::Relaxed);
        assert!(
            (65..128).contains(&count),
            "stream {index} in {direction:?} should fill its 1 MiB window and stall, sent {count} chunks"
        );
    }
    drop(held);
}

fn stalled(counts: Arc<[AtomicUsize; STALLED]>, index: usize) -> LinkBody {
    let chunk = Bytes::from(vec![0; CHUNK]);
    from_chunks(stream::iter(0..128).map(move |_| {
        counts[index].fetch_add(1, Ordering::Relaxed);
        chunk.clone()
    }))
}
