# Mokly Connect Link

Status: No host speaks this protocol yet. In Mokly Cloud, [Milestone 7](../../plans/mokly-connect.md#milestone-7-codes-and-links-in-postgres) builds the exchange, and [Milestone 8](../../plans/mokly-connect.md#milestone-8-link-listener) builds the socket and its channels.

The link joins a machine to a host. The machine is a computer that holds a
checkout and runs [`mokly connect`](./mokly-connect.md). The host is a service
that issues connect codes and shows the screens and the agent sessions of the
machine to its readers. The machine dials out to the host, so it needs no
open port and no public address. To accept links, a host needs only this page
and the [agent-runner protocol](https://github.com/Firna-AI/agent-runner).

Decision: one public protocol for every host and every machine. A private
protocol of one hosted service was rejected, because Mokly never depends on a
hosted service.

## Sequence

1. The machine [exchanges](#exchange) a one-use connect code for a link token.
2. The machine opens a [WebSocket](#the-socket) with the link token.
3. The socket carries one HTTP/2 connection. The host is the HTTP/2 client.
   The machine is the HTTP/2 server.
4. The host opens streams on that connection: the runner channel, the status
   channel and the screen requests, as [Channels](#channels) says.
5. When a socket closes, the machine opens a new socket with the same link
   token. The machine makes no second exchange.

## Exchange

The machine sends `POST` to the endpoint, with its path and its query
unchanged. The request has `Content-Type: application/json` and no
`Authorization` header, because the code in the body is the credential. The
body is one JSON object with exactly these fields:

| Field          | Value                                                                  |
| -------------- | ---------------------------------------------------------------------- |
| `code`         | The connect code: 1 to 256 characters of `A-Z`, `a-z`, `0-9`, `-`, `_` |
| `linkVersion`  | The integer `1`                                                        |
| `moklyVersion` | The exact SemVer of the CLI, at most 255 UTF-8 bytes                   |
| `platform`     | `"linux"` or `"macos"`                                                 |
| `machineLabel` | 1 to 100 UTF-8 bytes with no control character                         |
| `checkoutId`   | The checkout identity: 16 lowercase hexadecimal characters             |
| `repository`   | `{host, owner, name}` of the checkout's remote                         |
| `configPath`   | The path from the repository root to the configuration                 |
| `branch`       | The branch, or `null` when detached or its name breaks the grammar     |
| `headSha`      | The commit of `HEAD`: 40 or 64 lowercase hexadecimal characters        |

`repository`, `configPath` and a non-null `branch` use the grammar of the
[upload manifest](./mokly-upload.md#upload-manifest). The
[connect command](./mokly-connect.md#checkout) says how the machine reads each
value. A host refuses a body with a missing, extra or invalid field.

A 200 answer is one JSON object with these fields. The machine ignores other
fields. It reads at most 64 KiB of a 200 answer, whitespace and unknown fields
included. A longer 200 answer is a refusal. Decision: one limit on the whole
answer, not a read with no limit, so that a long value cannot fill memory.

| Field        | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| `linkToken`  | The bearer token of the link, at most 512 bytes of `[A-Za-z0-9._~+/-]+=*` |
| `linkUrl`    | The absolute URL of the socket                                            |
| `hostOrigin` | The origin that the serve of the machine must admit                       |
| `viewerUrl`  | An absolute URL where a reader sees the screens of the checkout           |

`linkUrl` has the host name and the effective port of the endpoint. Its
scheme is `wss:` for an `https:` endpoint, and `ws:` for an `http:` endpoint.
Decision: the link token goes only to the origin of the endpoint, as the
[upload exchange](./mokly-upload-exchange.md#upload-exchange) keeps a
publishing token on its origin. `hostOrigin` is a scheme, a host and an
optional port, with no path. `viewerUrl` uses `https:`, or `http:` only on a
loopback host. A 200 answer that breaks these rules is a refusal.

The exchange follows no redirect. It times out after 30 seconds, the read of
the answer included. The machine retries after a timeout or no answer before
the status. A timeout while the machine reads a 200 answer is a refusal,
because the host has used the code. Every TLS connection of the machine, the
socket included, verifies certificates as the upload exchange does.

| Answer                                                       | Meaning                                | The machine           |
| ------------------------------------------------------------ | -------------------------------------- | --------------------- |
| 200                                                          | The host grants a link                 | Opens the socket      |
| A timeout while the machine reads a 200 answer               | The host has used the code             | Ends with a refusal   |
| 403                                                          | The checkout does not match the code   | Ends with a refusal   |
| 426                                                          | The host does not accept `linkVersion` | Ends and names update |
| 429 with a positive integer `Retry-After`                    | The rate window of the host is full    | Waits, then retries   |
| 500, 502, 503, 504, a timeout or no answer before the status | The host cannot answer now             | Retries after a delay |
| Any other status                                             | The host refuses the exchange          | Ends with a refusal   |

A checkout does not match its code when its `repository` or `configPath` names
another project of the host than the code, or when the host binds the code to a
branch and `branch` differs. A host refuses an unknown, used or expired code.
The refusal does not tell them apart. A code works for one 200 answer only. A
refused exchange does not use the code. A host sets the life of its codes. A
host can allow one link for each checkout, or for each slot that it defines. A
200 answer that replaces such a link closes it with code 4409.

## The Socket

The machine opens `linkUrl` with a WebSocket upgrade and the header
`Authorization: Bearer {linkToken}`. The URL holds no credential, because
URLs reach logs. The machine keeps the link token in memory only.

| Upgrade answer                 | Meaning                              | The machine           |
| ------------------------------ | ------------------------------------ | --------------------- |
| 101                            | The socket is open                   | Starts HTTP/2         |
| 401                            | The host no longer accepts the token | Ends the link         |
| Any other status, or no answer | The host cannot take the link now    | Retries after a delay |

Each WebSocket message is binary. It carries the next bytes of the HTTP/2
connection, in order. A side closes the socket with code 1003 when it gets a
text message, and with 1009 when a message passes the [limit](#limits).

The host sends a ping every 25 seconds. The machine answers each ping with a
pong. The host ignores a pong that answers none of its pings. A pong that
answers a ping also answers each older ping. The host closes a socket with code
4408 when no answer to its pings came for 60 seconds. The machine closes a
socket and opens a new one when no frame came from the host for 60 seconds.

| Close code | Sent when                                   | The machine |
| ---------- | ------------------------------------------- | ----------- |
| 1000       | The machine ends the link after its goodbye | Has ended   |
| 1001       | The host shuts down                         | Reconnects  |
| 1003       | A side got a text message                   | Reconnects  |
| 1009       | A side got a message above the limit        | Reconnects  |
| 4403       | The host ended the link                     | Ends        |
| 4408       | No answer to a ping came for 60 seconds     | Reconnects  |
| 4409       | A newer exchange replaced the link          | Ends        |

The machine reconnects after any other close and after a lost connection.
The host can give a close reason of at most 123 bytes with codes 4403 and 4409. The machine prints it with control characters escaped.

The first delay before a retry is 1 second. Each failed attempt doubles the
delay, up to 30 seconds. The machine waits a random time between half the
delay and the whole delay, so that many machines do not retry together. An
open socket sets the delay back to 1 second. After a 429 or 503 answer with
`Retry-After`, the machine waits at least that number of seconds.

## HTTP/2

Each socket starts a new HTTP/2 connection with prior knowledge and no TLS of
its own. When the link uses TLS, the TLS belongs to the socket. The host sends
the client connection preface first. The host sends `SETTINGS_ENABLE_PUSH` 0.
Both sides set the stream windows and the connection window to the
[limits](#limits). When a socket closes, every stream of its connection ends.
A reset stream cancels the request that it carries.

Decision: HTTP/2 inside one WebSocket. HTTP/2 gives streams, flow control for
each stream, and cancellation, so a screen request stays HTTP from end to end.
Yamux was rejected, because it adds a dependency and still needs HTTP on each
stream. A framing of our own was rejected, because it needs its own flow
control. Two sockets were rejected, because a machine then holds two links.

## Channels

The `:authority` of a stream alone selects its channel, not the method or the
path, so that no serve path is reserved. The `:scheme` is `http`. The machine
answers 421 to any other `:authority`. It answers 405 to `CONNECT` on every
channel, because a successful `CONNECT` turns an HTTP/2 stream into a tunnel.

| `:authority` | Request                            | Channel        |
| ------------ | ---------------------------------- | -------------- |
| `runner`     | `POST /`                           | Runner channel |
| `status`     | `GET /`                            | Status channel |
| `serve`      | Any method but `CONNECT`, any path | Screen request |

### Runner Channel

The runner channel is one long, full-duplex request. Its request body carries
runner commands, and its response body carries runner events. Both bodies
carry the byte stream of the stdio transport of the agent-runner protocol.
The machine answers 200 and keeps the response open. Each agent session is
one thread of the runner protocol on this channel. One link holds at most one
runner channel. The machine answers 409 to a second one. The host can open a
new runner channel when the earlier one ends while the socket stays open. The
runner of the machine waits until the host opens the channel. The runner
protocol sends again each event that the host did not confirm.

Decision: the runner protocol travels on the link unchanged. Screens inside
the runner protocol were rejected, because they change a shared protocol and
carry screens in JSON messages.

### Status Channel

The machine answers the status request with 200 and
`Content-Type: application/x-ndjson`. The body stays open while the socket is
open. Each line is one JSON object in UTF-8, ended by LF. One link holds at
most one status channel. The machine answers 409 to a second one. On each new
status channel, the machine first sends its current `serve` line and its
current `branch` line. The latest line of each type gives the current value of
that type. A host can miss values between two lines of a type. The second line
can repeat the value of the first. Decision: current values, not each change,
so that a slow host neither delays the machine nor grows its memory.

| Line                                                      | Meaning                                       |
| --------------------------------------------------------- | --------------------------------------------- |
| `{"type":"serve","state":"starting"}`                     | Serve is starting                             |
| `{"type":"serve","state":"ready","source":S,"version":V}` | Serve answers screen requests                 |
| `{"type":"serve","state":"stopped","retryInSeconds":N}`   | Serve stopped and starts again in `N` seconds |
| `{"type":"branch","branch":B}`                            | The branch `B`, or `null`, as in the exchange |
| `{"type":"goodbye"}`                                      | The machine ends the link                     |

`S` is `"checkout"` when the CLI of the checkout serves, and `"bundled"` when
`mokly connect` serves from its own binary. `V` is the SemVer of the serving
CLI, with the grammar of [`moklyVersion`](#exchange). `B` has the grammar of
the exchange field [`branch`](#exchange). The host ignores a line with an
unknown `type`, and it ignores an unknown field of a known line. It also ignores
a line whose `V` or `B` breaks its grammar. Decision: ignore, not refuse, so
that a machine and a host of different versions keep working.

No line follows the goodbye on a status channel. A status channel that opens
after the goodbye gets the current lines and then the goodbye. After the
goodbye, the machine closes the socket with code 1000.

### Screen Requests

The machine sends each screen request to its own serve only, on loopback. It
sets `Host` to the loopback address of serve. It removes `Cookie`,
`Authorization`, `Forwarded` and each header whose name starts with `Proxy-`.
It answers 405 to `CONNECT`, the extended `CONNECT` of WebSockets included.
It answers 503 while serve is not ready. Both bodies stream, so the event
stream of serve works. The answer of serve goes back unchanged. Decision:
these rules hold on the machine, so that no host can reach another address or
send a reader's credentials to serve.

## Limits

| Limit                                       | Value              |
| ------------------------------------------- | ------------------ |
| Concurrent streams that the machine accepts | 100                |
| Window of each stream, on each side         | 1 MiB              |
| Connection window, on each side             | 16 MiB             |
| Header list                                 | 64 KiB             |
| One WebSocket message                       | 1 MiB              |
| One status line, LF included                | 4 KiB              |
| One runner message                          | The runner's limit |

Decision: a window for each stream, so that a slow reader slows only its own
stream. The connection window holds 16 stream windows, so up to 15 stalled
streams do not stop the other streams of the link. The connection window
bounds the unread data of one link in each direction. Equal windows were
rejected, because one stalled stream then stops all other streams. A 100 MiB
window was rejected for its memory on a host that holds many links.

## Versions

This page is `linkVersion` 1. A host that does not accept the version of an
exchange answers 426, and no link opens. The machine then prints the command
that installs the newest CLI. A change that an earlier machine or host cannot
read takes a new `linkVersion`. A new status line type needs no new version,
because the reader ignores it. A new answer field needs no new version only
when the 200 answer stays within 64 KiB.
