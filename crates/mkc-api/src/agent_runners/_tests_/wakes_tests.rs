//! Relay events and the lifetime of a sandbox wake registration.

#![allow(clippy::unwrap_used)]

use std::pin::pin;
use std::sync::Arc;
use std::task::Poll;

use futures_util::{FutureExt, poll};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::relay::{InboundEvent, LiveRelayMock, RelayMessage, ReplicaId};
use tokio::sync::{broadcast, watch};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::RunnerWakes;

const FIRST: Uuid = Uuid::from_u128(1);
const SECOND: Uuid = Uuid::from_u128(2);
const OTHER: Uuid = Uuid::from_u128(3);

fn relay(
    capacity: usize,
    ready: bool,
) -> (
    Unimock,
    broadcast::Sender<InboundEvent>,
    watch::Sender<bool>,
) {
    let (events, inbound) = broadcast::channel(capacity);
    let (ready, readiness) = watch::channel(ready);
    let relay = Unimock::new((
        LiveRelayMock::subscribe
            .some_call(matching!())
            .returns(inbound),
        LiveRelayMock::readiness
            .some_call(matching!())
            .returns(readiness),
    ));
    (relay, events, ready)
}

fn was_woken(wake: &mut watch::Receiver<()>) -> bool {
    matches!(wake.changed().now_or_never(), Some(Ok(())))
}

#[tokio::test]
async fn wakes_only_the_sandbox_in_the_notice_and_ends_on_relay_close() {
    let wakes = Arc::new(RunnerWakes::default());
    let first_registration = wakes.register(FIRST);
    let mut first = first_registration.subscribe();
    let second_registration = wakes.register(SECOND);
    let mut second = second_registration.subscribe();
    let (relay, events, _ready) = relay(4, false);
    let mut dispatch = pin!(wakes.dispatch(&relay));
    assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
    events
        .send(InboundEvent::Relay(RelayMessage {
            replica: ReplicaId(OTHER),
            project: ProjectId(OTHER),
            events: Vec::new(),
            gap: false,
        }))
        .unwrap();
    assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
    assert_eq!(
        [was_woken(&mut first), was_woken(&mut second)],
        [false, false]
    );
    events
        .send(InboundEvent::RunnerCommand { sandbox: FIRST })
        .unwrap();
    assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
    assert_eq!(
        [was_woken(&mut first), was_woken(&mut second)],
        [true, false]
    );
    drop(events);
    assert_eq!(poll!(dispatch.as_mut()), Poll::Ready(()));
}

#[tokio::test]
async fn a_subscription_gap_or_lag_wakes_each_sandbox() {
    let wakes = Arc::new(RunnerWakes::default());
    let first_registration = wakes.register(FIRST);
    let mut first = first_registration.subscribe();
    let second_registration = wakes.register(SECOND);
    let mut second = second_registration.subscribe();
    let (relay, events, _ready) = relay(1, false);
    let mut dispatch = pin!(wakes.dispatch(&relay));
    assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
    events.send(InboundEvent::Gap).unwrap();
    assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
    assert_eq!(
        [was_woken(&mut first), was_woken(&mut second)],
        [true, true],
        "gap"
    );
    for _ in 0..2 {
        events
            .send(InboundEvent::RunnerCommand { sandbox: OTHER })
            .unwrap();
    }
    assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
    assert_eq!(
        [was_woken(&mut first), was_woken(&mut second)],
        [true, true],
        "lag"
    );
}

#[tokio::test]
async fn the_first_ready_value_wakes_each_sandbox_once() {
    for already_ready in [false, true] {
        let wakes = Arc::new(RunnerWakes::default());
        let first_registration = wakes.register(FIRST);
        let mut first = first_registration.subscribe();
        let second_registration = wakes.register(SECOND);
        let mut second = second_registration.subscribe();
        let (relay, _events, ready) = relay(4, already_ready);
        let mut dispatch = pin!(wakes.dispatch(&relay));
        assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
        assert_eq!(
            [was_woken(&mut first), was_woken(&mut second)],
            [already_ready; 2]
        );
        ready.send_replace(true);
        assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
        assert_eq!(
            [was_woken(&mut first), was_woken(&mut second)],
            [!already_ready; 2]
        );
        ready.send_replace(true);
        assert_eq!(poll!(dispatch.as_mut()), Poll::Pending);
        assert_eq!(
            [was_woken(&mut first), was_woken(&mut second)],
            [false, false]
        );
    }
}

#[test]
fn dropping_an_old_registration_keeps_the_replacement() {
    let wakes = Arc::new(RunnerWakes::default());
    let replacement = {
        let _old = wakes.register(FIRST);
        wakes.register(FIRST)
    };
    let mut wake = replacement.subscribe();
    wakes.wake(FIRST);
    assert_eq!([was_woken(&mut wake)], [true]);
}
