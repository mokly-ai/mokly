# mkc-live-interface

Message types and the relay contract for the Mokly Cloud live channel.
The hub and relay adapters use this crate to exchange events between replicas.

## Responsibilities

- Define the JSON messages that project sockets send and receive.
- Pass each tick to the relay as one batch.
- Deliver project notices, client events, presence updates, runner command notices and
  subscription gaps to subscribers.

## What This Crate Does

`ClientEvent` carries a kind and its fields in one JSON object. `ServerMessage`
carries notices, presence lists and changes, or events from other sockets.
The hub adds a connection ID to each delivered presence event. The
`openapi` feature exposes schemas for the socket message types.

`LiveRelay` accepts batches grouped by project. Its subscription delivers
notices, relayed events, runner command notices and gaps as they occur. Its
readiness signal becomes true after the first subscription. A relay message
can mark lost events for its project. It can also carry participant heartbeats,
departures and requests to sync presence. `LiveRelay::shutdown` closes
publication for the replica and reports completion after the final departures.
`InboundEvent::RunnerCommand` names the sandbox record whose runner has a
new committed command. Live sockets do not receive it.

## Quick Start

Turn a relay notice into the text of a socket message.

```rust
use mkc_live_interface::messages::{ServerMessage, ServerSignal};
use mkc_live_interface::relay::ProjectNotice;

fn notice_text(inbound: ProjectNotice) -> serde_json::Result<String> {
    serde_json::to_string(&ServerMessage::Signal(ServerSignal::Notice(inbound.notice)))
}
```

## Development

```sh
cargo test -p mkc-live-interface --features openapi
cargo clippy -p mkc-live-interface --all-targets --all-features -- -D warnings
```

### Key Code

- The socket message envelopes and their schemas. [messages.rs](./src/messages.rs)
- Participant and presence event fields. [presence.rs](./src/presence.rs)
- The shared entry-path rules and presence length limit. [presence_path.rs](./src/presence_path.rs)
- `LiveRelay` and the batches and events it exchanges. [relay.rs](./src/relay.rs)
- The errors shared by the hub and relay. [error.rs](./src/error.rs)

### Related Docs

- [Live channel](../../docs/protocol/cloud/live-channel.md)
- [Live presence](../../docs/protocol/cloud/live-presence.md)
- [Cloud architecture](../../docs/architecture/cloud-public-components.md) — the API origin, which serves the live channel.
- mkc-live (`crates/mkc-live/README.md`)
