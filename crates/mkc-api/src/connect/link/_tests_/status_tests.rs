//! Status replay, write failure, duplicate suppression and goodbye.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::{Arc, Mutex};

use chrono::{DateTime, Utc};
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_store_interface::error::Error;
use mokly_link::host::HostLinkMock;
use mokly_link::wire::status::{self, StatusLine};
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, guarded, now, state};
use super::{CancellationToken, ServeState, StatusLines};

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
}

#[tokio::test(start_paused = true)]
async fn status_reopens_and_skips_only_successfully_written_duplicates() {
    let writes = Arc::new(Mutex::new(Vec::new()));
    let serve_writes = writes.clone();
    let branch_writes = writes.clone();
    let goodbye_writes = writes.clone();
    let records = Unimock::new((
        LinkRecordsMock::record_serve
            .each_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, value| {
                let mut writes = serve_writes.lock().unwrap();
                writes.push(Write::Serve(value.clone()));
                if writes.len() == 1 {
                    Err(Error::internal(io::Error::other("write failed")))
                } else {
                    Ok(())
                }
            })),
        LinkRecordsMock::record_branch
            .each_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, value| {
                branch_writes
                    .lock()
                    .unwrap()
                    .push(Write::Branch(value.map(str::to_owned)));
                Ok(())
            })),
        LinkRecordsMock::record_goodbye
            .each_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, value| {
                goodbye_writes.lock().unwrap().push(Write::Goodbye(value));
                Ok(())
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
    guarded(state.run_status(LINK, &link, CancellationToken::new())).await;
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
        ],
    );
}
