//! The runner double's numbered outbox and the events it made during the test.

use std::collections::VecDeque;

use runner_protocol::codec::Message;
use runner_protocol::envelope::{EventEnvelope, EventHeader};
use runner_protocol::events::{BuiltinEvent, Event};
use runner_protocol::ids::StreamId;
use runner_protocol::wire::{Count, PositiveCount, Timestamp};
use runner_receiver::transport::Transport;

use crate::fixture::now;

/// Keep only unconfirmed envelopes in the outbox and retain a log of their payloads.
#[derive(Default)]
pub(super) struct Journal {
    outbox: VecDeque<EventEnvelope>,
    /// Each event made by the runner, in order and without retransmissions.
    pub(super) emitted: Vec<BuiltinEvent>,
    /// The highest position acknowledged by either replica.
    pub(super) confirmed: u64,
}

impl Journal {
    /// Return the position of the last event made by the runner, or zero.
    pub(super) fn last_event(&self) -> u64 {
        u64::try_from(self.emitted.len()).unwrap()
    }

    /// Apply a confirmation from a welcome or a confirm message.
    pub(super) fn confirm(&mut self, through: Count) {
        assert!(
            through.get() <= self.last_event(),
            "confirm for an unsaved event"
        );
        self.confirmed = self.confirmed.max(through.get());
        while self
            .outbox
            .front()
            .is_some_and(|event| event.header.event_number.get() <= self.confirmed)
        {
            self.outbox.pop_front();
        }
    }

    /// Send pending envelopes in order with their first number and payload.
    pub(super) async fn replay(&self, transport: &dyn Transport) {
        for event in &self.outbox {
            transport
                .send(&Message::Event(event.clone()))
                .await
                .unwrap();
        }
    }

    /// Save a new event before sending it on the wire.
    pub(super) async fn emit(
        &mut self,
        transport: &dyn Transport,
        stream: &StreamId,
        event: BuiltinEvent,
    ) {
        let number = PositiveCount::new(self.last_event() + 1).unwrap();
        self.emitted.push(event.clone());
        let envelope = EventEnvelope {
            header: EventHeader {
                stream_id: stream.clone(),
                event_number: number,
                occurred_at: event_time(),
            },
            event: Event::Builtin(event),
        };
        self.outbox.push_back(envelope.clone());
        transport.send(&Message::Event(envelope)).await.unwrap();
    }
}

/// Use the same fixed timestamp for the runner's envelopes and turn start.
pub(super) fn event_time() -> Timestamp {
    Timestamp::from_millis(now().timestamp_millis()).unwrap()
}
