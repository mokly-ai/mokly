//! Status persistence across a blocked runner open and socket cleanup.

#![allow(clippy::unwrap_used)]

use std::future::pending;
use std::io;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use chrono::{DateTime, Utc};
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_store_interface::connect_link::ServeState;
use mkc_store_interface::connect_socket::FinalSocketStatus;
use mkc_store_interface::error::Error;
use mokly_link::host::{HostLinkMock, StatusLines};
use mokly_link::socket::{LinkEnd, Lost};
use mokly_link::wire::status::{self, StatusLine};
use tokio::sync::{Notify, mpsc, oneshot};
use tokio::time;
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, REPLICA, address, claim, guarded, held, now, state};
use super::HostConnection;

const GUARD: Duration = Duration::from_secs(10);

fn status_line(line: StatusLine) -> StatusLines {
    let body = StreamBody::new(stream::iter([Ok(Frame::data(line.encode().unwrap()))]));
    StatusLines::new(body.boxed_unsync())
}

#[tokio::test(start_paused = true)]
async fn status_saves_while_the_first_runner_open_is_pending() {
    let (saved, mut writes) = mpsc::unbounded_channel();
    let records = Unimock::new((
        LinkRecordsMock::claim
            .some_call(matching!((&LINK, &REPLICA, actual, _) if *actual == address()))
            .returns(Ok(Some(now()))),
        LinkRecordsMock::record_serve
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, owned, value| {
                assert_eq!(owned, claim());
                saved.send(value.clone()).unwrap();
                Ok(true)
            })),
        LinkRecordsMock::release
            .some_call(matching!(_, _, _))
            .returns(Ok(true)),
    ))
    .no_verify_in_drop();
    let opening = Arc::new(Notify::new());
    let runner_opening = opening.clone();
    let link = Arc::new(
        Unimock::new((
            HostLinkMock::open_runner
                .some_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    let opening = runner_opening.clone();
                    Box::pin(async move {
                        opening.notify_one();
                        pending().await
                    })
                })),
            HostLinkMock::open_status
                .some_call(matching!())
                .answers(&|_| {
                    Box::pin(async {
                        Ok(status_line(StatusLine::Serve(status::ServeState::Starting)))
                    })
                }),
        ))
        .no_verify_in_drop(),
    );
    let mut state = state(records);
    state.runner = Some(Arc::new(Unimock::new(())));
    let (stop, ended) = oneshot::channel();
    let connection = HostConnection {
        link,
        ended: Box::pin(async { ended.await.unwrap() }),
    };
    let task = AbortOnDropHandle::new(tokio::spawn(
        Arc::new(state).run_connection(held(), connection),
    ));

    guarded(opening.notified()).await;
    assert_eq!(
        time::timeout(GUARD, writes.recv()).await,
        Ok(Some(ServeState::Starting)),
        "Serve status must save before the runner responds",
    );
    stop.send(LinkEnd::Lost(Lost::Ended)).unwrap();
    guarded(task).await.unwrap();
}

#[derive(Debug, PartialEq, Eq)]
enum GoodbyeEvent {
    Failed(DateTime<Utc>),
    Released,
    Saved(DateTime<Utc>),
}

#[tokio::test(start_paused = true)]
async fn goodbye_retries_and_saves_after_the_socket_releases_its_claim() {
    let (events, mut received) = mpsc::unbounded_channel();
    let released = events.clone();
    let attempts = AtomicUsize::new(0);
    let records = Unimock::new((
        LinkRecordsMock::claim
            .some_call(matching!((&LINK, &REPLICA, actual, _) if *actual == address()))
            .returns(Ok(Some(now()))),
        LinkRecordsMock::record_goodbye
            .each_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, at| {
                if attempts.fetch_add(1, Ordering::SeqCst) == 0 {
                    events.send(GoodbyeEvent::Failed(at)).unwrap();
                    return Err(Error::internal(io::Error::other("write failed")));
                }
                events.send(GoodbyeEvent::Saved(at)).unwrap();
                Ok(())
            })),
        LinkRecordsMock::release
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, owned, _, status| {
                assert_eq!(owned, claim());
                assert_eq!(*status, FinalSocketStatus::default());
                released.send(GoodbyeEvent::Released).unwrap();
                Ok(true)
            })),
    ))
    .no_verify_in_drop();
    let link = Arc::new(Unimock::new(
        HostLinkMock::open_status
            .each_call(matching!())
            .answers(&|_| Box::pin(async { Ok(status_line(StatusLine::Goodbye)) })),
    ));
    let state = Arc::new(state(records));
    let (stop, ended) = oneshot::channel();
    let connection = HostConnection {
        link,
        ended: Box::pin(async { ended.await.unwrap() }),
    };
    let task = AbortOnDropHandle::new(tokio::spawn(state.run_connection(held(), connection)));

    assert_eq!(
        time::timeout(GUARD, received.recv()).await,
        Ok(Some(GoodbyeEvent::Failed(now())))
    );
    stop.send(LinkEnd::Lost(Lost::Ended)).unwrap();
    assert_eq!(
        time::timeout(GUARD, received.recv()).await,
        Ok(Some(GoodbyeEvent::Released))
    );
    assert_eq!(
        time::timeout(GUARD, received.recv()).await,
        Ok(Some(GoodbyeEvent::Saved(now()))),
        "the goodbye must survive a failed write and the release",
    );
    guarded(task).await.unwrap();
}

#[expect(clippy::panic, reason = "Simulate a failed status task")]
#[tokio::test(start_paused = true)]
async fn socket_releases_its_claim_when_the_status_task_panics() {
    let (released, mut releases) = mpsc::unbounded_channel();
    let records = Unimock::new((
        LinkRecordsMock::claim
            .some_call(matching!((&LINK, &REPLICA, actual, _) if *actual == address()))
            .returns(Ok(Some(now()))),
        LinkRecordsMock::release
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, claim, _, status| {
                released.send((claim, status.clone())).unwrap();
                Ok(true)
            })),
    ))
    .no_verify_in_drop();
    let failed = Arc::new(Notify::new());
    let status_failed = failed.clone();
    let link = Arc::new(Unimock::new(
        HostLinkMock::open_status
            .some_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let failed = status_failed.clone();
                Box::pin(async move {
                    failed.notify_one();
                    panic!("status task failed");
                })
            })),
    ));
    let state = Arc::new(state(records));
    let (stop, ended) = oneshot::channel();
    let connection = HostConnection {
        link,
        ended: Box::pin(async { ended.await.unwrap() }),
    };
    let task = AbortOnDropHandle::new(tokio::spawn(state.run_connection(held(), connection)));

    guarded(failed.notified()).await;
    stop.send(LinkEnd::Lost(Lost::Ended)).unwrap();
    guarded(task).await.unwrap();

    assert_eq!(
        releases.try_recv().ok(),
        Some((claim(), FinalSocketStatus::default())),
        "the socket must release without status values after the status task fails",
    );
    assert_eq!(
        releases.try_recv(),
        Err(mpsc::error::TryRecvError::Disconnected)
    );
}
