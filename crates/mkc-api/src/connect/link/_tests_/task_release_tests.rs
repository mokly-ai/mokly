//! Pending status when a held socket ends.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::{Arc, Mutex};

use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_store_interface::connect_link::ServeState;
use mkc_store_interface::connect_socket::FinalSocketStatus;
use mkc_store_interface::error::Error;
use mokly_link::host::{HostLinkMock, StatusLines};
use mokly_link::socket::{LinkEnd, Lost};
use mokly_link::wire::status::{self, StatusLine};
use tokio::sync::{mpsc, oneshot};
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, REPLICA, address, claim, guarded, held, now, state};
use super::HostConnection;

#[derive(Debug, PartialEq, Eq)]
struct LinkRow {
    online: bool,
    serve: ServeState,
    branch: Option<String>,
}

#[tokio::test(start_paused = true)]
async fn disconnect_releases_with_the_latest_unsaved_serve_and_branch() {
    let row = Arc::new(Mutex::new(LinkRow {
        online: true,
        serve: ServeState::Starting,
        branch: Some("main".into()),
    }));
    let (attempted, mut attempts) = mpsc::unbounded_channel();
    let serve_row = row.clone();
    let branch_row = row.clone();
    let release_row = row.clone();
    let releases = Arc::new(Mutex::new(Vec::new()));
    let release_attempts = releases.clone();
    let records = Unimock::new((
        LinkRecordsMock::claim
            .some_call(matching!((&LINK, &REPLICA, actual, _) if *actual == address()))
            .returns(Ok(Some(now()))),
        LinkRecordsMock::record_serve
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, owned, value| {
                assert_eq!(owned, claim());
                attempted.send(value.clone()).unwrap();
                if serve_row.lock().unwrap().online {
                    return Err(Error::internal(io::Error::other("serve save failed")));
                }
                Ok(false)
            })),
        LinkRecordsMock::record_branch
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, owned, value| {
                assert_eq!(owned, claim());
                let mut row = branch_row.lock().unwrap();
                if row.online {
                    row.branch = value.map(str::to_owned);
                }
                Ok(row.online)
            })),
        LinkRecordsMock::release
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, owned, _, status| {
                assert_eq!(owned, claim());
                let mut attempts = release_attempts.lock().unwrap();
                attempts.push(status.clone());
                if attempts.len() == 1 {
                    return Err(Error::internal(io::Error::other("release failed")));
                }
                let mut row = release_row.lock().unwrap();
                row.online = false;
                if let Some(serve) = &status.serve {
                    row.serve = serve.clone();
                }
                if let Some(branch) = &status.branch {
                    row.branch = branch.clone();
                }
                Ok(true)
            })),
    ))
    .no_verify_in_drop();
    let (send, receive) = mpsc::unbounded_channel::<StatusLine>();
    let receive = Mutex::new(Some(receive));
    let link = Arc::new(
        Unimock::new((
            HostLinkMock::open_status
                .some_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    let receive = receive.lock().unwrap().take().unwrap();
                    let frames = stream::unfold(receive, |mut receive| async {
                        let line = receive.recv().await?;
                        Some((Ok(Frame::data(line.encode().unwrap())), receive))
                    });
                    Box::pin(async { Ok(StatusLines::new(StreamBody::new(frames).boxed_unsync())) })
                })),
            HostLinkMock::close
                .each_call(matching!(_))
                .answers(&|_, _| {}),
        ))
        .no_verify_in_drop(),
    );
    let (stop, ended) = oneshot::channel();
    let connection = HostConnection {
        link,
        ended: Box::pin(async { ended.await.unwrap() }),
    };
    let task = AbortOnDropHandle::new(tokio::spawn(
        Arc::new(state(records)).run_connection(held(), connection),
    ));

    send.send(StatusLine::Serve(status::ServeState::Stopped {
        retry_in_seconds: 5,
    }))
    .unwrap();
    assert_eq!(
        guarded(attempts.recv()).await,
        Some(ServeState::Stopped {
            retry_in_seconds: 5
        })
    );
    send.send(StatusLine::Serve(status::ServeState::Stopped {
        retry_in_seconds: 9,
    }))
    .unwrap();
    send.send(StatusLine::Branch(None)).unwrap();
    stop.send(LinkEnd::Lost(Lost::Ended)).unwrap();
    drop(send);
    guarded(task).await.unwrap();

    assert_eq!(
        *row.lock().unwrap(),
        LinkRow {
            online: false,
            serve: ServeState::Stopped {
                retry_in_seconds: 9
            },
            branch: None,
        },
        "release must keep the last received status",
    );
    let expected = FinalSocketStatus {
        serve: Some(ServeState::Stopped {
            retry_in_seconds: 9,
        }),
        branch: Some(None),
    };
    assert_eq!(
        *releases.lock().unwrap(),
        [expected.clone(), expected],
        "release must retry with the same final values",
    );
}
