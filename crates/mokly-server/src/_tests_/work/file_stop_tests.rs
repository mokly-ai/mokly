//! The stop of Serve ends the work of a large file between two chunks.

use std::collections::{BTreeMap, VecDeque};
use std::io::{PipeReader, Write, pipe};
use std::sync::{Arc, Mutex, mpsc};
use std::task::{Context, Waker};

use axum::http::header::ACCEPT_ENCODING;
use axum::http::{HeaderMap, HeaderValue, Method};
use mokly_content_types::delivered_content_type;
use mokly_graph::types::RenderGenerationMock;
use tokio::runtime::Builder;
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};

use crate::authored_delivery::RequestHead;
use crate::backend::{Documents, GraphDocuments};
use crate::public_read::{OpenedFile, PublicReaderMock};
use crate::work::{Work, Workers};

const CHUNK: &[u8] = &[b' '; 64 * 1024];
const CHUNKS: usize = 256;
/// More than a pipe holds, so the pass is in the middle of the file.
const READ_BEFORE_STOP: usize = 32;

/// One authored route whose reads take the given pipes in order. The last read starts `last`.
fn documents(pipes: Vec<(PipeReader, u64)>, last: Arc<Notify>) -> Arc<dyn Documents> {
    let pipes = Mutex::new(VecDeque::from(pipes));
    let reader = Unimock::new(PublicReaderMock::open.each_call(matching!(_)).answers_arc(
        Arc::new(move |_, path| {
            let mut pipes = pipes.lock().unwrap();
            let (input, length) = pipes.pop_front().unwrap();
            if pipes.is_empty() {
                last.notify_one();
            }
            #[cfg(unix)]
            let handle = std::os::fd::OwnedFd::from(input);
            #[cfg(windows)]
            let handle = std::os::windows::io::OwnedHandle::from(input);
            Some(OpenedFile {
                file: handle.into(),
                length,
                content_type: delivered_content_type(path),
            })
        }),
    ));
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(BTreeMap::new()),
        RenderGenerationMock::contains_public_file
            .each_call(matching!(_))
            .returns(true),
    ));
    let unused = || Unimock::new(()).no_verify_in_drop();
    Arc::new(GraphDocuments::new(
        Arc::new(generation.no_verify_in_drop()),
        Arc::new(reader.no_verify_in_drop()),
        Arc::new(unused()),
        Arc::new(unused()),
    ))
}

fn gzip_head(method: Method) -> RequestHead {
    let mut headers = HeaderMap::new();
    headers.insert(ACCEPT_ENCODING, HeaderValue::from_static("gzip"));
    RequestHead { method, headers }
}

fn workers() -> Arc<Workers> {
    Arc::new(Workers::new(1, Arc::new(Unimock::new(()))))
}

#[tokio::test]
async fn stop_ends_the_copy_the_digest_and_the_encode_of_a_file_between_two_chunks() {
    for (work, method, path) in [
        ("copy", Method::GET, "assets/large.svg"),
        ("digest", Method::HEAD, "assets/large.svg"),
        ("encode", Method::HEAD, "assets/large.json"),
    ] {
        let mut pipes = Vec::new();
        if work == "encode" {
            let (input, mut output) = pipe().unwrap();
            output.write_all(b"{}").unwrap();
            pipes.push((input, 2));
        }
        let (input, mut output) = pipe().unwrap();
        pipes.push((input, (CHUNK.len() * CHUNKS) as u64));
        let started = Arc::new(Notify::new());
        let documents = documents(pipes, started.clone());
        let workers = workers();
        let mut request = tokio::spawn({
            let workers = workers.clone();
            async move {
                let head = gzip_head(method);
                workers.authored(documents, path.into(), head).await
            }
        });
        tokio::select! {
            () = started.notified() => {}
            _ = &mut request => panic!("the {work} ended before it read the large file"),
        }
        for _ in 0..READ_BEFORE_STOP {
            output.write_all(CHUNK).unwrap();
        }

        let mut stop = workers.stop();
        let stopped = stop
            .as_mut()
            .poll(&mut Context::from_waker(Waker::noop()))
            .is_ready();
        let read = (READ_BEFORE_STOP..CHUNKS)
            .take_while(|_| output.write_all(CHUNK).is_ok())
            .count();
        assert!(
            read < CHUNKS - READ_BEFORE_STOP,
            "the {work} read the whole file after the stop"
        );
        if !stopped {
            stop.await;
        }
        assert!(request.await.unwrap().unwrap().is_none(), "{work}");
    }
}

#[test]
fn stop_ends_the_detached_encode_of_a_gzip_body() {
    Builder::new_current_thread()
        .max_blocking_threads(1)
        .build()
        .unwrap()
        .block_on(detached_encode());
}

/// The one blocking thread runs its jobs in order: the copy, a held job, and the encode.
async fn detached_encode() {
    let (input, mut output) = pipe().unwrap();
    let copying = Arc::new(Notify::new());
    let documents = documents(vec![(input, 2)], copying.clone());
    let workers = workers();
    let mut request = workers.authored(documents, "assets/a.json".into(), gzip_head(Method::GET));
    tokio::select! {
        () = copying.notified() => {}
        _ = &mut request => panic!("the request ended before its copy"),
    }
    let copied = Arc::new(Notify::new());
    let (release, held) = mpsc::channel::<()>();
    tokio::task::spawn_blocking({
        let copied = copied.clone();
        move || {
            copied.notify_one();
            let _ = held.recv();
        }
    });
    output.write_all(b"{}").unwrap();
    copied.notified().await;
    let encode = request
        .as_mut()
        .poll(&mut Context::from_waker(Waker::noop()));
    assert!(encode.is_pending(), "the encode must wait for the thread");

    workers.stop().await;
    release.send(()).unwrap();
    let answer = request.await.unwrap().unwrap();
    assert!(!answer.representation.gzip, "the encode ran after the stop");
}
