//! Drain a stopped turn from the real runner before finishing Connect shutdown.

use std::task::Poll;

use futures_util::{StreamExt, poll};
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::status::{ServeState, StatusLine};
use runner_core::protocol::events::{BuiltinEvent, Event};
use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::wire::Count;

use super::claude::ClaudeMode;
use super::host::UpgradeReply;
use super::http::guarded;
use super::run_tests::next_serve;
use super::runner_backend::{hello, numbered, open, ready, turn, turn_outcome, welcome};
use super::runner_fixture::{Fixture, UNUSED_GATEWAY, host};

#[tokio::test]
async fn connect_delivers_the_active_turns_stopped_end_before_closing() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, Some(ClaudeMode::Hold));
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut ended = link.ended;
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);

        let transport = open(link.link.as_ref()).await;
        welcome(
            transport.as_ref(),
            &hello(transport.as_ref()).await,
            Count::ZERO,
        )
        .await;
        ready(transport.as_ref()).await;
        transport
            .send(&turn("thread", "active-turn", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        let started = loop {
            if let Event::Builtin(BuiltinEvent::TurnStarted(started)) =
                numbered(transport.as_ref()).await.event
            {
                break started.turn;
            }
        };
        assert_eq!(started.turn_id.as_str(), "active-turn");

        run.stop.request();
        while status.next().await.expect("status ended before goodbye") != StatusLine::Goodbye {}
        let outcome = turn_outcome(transport.as_ref()).await;
        assert!(
            matches!(&outcome, Some(BuiltinEvent::TurnCompleted(end))
                if end.turn == started && end.state == TurnEndState::Stopped),
            "expected the active turn's stopped end: {outcome:?}"
        );

        serve.stopped.await.unwrap();
        assert_eq!(poll!(&mut ended), Poll::Pending);
        serve.release.send(()).unwrap();
        assert_eq!(
            ended.await,
            LinkEnd::PeerClosed(Close {
                code: CloseCode::NORMAL,
                reason: String::new()
            })
        );
        assert_eq!((&mut run.task).await.unwrap(), 0);
    })
    .await;
}
