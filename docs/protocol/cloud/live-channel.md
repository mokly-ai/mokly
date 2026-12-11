# Live Channel

Status: The upgrade takes only the session cookie and checks no scope. [Milestone 3 of the OAuth login plan](../../../plans/oauth-login.md#milestone-3-scopes-at-the-check-point) adds the scope check, and [Milestone 6](../../../plans/oauth-login.md#milestone-6-bearer-on-the-live-channel-and-cors) adds the bearer protocol value.

The live channel pushes changes to the app. Each tab shares one WebSocket on
the API origin per project with active subscribers. A socket carries two
kinds of traffic. A notice tells the socket that a stored record of its
project changed. A notice carries no content. A client event comes from one
socket and goes to the other sockets of its project. Postgres stays the
record of every stored change.

Decision: one WebSocket, not long polling or Server-Sent Events, because the
channel must carry frequent client events as well as server messages.
Decision: each API replica serves its own sockets, and Postgres relays
between the replicas. A separate real-time service was rejected, because the
system stays in Rust, Postgres and Kubernetes.

## Route

`GET /v1/live/projects/{projectId}`, operation `openLiveChannel`, upgrades the
request to a WebSocket. The client opens it on the API origin with the `wss`
scheme. A successful upgrade answers 101 Switching Protocols. The route is an
operation of the [OpenAPI document](../../api/openapi.json), as
[Contract source](./rest-api.md#contract-source) requires of every route, and
it requires the session or a bearer. The `/v1/live/` prefix keeps every socket under one
path, so the deployment can give sockets a longer idle timeout than requests.

## Authentication And Access

The upgrade authenticates with the `mkc_session` cookie of
[Sessions](./auth-sessions.md#sessions), or with the bearer of the desktop
app. A browser socket cannot set `Authorization`, so the desktop app sends its
access token as a second `Sec-WebSocket-Protocol` value,
`mokly.bearer.{token}`, beside `mokly.live.v1`. The server answers with
`mokly.live.v1` only, so the token never comes back in the answer. No query
credential exists. Decision: the session cookie for the web app, not a
separate socket token, because the browser already sends it with each API
request, upgrades included. Decision: the bearer travels as a protocol value.
Rejected: a query credential, because it would reach access logs.

An upgrade with the cookie cannot carry a CSRF token, so its `Origin` must be
an admitted Origin of
[CSRF, Origins and Redirects](./auth-sessions.md#csrf-origins-and-redirects):
the app origin, or the desktop origin when `MKC_DESKTOP_CLIENT` is `true`. An
upgrade with a bearer needs no admitted Origin, because the browser never
sends a bearer by itself.

Only a signed-in reader with [member access](./cloud-build-api.md#access) to the
project, or a project key of the project, gets a socket. The credential must
hold `projects:read`, as
[Route scopes](./scope-routes.md#projects) gives. For an anonymous reader, the
client opens no socket and keeps polling. Decision: members only, because a
notice can name a member-only record, such as a build, and each client event
reaches the other readers. The server checks an upgrade in the order below.
The first failed check refuses it with the `rpc-error` envelope of
[REST transport](./rest-transport.md).

| Check                                                                                | Refusal                                                     |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| The request asks for a WebSocket upgrade, and `projectId` is a UUID                  | 400 `validation-failed`                                     |
| The request does not carry both the cookie and a bearer                              | 400 `validation-failed`                                     |
| An upgrade with the cookie has an admitted `Origin` header                           | 403 `csrf-rejected`                                         |
| The cookie or the bearer names an existing session or login that is not revoked      | 401 `unauthenticated`                                       |
| The session has not reached its absolute or idle deadline, and the bearer is current | 401 `session-expired` for a session, `unauthenticated` else |
| The credential holds `projects:read`                                                 | 403 `scope-missing`                                         |
| The reader has member access to the project, or the project key belongs to it        | 404 `not-found`                                             |
| The replica's relay has subscribed at least once                                     | 503 `operation-unavailable`                                 |

REST continues to serve while the relay waits for its first subscription. Each
refusal uses a reason of the
[REST catalogue](./rest-api.md#reason-catalogue), so the channel adds no reason.
A credential that is present fails as on a project read. A missing credential
fails as on every operation that requires the session. Without member access, the upgrade
fails as the member-only build reads do, so it does not tell an unknown project
from an inaccessible one. The operation's `x-reasons` lists these reasons and
`internal-error`. A page cannot see the status of a refused upgrade. See
[Shutdown and reconnect](#shutdown-and-reconnect) for how the client retries.

## Access Checks

Elsewhere in the API, a removed member or a signed-out session loses access
on its next request. A socket is one long request, so every 30 seconds the
server checks again the credential and the member access of each socket. A
socket loses access when one of these is true:

- The credential that opened it no longer authenticates, for example after a
  sign-out, a session rotation, a revoke or an expiry. An access token
  expires after one hour, so the desktop app then opens a new socket with its
  next access token.
- Its reader no longer has member access to the project.

The server then closes the socket with code 4403. The upgrade and periodic
checks record no session activity. Socket traffic leaves the idle deadline
unchanged. A check that cannot read the database keeps the socket open. The
next check runs 30 seconds later.

## Keepalive

The server sends a WebSocket ping frame on each socket every 25 seconds,
because Cloudflare closes a WebSocket after 100 idle seconds. A browser
answers each ping with a pong on its own, so the client sends no keepalive
message. The server closes a socket that has sent no pong for 60 seconds with
code 4408. Ping and pong frames are control frames, not messages.

## Messages

Every message is one JSON object with a string `type`, in a text frame. A
later kind of message joins as a new `type`, so it needs no new route. The
message types are component schemas of the OpenAPI document, generated from
the Rust types, so the TypeScript types that the app generates from the
document include them.

The server sends these messages:

| `type`              | Fields                   | Meaning                                                |
| ------------------- | ------------------------ | ------------------------------------------------------ |
| `notice`            | `kind`, `id`, `sequence` | A stored record of the project changed                 |
| `resync`            | None                     | Messages can have been lost, so read again             |
| A client event kind | The fields of that kind  | A client event from another socket of the same project |

The client sends only client events. The `type` of a client event is its
kind. Later plans add client event kinds.

The client ignores a server message with an unknown `type`. The server ignores
a client message that is not a JSON object with a known `type`, and it logs one
warning for that socket. Decision: an unknown message is ignored, not
refused, so that a client and a server of different versions keep working
during a rollout.

## Notices

A notice carries the `kind` of the changed record, its `id` and a `sequence`,
but none of its content. The client reads the change through the REST read of
that kind, so each read keeps its own access rule. Decision: notices without
content. Content on the socket, sent by the code of each writer, was rejected,
because the server would then need an access rule for each kind, and a writer
could forget its notice.

A trigger on each table that has a notice kind calls the SQL function
`mkc_live_notice(project, kind, id, sequence)` inside the write transaction.
Every trigger calls this one function, so the shape of a notice lives in one
place. The function notifies on the Postgres channel `mkc_live_notice` with
the project, the kind, the ID and the sequence. Because a trigger sends the
notice, every writer of the table notifies. Because Postgres delivers a
notification only after its transaction commits, a rolled-back write sends no
notice.

Each replica listens on `mkc_live_notice` and sends each notice to every
socket of its project, or a later `resync`, as [Resync](#resync) says. `id` is a UUID string, and `sequence` is an integer.
The protocol doc of each kind defines the writes that send it, its `id`, its
`sequence` and the reads that follow it:

- `build` and `build-log`: [Cloud build API](./cloud-build-api.md#live-notices).
- `connect-link`: [Connected machines](./connected-machines.md#notices).

Only the writes that the doc of a kind names send its notices. The read of a
kind can take a field from another record. Unless the doc of the kind names
the write to that record, a reader sees the change only on its next read. The
doc of each kind lists these fields. Decision: such a field waits for the next
read. A notice from each write to the other record was rejected, because one
such write can change the reads of many records.

While the client has no open socket, as for a reader without member access,
it polls each kind that the app shows by the poll rule of that kind.

## Client Events

[Live channel client events](./live-channel-client-events.md) defines how a
client event reaches the other sockets of its project, the relay between the
replicas, and the gap marks of dropped events.

## Resync

An open socket gets every notice of its project, or a later `resync` when it
can have missed one. On `resync`, the client reads again each kind that the
app shows. The cases below send `resync`.

A replica that loses its subscription to the two channels can miss notices
and relay messages until it subscribes again. After it subscribes again, it
sends `resync` to each of its sockets. The client also reads again each time
its socket opens, the first open included, because a change can commit
between its last read and the open.

A replica sends `resync` to the sockets of a project after it receives a
relay gap mark for that project.

The server keeps a queue of at most 256 messages for each socket. When the
queue of a socket is full, the server drops its messages and sends it
`resync`. When the relay receiver of a replica falls behind, the replica sends
`resync` to each of its sockets. Decision: a bounded queue for each socket. An
unbounded queue, or a hub that waits for a slow socket, was rejected, because
one slow reader could then hold unbounded memory or delay the other sockets.

A second read restores notices, because each notice names a stored record. It
does not restore client events, because the server stores none. The server
does not send again a client event that a socket lost. A client event kind
whose readers must recover lost events defines its own answer to `resync`.

## Limits

A client message holds at most 4 KiB, or 4,096 bytes. The same limit applies
to the event as the server writes it for delivery. The server closes the
socket with code 1009 if either size exceeds the limit. A socket that sends
more than 120 messages a second loses the extra messages, and the server
logs one warning for that socket.

## Shutdown And Reconnect

On SIGTERM, a replica closes each of its sockets with code 1001 before it
stops, so that their readers reconnect to another replica at once.

The client opens a socket only for a project with member access and an active
subscriber. See [build cards](./viewer-builds.md) for how the app infers
member access. An active subscriber requests notice kinds or registers a
callback. The client closes the socket when the last active subscriber leaves,
or after 30 seconds with the tab hidden and no active subscriber requesting
background delivery. It reopens the socket when the tab becomes visible again
and active subscribers remain. The reopen triggers [resync](#resync).

After a failed open or an unexpected close, the client retries while the tab is
visible or an active subscriber requests background delivery. An open fails when
it ends before the socket opens. The first wait is 0.5 seconds. Each later wait
doubles, up to 15 seconds, and each wait has a random jitter. The wait goes back
to 0.5 seconds after a socket opens. After a 4403 close or five failed opens in
a row, and until a socket opens, each open also waits for a successful REST
read, sent after the last failure. Such a read is a GET of the project by its
ID, or of a record under it, such as a build. It permits one more try after the
wait. It does not show the relay's state, or member access on a public project.
Decision: a refused socket waits for a REST read, because the page cannot see
why an upgrade failed, and a reader whose reads fail cannot get a socket either.
Rejected: one reopen after 4403, because a reader whose access comes back gets
no live updates until the view mounts again. Rejected: a longer cap after many
failures, because the client still asks the server while no try can succeed.

## Close Codes

| Code | Sent when                                 |
| ---- | ----------------------------------------- |
| 1001 | The replica shuts down                    |
| 1009 | A client message holds more than 4 KiB    |
| 4403 | A check finds that the socket lost access |
| 4408 | No pong came for 60 seconds               |

Codes 4403 and 4408 follow the HTTP statuses 403 and 408.

Related: [REST API](./rest-api.md),
[Authentication and sessions](./auth-sessions.md) and
[Cloud build API](./cloud-build-api.md).
