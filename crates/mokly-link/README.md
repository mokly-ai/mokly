# mokly-link

`mokly-link` connects a machine to a host over one WebSocket. The
`mokly connect` command uses the machine role. A host service uses the host
role to open runner, status, and screen channels.

## Responsibilities

- Encode and validate exchange documents and status lines.
- Carry ordered HTTP/2 bytes over binary WebSocket messages.
- Open and route the runner, status, and screen channels.
- Apply the socket timers and report how each link ends.

## What This Crate Does

The machine opens the WebSocket with its link token. A secure socket uses
rustls with operating system certificates and bundled Mozilla roots. The host
supplies its accepted WebSocket through the `Socket` trait. The machine then
serves HTTP/2 requests on that socket.

Use `ExchangeEndpoint::new` before sending the connect code. It accepts
absolute HTTPS URLs and HTTP URLs on loopback. It rejects user information
and fragments. Pass that endpoint to `ExchangeAnswer::parse` to obtain the
validated dial target. The target binds the link token to the exchange
origin.

`ExchangeAnswer::parse` checks `hostOrigin` with the host origin rule of
`mokly-model`, which Serve's `--host-origin` option also uses. So the machine
accepts only a `hostOrigin` that its serve admits. The parser refuses a
missing or invalid value with `AnswerError::HostOrigin`. `AcceptedExchange`
gives the serialized origin as a `HostOrigin`, such as `https://app.example`
for `HTTPS://App.Example:443`. A host that writes an `ExchangeAnswer` gives
`hostOrigin` as a `HostOrigin` too, and it serializes as a plain JSON string.

Each HTTP/2 stream has a 1 MiB window. Each connection has a 16 MiB window.
The request authority selects the channel. The machine returns 405 to CONNECT
on every channel, including extended CONNECT.

A host socket yields each pong with its payload. A pong renews the host
deadline only when it answers an outstanding ping. A reply to a newer ping
also answers the older pings.

A local close uses the heartbeat deadline that applies when the close
starts. The machine includes the status drain in that deadline. If the
socket cannot flush the close, the link ends with
`LinkEnd::Lost(Lost::CloseTimeout { code })`. The code identifies the close
this side attempted.

After the host flushes its close, it reads the socket until the close frame of
the machine, the end of the stream, or the same deadline. Only then does it
drop the socket and end the link with `LinkEnd::Closed`. So a machine that does
not answer can hold a closed link for up to 60 seconds. The host streams stay
open in that time. The wait keeps a reset, which unread input causes, from
dropping the close frame. The machine ends as soon as its close is flushed.

Use `wire::CliVersion::new` to construct the CLI version of an exchange
request or a ready status line. It checks the `moklyVersion` rule of
`mokly-model`, which the upload manifest also uses. The version serializes as
a string.
Use `wire::Branch::new` to check a Git branch for the exchange and status
lines. The connect command must warn and send `null` when this check fails.

A host parses an exchange body with `ExchangeRequest::parse`. It reads
`linkVersion` before the other fields. It returns
`RequestError::UnsupportedVersion` for a positive version other than 1,
whatever the other fields hold, and the host answers that with 426. Each other
`RequestError` is a body that the host refuses.

The host reads a status channel through `StatusLines`. As a stream, it gives
the usable lines. `StatusLines::read` also gives a `wire::status::UnusableLine`
for each line that the host ignores: `TooLarge` above 4 KiB, `Malformed` when
the line is not one JSON object, and `InvalidField` when a field breaks its
rule. A line of an unknown type passes in silence. The crate writes no log for
an unusable line, because a machine controls how many it sends. The host
decides how to report them.

The dial has no timeout. The caller sets its deadline. A runner channel can
reopen when its response ends. After a reset, an immediate reopen can return
409 while the machine processes the reset. A refused upgrade gives
`DialError::Unavailable` with the wait of `machine::retry_after`. That
function reads `Retry-After` of a 429 or 503 answer only, and the exchange
client of the connect command uses it too.

## Quick Start

Run the machine role with the accepted exchange answer and the command's
channel handler. Keep copies of the status board and close trigger in the
command. A normal close supplies any missing goodbye and drains status
before sending close 1000. The goodbye is the final line on each status
channel. A channel that opens after publication gets the current serve and
branch lines first.

```rust
use std::sync::Arc;

use mokly_link::machine::{DialError, LinkCloser, LinkMachine, Machine, MachineHandler, StatusBoard};
use mokly_link::socket::LinkEnd;
use mokly_link::wire::exchange::AcceptedExchange;

async fn run_machine(
    answer: &AcceptedExchange,
    handler: Arc<dyn MachineHandler>,
    status: StatusBoard,
    closer: LinkCloser,
) -> Result<LinkEnd, DialError> {
    let machine: &dyn Machine = &LinkMachine;
    let socket = machine.dial(&answer.target).await?;
    Ok(machine.serve(socket, handler, status, closer).await)
}
```

Pass an accepted WebSocket to the host role. Keep `ended` for the life of
the link. Drop it to end the link. Count the unusable status lines, and do
not log each one.

```rust
use mokly_link::host::{Host, LinkHost};
use mokly_link::socket::{LinkEnd, Socket};

async fn run_host(
    socket: Box<dyn Socket>,
) -> Result<LinkEnd, Box<dyn std::error::Error + Send + Sync>> {
    let host: &dyn Host = &LinkHost;
    let connection = host.connect(socket).await?;
    let mut lines = connection.link.open_status().await?;
    let mut unusable = 0_u64;
    while let Some(read) = lines.read().await {
        match read {
            Ok(line) => tracing::debug!(?line, "machine status"),
            Err(_) => unusable += 1,
        }
    }
    tracing::debug!(unusable, "machine status channel ended");
    Ok(connection.ended.await)
}
```

## Development

```bash
cargo nextest run -p mokly-link
cargo clippy -p mokly-link --all-targets -- -D warnings
cargo fmt --all -- --check
cargo xtask rust-file-length-lint
```

Use the `mock` feature to mock the machine and host traits in caller tests.
The crate's integration tests enable `test-roots` to add short-lived test
authorities through `LinkMachine::with_test_roots`. The tests use the same
platform certificate and hostname checks as a normal dial.

### Key Code

- [Exchange types](./src/wire/exchange/mod.rs) validate the credentials and the exchange documents.
- [Status lines](./src/wire/status.rs) define the NDJSON messages.
- [Socket boundary](./src/socket/mod.rs) defines the adapter contract and close results.
- [Machine interface](./src/machine/mod.rs) starts the socket and serves the channels.
- [Retry-After rule](./src/machine/retry.rs) gives the wait of a 429 or 503 answer to the machine.
- [Host interface](./src/host/mod.rs) opens channels on an accepted socket.
- [Status reader](./src/host/status.rs) reads status lines and gives the reason for each unusable line.
- [Channel types](./src/channel.rs) carry streaming HTTP bodies and runner bytes.

### Related Docs

- [Mokly Connect Link](../../docs/protocol/mokly-connect-link.md)
- [Mokly Connect Link Closes And Retries](../../docs/protocol/mokly-connect-link-closes.md)
- [Mokly Connect](../../docs/protocol/mokly-connect.md)
