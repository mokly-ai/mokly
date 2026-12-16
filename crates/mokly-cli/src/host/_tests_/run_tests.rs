//! Drive serve exits, requests, and shutdown through the host protocol.

use std::pin::pin;
use std::task::Poll;

use futures_util::poll;
use tokio::sync::mpsc;

use crate::connect::serve::launch::ServeEvent;
use crate::connect::stop::Stop;
use crate::version::VERSION;

use super::super::protocol_capture::Capture;
use super::HostRun;

#[path = "run_branch_tests.rs"]
mod run_branch_tests;
#[path = "run_fixture.rs"]
mod run_fixture;
#[path = "run_launch_tests.rs"]
mod run_launch_tests;
#[path = "run_output_tests.rs"]
mod run_output_tests;

use self::run_fixture::{Fixture, prepared, start_request};

#[tokio::test(start_paused = true)]
async fn host_run_reports_serve_and_restarts_only_during_the_retry_wait() {
    let output = Capture::default();
    let (fixture, mut starts) = Fixture::new(&output);
    let (send, input) = mpsc::channel(4);
    let stop = Stop::default();
    let services = fixture.services();
    let prepared = prepared();
    let mut run = pin!(services.run(&prepared, input, Box::new(output.clone()), &stop));
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        [
            format!("{{\"type\":\"hello\",\"hostVersion\":1,\"version\":\"{VERSION}\"}}\n"),
            "{\"type\":\"serve\",\"state\":\"starting\"}\n".into(),
            "{\"type\":\"branch\",\"branch\":\"main\"}\n".into(),
        ],
    );
    let first = starts.try_recv().unwrap();
    first.event(ServeEvent::Ready("127.0.0.1:43127".parse().unwrap()));
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        ["{\"type\":\"serve\",\"state\":\"ready\",\"url\":\"http://127.0.0.1:43127\"}\n"],
    );
    send.try_send(r#"{"type":"start-serve","id":"opaque\u001b\n¤"}"#.as_bytes().to_vec())
        .unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        ["{\"type\":\"answer\",\"id\":\"opaque\\u001b\\n¤\",\"result\":null,\"error\":null}\n"],
    );
    send.try_send(br#"{"id":"bad"}"#.to_vec()).unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        [
            "{\"type\":\"answer\",\"id\":\"bad\",\"result\":null,\"error\":{\"code\":\"invalid-request\",\"message\":\"The request could not be read.\"}}\n"
        ],
    );
    send.try_send(br#"{"id":"c","type":"sessions"}"#.to_vec())
        .unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        [
            "{\"type\":\"answer\",\"id\":\"c\",\"result\":null,\"error\":{\"code\":\"unknown-request\",\"message\":\"The request type is not known.\"}}\n"
        ],
    );

    first.event(ServeEvent::Exited {
        success: false,
        error: Some("[mokly/build-invalid] crash\nlast detail".into()),
    });
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        [
            "{\"type\":\"serve\",\"state\":\"failed\",\"retryInSeconds\":1,\"message\":\"[mokly/build-invalid] crash\\nlast detail\"}\n"
        ],
    );
    assert!(matches!(
        starts.try_recv(),
        Err(mpsc::error::TryRecvError::Empty)
    ));

    start_request(&send);
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        [
            "{\"type\":\"answer\",\"id\":\"a\",\"result\":null,\"error\":null}\n",
            "{\"type\":\"serve\",\"state\":\"starting\"}\n",
        ],
    );
    let second = starts.try_recv().unwrap();
    second.event(ServeEvent::Exited {
        success: true,
        error: Some("[mokly/build-invalid] earlier error".into()),
    });
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        ["{\"type\":\"serve\",\"state\":\"stopped\",\"retryInSeconds\":2}\n"],
    );
    start_request(&send);
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(
        output.take(),
        [
            "{\"type\":\"answer\",\"id\":\"a\",\"result\":null,\"error\":null}\n",
            "{\"type\":\"serve\",\"state\":\"starting\"}\n",
        ],
    );
    let third = starts.try_recv().unwrap();
    third.release.send(()).unwrap();
    drop(send);
    assert_eq!(poll!(&mut run), Poll::Ready(0));
}

#[tokio::test(start_paused = true)]
async fn host_eof_writes_goodbye_before_stopping_serve() {
    let output = Capture::default();
    let (fixture, mut starts) = Fixture::new(&output);
    let (send, input) = mpsc::channel(1);
    let stop = Stop::default();
    let services = fixture.services();
    let prepared = prepared();
    let mut run = pin!(services.run(&prepared, input, Box::new(output.clone()), &stop));
    assert_eq!(poll!(&mut run), Poll::Pending);
    let mut child = starts.try_recv().unwrap();
    output.take();

    drop(send);
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(output.take(), ["{\"type\":\"goodbye\"}\n"]);
    assert!(stop.requested.is_cancelled());
    assert_eq!(
        child.goodbye_at_stop.try_recv().unwrap(),
        ["{\"type\":\"goodbye\"}\n"]
    );
    child.release.send(()).unwrap();
    assert_eq!(poll!(&mut run), Poll::Ready(0));
    assert!(output.take().is_empty());
}

#[tokio::test(start_paused = true)]
async fn host_forced_stop_drops_serve_without_waiting_for_graceful_stop() {
    let output = Capture::default();
    let (fixture, mut starts) = Fixture::new(&output);
    let (_send, input) = mpsc::channel(1);
    let stop = Stop::default();
    let services = fixture.services();
    let prepared = prepared();
    let mut run = pin!(services.run(&prepared, input, Box::new(output.clone()), &stop));
    assert_eq!(poll!(&mut run), Poll::Pending);
    let mut child = starts.try_recv().unwrap();
    output.take();

    stop.request();
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(output.take(), ["{\"type\":\"goodbye\"}\n"]);
    assert!(child.goodbye_at_stop.try_recv().is_ok());
    assert!(matches!(
        child.dropped.try_recv(),
        Err(tokio::sync::oneshot::error::TryRecvError::Empty)
    ));
    stop.force();
    assert_eq!(poll!(&mut run), Poll::Ready(0));
    assert_eq!(child.dropped.try_recv(), Ok(()));
    assert!(output.take().is_empty());
}
