//! Verify full-duplex flow control and isolate a stalled screen stream.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use bytes::Bytes;
use futures_util::{StreamExt, stream};
use http::{Request, Response};
use http_body_util::BodyExt;
use tokio::io::{AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

use support::{Handler, empty, from_chunks, full, idle_barrier, pair};

const CHUNK: usize = 16 * 1024;
const MIB: usize = 1024 * 1024;

#[tokio::test(start_paused = true)]
async fn runner_writer_waits_for_reader_and_delivers_all_bytes_in_order() {
    let (handler, mut channels) = Handler::echo();
    let pair = pair(handler).await;
    let mut host = pair.host.link.open_runner().await.unwrap();
    let mut machine = channels.recv().await.unwrap();
    let commands: Vec<_> = (0..4 * MIB).map(|index| (index % 251) as u8).collect();
    let events: Vec<_> = commands.iter().rev().copied().collect();
    let send_commands = write_body(host.writer, commands.clone());
    let send_events = tokio::spawn({
        let events = events.clone();
        async move {
            let mut writer = machine.writer;
            writer.write_all(&events).await.unwrap();
            writer
        }
    });

    idle_barrier().await;
    assert!(
        !send_commands.is_finished(),
        "the command writer passed the stream window"
    );
    assert!(
        !send_events.is_finished(),
        "the event writer passed the stream window"
    );
    let (mut received_commands, mut received_events) = (Vec::new(), Vec::new());
    let receive_commands = async {
        let result = machine.reader.read_to_end(&mut received_commands).await;
        send_events.await.unwrap().shutdown().await.unwrap();
        result
    };
    let (command_result, event_result) = tokio::join!(
        receive_commands,
        host.reader.read_to_end(&mut received_events),
    );
    command_result.unwrap();
    event_result.unwrap();
    send_commands.await.unwrap();
    assert_eq!(received_commands, commands);
    assert_eq!(received_events, events);
}

fn write_body(mut writer: Box<dyn AsyncWrite + Send + Unpin>, bytes: Vec<u8>) -> JoinHandle<()> {
    tokio::spawn(async move {
        writer.write_all(&bytes).await.unwrap();
        writer.shutdown().await.unwrap();
    })
}

#[tokio::test(start_paused = true)]
async fn stalled_screen_does_not_block_runner_or_second_screen() {
    let (observed, mut chunks) = mpsc::unbounded_channel();
    let (handler, mut channels) = Handler::with_screen(move |request| {
        let observed = observed.clone();
        Box::pin(async move {
            if request.uri().path() == "/slow" {
                let data = Bytes::from(vec![0; CHUNK]);
                let body = from_chunks(stream::iter(0..128).map(move |index| {
                    observed.send(index).unwrap();
                    data.clone()
                }));
                Response::new(body)
            } else {
                Response::new(full(b"second screen body"))
            }
        })
    });
    let pair = pair(handler).await;
    let slow = pair
        .host
        .link
        .screen(Request::get("/slow").body(empty()).unwrap())
        .await
        .unwrap();

    idle_barrier().await;
    let count = std::iter::from_fn(|| chunks.try_recv().ok()).count();
    assert!(
        (65..128).contains(&count),
        "expected the handler to stall after producing more than 1 MiB, got {count} chunks"
    );

    let link = pair.host.link.clone();
    let screen_link = link.clone();
    let second_screen = tokio::spawn(async move {
        let response = screen_link
            .screen(Request::get("/next").body(empty()).unwrap())
            .await
            .unwrap();
        response.into_body().collect().await.unwrap().to_bytes()
    });
    let traffic = tokio::spawn(async move {
        let mut runner = link.open_runner().await.unwrap();
        runner.writer.write_all(b"command").await.unwrap();
        let mut event = [0; 5];
        runner.reader.read_exact(&mut event).await.unwrap();
        event
    });
    let reverse = tokio::spawn(async move {
        let mut machine = channels.recv().await.unwrap();
        let mut command = [0; 7];
        machine.reader.read_exact(&mut command).await.unwrap();
        machine.writer.write_all(b"event").await.unwrap();
        command
    });
    idle_barrier().await;
    assert!(
        reverse.is_finished(),
        "the runner command is blocked by the stalled screen"
    );
    assert!(
        second_screen.is_finished(),
        "the second screen body is blocked by the stalled screen"
    );
    assert!(
        traffic.is_finished(),
        "the runner event is blocked by the stalled screen"
    );
    assert_eq!(&reverse.await.unwrap(), b"command");
    assert_eq!(&traffic.await.unwrap(), b"event");
    assert_eq!(second_screen.await.unwrap(), b"second screen body"[..]);
    drop(slow);
}
