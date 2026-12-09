//! Status replay, write failure, duplicate suppression and goodbye.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, Utc};
use futures_util::StreamExt;
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_store_interface::connect_link::ServeState;
use mkc_store_interface::connect_socket::FinalSocketStatus;
use mkc_store_interface::error::Error;
use mokly_link::host::{HostClose, HostLinkMock};
use mokly_link::wire::status::{self, StatusLine};
use tokio::sync::{Notify, mpsc};
use tokio::time;
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, claim, guarded, now, state};
use super::{CancellationToken, StatusLines};

fn lines<const N: usize>(lines: [StatusLine; N]) -> StatusLines {
    let chunks = lines
        .into_iter()
        .map(|line| Ok(Frame::data(line.encode().unwrap())));
    StatusLines::new(StreamBody::new(stream::iter(chunks)).boxed_unsync())
}

#[derive(Debug, PartialEq, Eq)]
enum Write {
    Serve(ServeState),
    Branch(Option<String>),
    Goodbye(DateTime<Utc>),
    Release(FinalSocketStatus),
}

#[tokio::test(start_paused = true)]
async fn status_reopens_and_skips_only_successfully_written_duplicates() {
    let writes = Arc::new(Mutex::new(Vec::new()));
    let serve_writes = writes.clone();
    let branch_writes = writes.clone();
    let goodbye_writes = writes.clone();
    let release_writes = writes.clone();
    let goodbye_saved = Arc::new(Notify::new());
    let saved = goodbye_saved.clone();
    let records = Unimock::new((
        LinkRecordsMock::record_serve
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, owned, value| {
                assert_eq!(owned, claim());
                let mut writes = serve_writes.lock().unwrap();
                writes.push(Write::Serve(value.clone()));
                if writes.len() == 1 {
                    Err(Error::internal(io::Error::other("write failed")))
                } else {
                    Ok(true)
                }
            })),
        LinkRecordsMock::record_branch
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, owned, value| {
                assert_eq!(owned, claim());
                branch_writes
                    .lock()
                    .unwrap()
                    .push(Write::Branch(value.map(str::to_owned)));
                Ok(true)
            })),
        LinkRecordsMock::record_goodbye
            .each_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, value| {
                goodbye_writes.lock().unwrap().push(Write::Goodbye(value));
                saved.notify_one();
                Ok(())
            })),
        LinkRecordsMock::release
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, owned, _, status| {
                assert_eq!(owned, claim());
                release_writes
                    .lock()
                    .unwrap()
                    .push(Write::Release(status.clone()));
                Ok(true)
            })),
    ))
    .no_verify_in_drop();
    let link = Unimock::new((
        HostLinkMock::open_status
            .next_call(matching!())
            .answers(&|_| {
                Box::pin(async {
                    Ok(lines([StatusLine::Serve(status::ServeState::Stopped {
                        retry_in_seconds: u64::MAX,
                    })]))
                })
            }),
        HostLinkMock::open_status
            .next_call(matching!())
            .answers(&|_| {
                Box::pin(async {
                    Ok(lines([
                        StatusLine::Serve(status::ServeState::Stopped {
                            retry_in_seconds: u64::MAX,
                        }),
                        StatusLine::Serve(status::ServeState::Stopped {
                            retry_in_seconds: u64::MAX,
                        }),
                        StatusLine::Branch(None),
                        StatusLine::Branch(None),
                        StatusLine::Goodbye,
                    ]))
                })
            }),
    ));
    let state = state(records);
    let ended = CancellationToken::new();
    guarded(async {
        tokio::join!(state.run_status(claim(), &link, ended.clone()), async {
            goodbye_saved.notified().await;
            ended.cancel();
        });
    })
    .await;
    assert_eq!(
        *writes.lock().unwrap(),
        [
            Write::Serve(ServeState::Stopped {
                retry_in_seconds: 2_147_483_647
            }),
            Write::Serve(ServeState::Stopped {
                retry_in_seconds: 2_147_483_647
            }),
            Write::Branch(None),
            Write::Goodbye(now()),
            Write::Release(FinalSocketStatus::default()),
        ],
    );
}

