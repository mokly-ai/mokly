//! Link upgrades from the real API, with machine sockets and Postgres.

use std::fmt;

use mokly_link::machine::{LinkMachine, Machine};
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use reqwest::{Method, StatusCode, header};
use tokio::sync::mpsc;
use tracing::field::{Field, Visit};
use tracing::{Event, Subscriber};
use tracing_subscriber::layer::{Context, SubscriberExt};
use tracing_subscriber::{Layer, Registry};
use uuid::Uuid;

use super::application_fixture::{HttpApi, assert_failure};
use super::fixture::{Harness, SANDBOX};
use super::machine_fixture::{board, guarded, serve_machine, target, wait_link};

#[tokio::test]
async fn link_accepts_a_machine_and_marks_its_link_online() {
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 2).await;
    let grant = api.seed_grant(&db, SANDBOX, 73);
    let target = target(&api.exchange_url(), &grant);
    let opened = guarded(LinkMachine.dial(&target)).await;
    assert_eq!(
        opened.as_ref().err(),
        None,
        "the machine must receive a valid 101"
    );
    let peer = serve_machine(opened.unwrap(), board("topic/online"));
    wait_link(&db, SANDBOX, "the machine is online", |row| row.online).await;
    api.stop().await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "API shutdown")
        .await;
}

#[tokio::test]
async fn link_refuses_a_head_upgrade_with_a_valid_token() {
    let (events, mut received) = mpsc::unbounded_channel();
    let subscriber = Registry::default().with(LinkEvents::Reasons(events));
    let _subscription = tracing::subscriber::set_default(subscriber);
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 2).await;
    let grant = api.seed_grant(&db, SANDBOX, 73);
    let response = api.upgrade(Method::HEAD, &grant).send().await.unwrap();
    let status = response.status();
    let bytes = response.bytes().await.unwrap();
    assert_eq!(
        (status, received.try_recv().ok(), bytes.len()),
        (StatusCode::BAD_REQUEST, Some("validation-failed".into()), 0,),
        "HEAD sends no body, and the API records the error reason"
    );
    api.stop().await;
}

#[tokio::test]
async fn link_refuses_the_token_of_a_replaced_link() {
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 2).await;
    let replaced = api.seed_grant(&db, SANDBOX, 73);
    api.seed_grant(&db, SANDBOX, 74);
    assert_failure(
        api.upgrade(Method::GET, &replaced).send().await.unwrap(),
        StatusCode::UNAUTHORIZED,
        "connect-token-invalid",
    )
    .await;
    api.stop().await;
}

#[tokio::test]
async fn full_replica_refuses_an_upgrade_then_accepts_it_after_socket_release() {
    let (events, mut received) = mpsc::unbounded_channel();
    let subscriber = Registry::default().with(LinkEvents::SocketEnds(events));
    let _subscription = tracing::subscriber::set_default(subscriber);
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 1).await;
    let second_sandbox = Uuid::from_u128(72);
    let first = api.seed_grant(&db, SANDBOX, 73);
    let second = api.seed_grant(&db, second_sandbox, 74);
    let first_target = target(&api.exchange_url(), &first);
    let opened = guarded(LinkMachine.dial(&first_target)).await;
    assert_eq!(
        opened.as_ref().err(),
        None,
        "the first link must receive a valid 101"
    );
    let peer = serve_machine(opened.unwrap(), board("topic/first"));
    wait_link(
        &db,
        SANDBOX,
        "first link holds a slot and sent status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/first"),
    )
    .await;

    let response = api.upgrade(Method::GET, &second).send().await.unwrap();
    let retry = response.headers().get(header::RETRY_AFTER).cloned();
    assert_failure(response, StatusCode::SERVICE_UNAVAILABLE, "unavailable").await;
    assert_eq!(retry, None);

    peer.closer.close();
    assert_eq!(
        guarded(peer.task).await.unwrap(),
        LinkEnd::Closed(Close {
            code: CloseCode::NORMAL,
            reason: String::new(),
        })
    );
    assert_eq!(guarded(received.recv()).await, Some(()));

    let second_target = target(&api.exchange_url(), &second);
    let opened = guarded(LinkMachine.dial(&second_target)).await;
    assert_eq!(
        opened.as_ref().err(),
        None,
        "the released slot must admit the same grant"
    );
    let peer = serve_machine(opened.unwrap(), board("topic/second"));
    wait_link(
        &db,
        second_sandbox,
        "second link holds the slot and sent status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/second"),
    )
    .await;
    api.stop().await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "shutdown of the second link")
        .await;
}

enum LinkEvents {
    SocketEnds(mpsc::UnboundedSender<()>),
    Reasons(mpsc::UnboundedSender<String>),
}

impl<S: Subscriber> Layer<S> for LinkEvents {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        match self {
            Self::SocketEnds(sender) if event.metadata().name() == "connect link ended" => {
                let _ = sender.send(());
            }
            Self::SocketEnds(_) => {}
            Self::Reasons(sender)
                if event
                    .metadata()
                    .fields()
                    .field("is_request_error")
                    .is_some() =>
            {
                event.record(&mut HeadFailure(sender));
            }
            Self::Reasons(_) => {}
        }
    }
}

struct HeadFailure<'a>(&'a mpsc::UnboundedSender<String>);

impl Visit for HeadFailure<'_> {
    fn record_str(&mut self, field: &Field, value: &str) {
        if field.name() == "reason" {
            let _ = self.0.send(value.to_owned());
        }
    }

    fn record_debug(&mut self, _field: &Field, _value: &dyn fmt::Debug) {}
}
