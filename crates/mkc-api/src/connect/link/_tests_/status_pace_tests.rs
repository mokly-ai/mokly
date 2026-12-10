//! A burst of status changes saves the latest value of each type once each second.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::{StreamExt, stream};
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_store_interface::connect_link::ServeState;
use mokly_link::host::{HostLinkMock, StatusLines};
use mokly_link::wire::Branch;
use mokly_link::wire::status::{self, StatusLine};
use tokio::sync::Notify;
use tokio::time;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, claim, guarded, state};
use super::CancellationToken;

#[derive(Debug, PartialEq, Eq)]
enum Write {
    Serve(ServeState),
    Branch(Option<String>),
}

fn stopped(retry_in_seconds: u32) -> Write {
    Write::Serve(ServeState::Stopped { retry_in_seconds })
}

fn branch(name: &str) -> Write {
    Write::Branch(Some(name.into()))
}

/// Line `index` comes `70 * index` ms after the first line: even lines change
/// the serve state and odd lines change the branch. A goodbye follows line 42.
/// No line comes at the same time as a save, so the order of each step is fixed.
fn burst() -> StatusLines {
    let lines = (0..43u64)
        .map(|index| {
            if index % 2 == 0 {
                StatusLine::Serve(status::ServeState::Stopped {
                    retry_in_seconds: index,
                })
            } else {
                StatusLine::Branch(Some(Branch::new(format!("b{index}")).unwrap()))
            }
        })
        .chain([StatusLine::Goodbye]);
    let frames = stream::iter(lines.enumerate()).then(|(index, line)| async move {
        if index > 0 {
            time::sleep(Duration::from_millis(70)).await;
        }
        Ok(Frame::data(line.encode().unwrap()))
    });
    StatusLines::new(StreamBody::new(frames).boxed_unsync())
}

#[tokio::test(start_paused = true)]
async fn burst_saves_the_latest_value_of_each_type_at_most_once_each_second() {
    let writes = Arc::new(Mutex::new(Vec::new()));
    let serve_writes = writes.clone();
    let branch_writes = writes.clone();
    let goodbye_saved = Arc::new(Notify::new());
    let saved = goodbye_saved.clone();
    let records = Unimock::new((
        LinkRecordsMock::record_serve
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, value| {
                serve_writes
                    .lock()
                    .unwrap()
                    .push(Write::Serve(value.clone()));
                Ok(true)
            })),
        LinkRecordsMock::record_branch
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, value| {
                branch_writes
                    .lock()
                    .unwrap()
                    .push(Write::Branch(value.map(str::to_owned)));
                Ok(true)
            })),
        LinkRecordsMock::record_goodbye
            .some_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, _| {
                saved.notify_one();
                Ok(())
            })),
        LinkRecordsMock::release
            .some_call(matching!(_, _, _))
            .answers(&|_, _, _, _| Ok(true)),
    ))
    .no_verify_in_drop();
    let link = Unimock::new(
        HostLinkMock::open_status
            .some_call(matching!())
            .answers(&|_| Box::pin(async { Ok(burst()) })),
    );
    let state = state(records);
    let ended = CancellationToken::new();
    guarded(async {
        tokio::join!(state.run_status(claim(), &link, ended.clone()), async {
            goodbye_saved.notified().await;
            ended.cancel();
        });
    })
    .await;

    let writes = writes.lock().unwrap();
    assert_eq!(writes.len(), 8, "saves of 43 status changes in 3 seconds");
    assert_eq!(
        *writes,
        [
            stopped(0),
            branch("b1"),
            stopped(14),
            branch("b15"),
            stopped(28),
            branch("b29"),
            branch("b41"),
            stopped(42),
        ]
    );
}
