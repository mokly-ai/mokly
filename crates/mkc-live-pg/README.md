# mkc-live-pg

The Postgres relay for the Mokly Cloud live channel. Use it in a server that
composes a live hub and needs to exchange messages with other API replicas.
The adapter implements the contract in `mkc-live-interface`. `mkc-live` runs
the hub and uses the relay through that contract.

## Responsibilities

Receive committed project notices and relay client events and presence updates
between replicas over Postgres `LISTEN` and `NOTIFY`.

## What This Crate Does

`PostgresRelay::start` returns while the listener connects in the background.
It uses the API's database URL. The relay reports readiness after the listener
subscribes to both live channels for the first time. The listener logs each
failed connection attempt. If the relay cannot parse the URL, it logs the
error once and stays unavailable.

The sender opens a separate connection on the first batch with updates. It
splits each batch into payloads and sends them in one transaction. Publishing
hands the tick to the sender without waiting for Postgres. The sender records
the projects of updates that the relay drops and reports them in its next
successful transaction. One warning per batch with oversized updates records
the project and serialized size of the largest dropped update.

When the send queue fills, the relay keeps departures and sends them after
the queued batch. On graceful shutdown, the relay stops taking updates,
then reports the result of the final publication after the earlier work.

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
- Subscribes to both channels and reports a gap after reconnecting. [listener.rs](./src/listener.rs)
- Sends all messages of one tick in one transaction and manages sender recovery. [sender.rs](./src/sender.rs)
- Orders queued ticks, retained departures and the final publication. [publications.rs](./src/publications.rs)
- Gives each worker the same bounded reconnect delays. [backoff.rs](./src/backoff.rs)
- Records projects whose updates the relay dropped. [pending_gaps.rs](./src/pending_gaps.rs)
- Splits and decodes notification payloads. [payload.rs](./src/payload.rs)

### Related Docs

- [Live channel](../../docs/protocol/cloud/live-channel.md)
- [Live presence](../../docs/protocol/cloud/live-presence.md)
- [Cloud architecture](../../docs/architecture/cloud.md#the-live-channel)
- [mkc-live-interface](../mkc-live-interface/README.md)
- [mkc-api](../mkc-api/README.md)
