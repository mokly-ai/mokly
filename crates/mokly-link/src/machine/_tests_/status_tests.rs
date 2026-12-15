//! The queue retains the final goodbye when all update slots are full.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use bytes::{Buf, Bytes};
use futures_util::FutureExt;
use http_body_util::BodyExt;

use crate::wire::Branch;
use crate::wire::status::ServeState;

use super::{STATUS_QUEUE, StatusBoard, StatusBody, StatusSlot};

#[test]
fn full_status_queue_flushes_a_snapshot_and_the_goodbye() {
    let board = StatusBoard::new(ServeState::Starting, Some(Branch::new("main").unwrap()));
    let slot = StatusSlot::default();
    let mut body = slot.open(&board).unwrap();
    assert_eq!(
        next(&mut body),
        Some(Bytes::from_static(
            b"{\"type\":\"serve\",\"state\":\"starting\"}\n"
        ))
    );
    assert_eq!(
        next(&mut body),
        Some(Bytes::from_static(
            b"{\"type\":\"branch\",\"branch\":\"main\"}\n"
        ))
    );

    for index in 0..STATUS_QUEUE {
        board.set_branch(Some(Branch::new(format!("branch-{index}")).unwrap()));
    }
    board.goodbye();

    assert_eq!(
        next(&mut body),
        Some(Bytes::from_static(
            b"{\"type\":\"serve\",\"state\":\"starting\"}\n"
        ))
    );
    assert_eq!(
        next(&mut body),
        Some(Bytes::from(format!(
            "{{\"type\":\"branch\",\"branch\":\"branch-{}\"}}\n",
            STATUS_QUEUE - 1
        )))
    );
    assert_eq!(
        next(&mut body),
        Some(Bytes::from_static(b"{\"type\":\"goodbye\"}\n"))
    );
    assert!(
        body.frame().now_or_never().is_none(),
        "the status body stays open until the link closes"
    );
}

fn next(body: &mut StatusBody) -> Option<Bytes> {
    body.frame().now_or_never().flatten().map(|frame| {
        let mut data = frame.unwrap().into_data().ok().unwrap();
        data.copy_to_bytes(data.remaining())
    })
}
