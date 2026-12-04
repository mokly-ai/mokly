# mkc-live

The replica-local hub for the Mokly Cloud live channel. The API uses this
crate to register authorized project sockets and connect them to a relay.

## Responsibilities

- Deliver notices and client events to the sockets of their project.
- Coalesce and publish client events on the live channel tick.
- Keep project presence in memory and expire connections that stop sending heartbeats.
- Enforce message limits on input and on the events sent to peers.
- Signal resync after a relay gap or an outbound queue overflow.
- Close registered sockets when the replica shuts down.

## What This Crate Does

`ReplicaHub` starts a tick task and subscribes to a `LiveRelay`. The API
registers each socket for its project and account. It passes client text to
the connection handle and reads the handle for messages and close codes.
Each socket gets a random connection ID. The hub sends its initial presence
list and later changes, and sends a fresh list after each resync. Dropping
the handle removes the connection.

`LiveHub::shutdown` closes the sockets and starts the final relay publication.
The caller can wait for its completion within its shutdown limit.

The `test-support` feature provides `MemoryRelay`. Share one relay across
test hubs to pass client events and inject notices or gaps.

## Quick Start

Start a hub inside a Tokio runtime with time enabled. Pass the registered
client event kinds and set the capacity of each outbound queue.

```rust
use std::num::NonZeroUsize;
use std::sync::Arc;

use mkc_live::connection::PRESENCE_EVENT_KINDS;
use mkc_live::hub::{LiveHub, ReplicaHub};
use mkc_live_interface::error::Result;
use mkc_live_interface::relay::{LiveRelay, ReplicaId};

fn start_hub(
    replica: ReplicaId,
    relay: Arc<dyn LiveRelay + Send + Sync>,
    capacity: NonZeroUsize,
) -> Result<Arc<dyn LiveHub>> {
    Ok(Arc::new(ReplicaHub::start(replica, relay, PRESENCE_EVENT_KINDS, capacity)?))
}
```

## Development

```sh
cargo test -p mkc-live
cargo clippy -p mkc-live --all-targets --all-features -- -D warnings
```

### Key Code

- Hub startup, socket registration and shutdown. [hub.rs](./src/hub.rs)
- Client text and outbound items for one socket. [connection.rs](./src/connection.rs)
- Participant state and expiry for one project. [project.rs](./src/project.rs)
- Routing and relay batches for the replica. [state.rs](./src/state.rs)
- The bounded outbound queue and overflow recovery. [outbound.rs](./src/outbound.rs)
- The relay that connects hubs in one process for tests. [memory.rs](./src/memory.rs)

### Related Docs

- [Live channel](../../docs/protocol/cloud/live-channel.md)
- [Live presence](../../docs/protocol/cloud/live-presence.md)
- [Cloud architecture](../../docs/architecture/cloud.md#the-live-channel)
- [mkc-live-interface](../mkc-live-interface/README.md)
