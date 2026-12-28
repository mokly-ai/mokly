//! The stop of Serve ends the work of a large file between two chunks.

use std::collections::{BTreeMap, VecDeque};
use std::io::{PipeReader, Write, pipe};
use std::sync::{Arc, Mutex};
use std::task::{Context, Waker};

use axum::http::header::ACCEPT_ENCODING;
use axum::http::{HeaderMap, HeaderValue, Method};
use mokly_content_types::delivered_content_type;
use mokly_graph::types::RenderGenerationMock;
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};

use crate::authored_delivery::RequestHead;
use crate::backend::{Documents, GraphDocuments};
use crate::public_read::{OpenedFile, PublicReaderMock};
use crate::work::{Work, Workers};

const CHUNK: &[u8] = &[b' '; 64 * 1024];
const CHUNKS: usize = 256;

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

#[tokio::test]
async fn stop_ends_the_copy_the_digest_and_the_encode_of_a_file_between_two_chunks() {
    for (work, method, path, holds_worker) in [
        ("copy", Method::GET, "assets/large.svg", true),
        ("digest", Method::HEAD, "assets/large.svg", true),
        ("encode", Method::HEAD, "assets/large.json", false),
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
        let workers = Arc::new(Workers::new(1, Arc::new(Unimock::new(()))));
        let mut headers = HeaderMap::new();
        headers.insert(ACCEPT_ENCODING, HeaderValue::from_static("gzip"));
        let mut request = tokio::spawn({
            let workers = workers.clone();
            async move {
                let head = RequestHead { method, headers };
                workers.authored(documents, path.into(), head).await
            }
        });
        tokio::select! {
            () = started.notified() => {}
            _ = &mut request => panic!("the {work} ended before it read the large file"),
        }

        let mut stop = workers.stop();
        let waits = stop
            .as_mut()
            .poll(&mut Context::from_waker(Waker::noop()))
            .is_pending();
        assert_eq!(waits, holds_worker, "{work}");
        let read = (0..CHUNKS)
            .take_while(|_| output.write_all(CHUNK).is_ok())
            .count();
        assert!(
            read < CHUNKS,
            "the {work} read the whole file after the stop"
        );
        if waits {
            stop.await;
        }
        assert!(request.await.unwrap().unwrap().is_none(), "{work}");
    }
}