#[derive(Debug, PartialEq, Eq)]
enum ServeAttempt {
    Failed(ServeState),
    Saved(ServeState),
}

#[tokio::test(start_paused = true)]
async fn serve_write_retries_without_a_second_machine_status_line() {
    let (attempted, mut attempts) = mpsc::unbounded_channel();
    let count = AtomicUsize::new(0);
    let records = Unimock::new(
        LinkRecordsMock::record_serve
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, owned, value| {
                assert_eq!(owned, claim());
                if count.fetch_add(1, Ordering::SeqCst) == 0 {
                    attempted.send(ServeAttempt::Failed(value.clone())).unwrap();
                    return Err(Error::internal(io::Error::other("write failed")));
                }
                attempted.send(ServeAttempt::Saved(value.clone())).unwrap();
                Ok(true)
            })),
    );
    let link = Unimock::new(
        HostLinkMock::open_status
            .some_call(matching!())
            .answers(&|_| {
                Box::pin(async {
                    let line = StatusLine::Serve(status::ServeState::Starting);
                    let frames = stream::iter([Ok(Frame::data(line.encode().unwrap()))])
                        .chain(stream::pending());
                    Ok(StatusLines::new(StreamBody::new(frames).boxed_unsync()))
                })
            }),
    );
    let state = state(records);
    let status = AbortOnDropHandle::new(tokio::spawn(async move {
        state
            .run_status(claim(), &link, CancellationToken::new())
            .await;
    }));

    let guard = Duration::from_secs(10);
    assert_eq!(
        time::timeout(guard, attempts.recv()).await,
        Ok(Some(ServeAttempt::Failed(ServeState::Starting))),
    );
    assert_eq!(
        time::timeout(guard, attempts.recv()).await,
        Ok(Some(ServeAttempt::Saved(ServeState::Starting))),
        "the writer must save the pending value without a replay",
    );
    status.abort();
    assert!(guarded(status).await.unwrap_err().is_cancelled());
}

#[tokio::test(start_paused = true)]
async fn lost_claim_skips_release_and_pending_branch_but_saves_goodbye() {
    let (write, mut writes) = mpsc::unbounded_channel();
    let branch_writes = write.clone();
    let goodbye_writes = write.clone();
    let records = Unimock::new((
        LinkRecordsMock::record_serve
            .some_call(matching!(_, _))
            .answers(&|_, owned, serve| {
                assert_eq!(owned, claim());
                assert_eq!(*serve, ServeState::Starting);
                Ok(false)
            }),
        LinkRecordsMock::record_branch
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, branch| {
                branch_writes
                    .send(Write::Branch(branch.map(str::to_owned)))
                    .unwrap();
                Ok(false)
            })),
        LinkRecordsMock::record_goodbye
            .some_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, at| {
                goodbye_writes.send(Write::Goodbye(at)).unwrap();
                Ok(())
            })),
        LinkRecordsMock::release
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, status| {
                write.send(Write::Release(status.clone())).unwrap();
                Ok(false)
            })),
    ))
    .no_verify_in_drop();
    let (close, mut closed) = mpsc::unbounded_channel();
    let link = Unimock::new((
        HostLinkMock::open_status
            .some_call(matching!())
            .answers(&|_| {
                Box::pin(async {
                    Ok(lines([
                        StatusLine::Serve(status::ServeState::Starting),
                        StatusLine::Branch(None),
                        StatusLine::Goodbye,
                    ]))
                })
            }),
        HostLinkMock::close
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, reason| close.send(reason).unwrap())),
    ));
    let state = state(records);
    let ended = CancellationToken::new();
    guarded(async {
        tokio::join!(state.run_status(claim(), &link, ended.clone()), async {
            assert_eq!(closed.recv().await, Some(HostClose::ShuttingDown));
            ended.cancel();
        });
    })
    .await;

    assert_eq!(writes.try_recv(), Ok(Write::Goodbye(now())));
    assert_eq!(writes.try_recv(), Err(mpsc::error::TryRecvError::Empty));
}
