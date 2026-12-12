# mkc-live-pg

The Postgres relay for the Mokly Cloud live channel. Use it in a server that
composes a live hub and needs to exchange messages with other API replicas.
The adapter implements the contract in `mkc-live-interface`. `mkc-live` runs
the hub and uses the relay through that contract.

## Responsibilities

Receive committed project notices and runner command notices, and relay
client events between replicas over Postgres `LISTEN` and `NOTIFY`.

## What This Crate Does

`PostgresRelay::start` returns while the listener connects in the background.
It uses the API's database URL. The listener's one session subscribes to the
two live channels, `mkc_live_notice` and `mkc_live_relay`, and to
`mkc_runner_command`, whose payload is the ID of the sandbox record of a
committed runner command. The relay reports readiness after the listener
subscribes to the three channels for the first time. It delivers a runner
command notice as `InboundEvent::RunnerCommand` with the sandbox ID, and it
drops a payload that is not a UUID with the same warning as any other invalid
notification. The listener logs each failed connection attempt. If the relay
cannot parse the URL, it logs the error once and stays unavailable.

The sender opens a separate connection on the first tick with events. It
splits each tick into payloads and sends them in one transaction. Publishing
hands the tick to the sender without waiting for Postgres. The sender records
the projects of events that the relay drops and reports them in its next
successful transaction. One warning per tick with oversized events records
the project and serialized size of the largest dropped event.

The workers reconnect with a delay that starts at 500 milliseconds and
doubles up to 15 seconds. The sender drops incoming ticks during its reconnect
wait. Its first successful send logs the number of ticks lost during the
outage and resets its delay.

The subscription stays open when the listener loses its database connection.
The listener reports a gap after it reconnects and subscribes again. The hub
uses the gap to tell its sockets to read again.

## Quick Start

Create the relay on the Tokio runtime that serves the hub.

```rust
use std::sync::Arc;

use mkc_live_interface::relay::LiveRelay;
use mkc_live_pg::relay::PostgresRelay;

fn live_relay(database_url: &str) -> Arc<dyn LiveRelay> {
    Arc::new(PostgresRelay::start(database_url))
}
```

## Development

```sh
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test cargo test -p mkc-live-pg
cargo clippy -p mkc-live-pg --all-targets -- -D warnings
```

The integration tests migrate a scratch schema and use distinct project and
replica IDs because Postgres notification channels span the database.

### Key Code

- Creates `PostgresRelay` and owns the two connection tasks. [relay.rs](./src/relay.rs)
- Subscribes to the three channels and reports a gap after reconnecting. [listener.rs](./src/listener.rs)
- Sends all messages of one tick in one transaction and manages sender recovery. [sender.rs](./src/sender.rs)
- Gives each worker the same bounded reconnect delays. [backoff.rs](./src/backoff.rs)
- Records projects whose events the relay dropped. [pending_gaps.rs](./src/pending_gaps.rs)
- Splits and decodes notification payloads. [payload.rs](./src/payload.rs)

### Related Docs

- [Live channel](../../docs/protocol/cloud/live-channel.md)
- [Cloud architecture](../../docs/architecture/cloud.md#the-live-channel)
- [mkc-live-interface](../mkc-live-interface/README.md)
- [mkc-api](../mkc-api/README.md)
