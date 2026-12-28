# Live Channel

Status: The kinds `thread` and `comment-thread` wait for Milestones 4 (`plans/threads.md#milestone-4-threads-in-the-store-and-the-api`) and 5 (`plans/threads.md#milestone-5-comment-threads-take-their-new-name`) of the threads plan. Until then, `thread` is the kind of comments.

The live channel pushes changes to the app. Each tab shares one WebSocket on
the API origin per project with active subscribers. A socket carries two
kinds of traffic. A notice tells the socket that a stored record of its
project changed. A notice carries no content. A client event comes from one
socket and goes to the other eligible sockets of its project.

Decision: one WebSocket, not long polling or Server-Sent Events, because the
channel must carry frequent client events as well as server messages.

## Route

`GET /v1/live/projects/{projectId}`, operation `openLiveChannel`, upgrades the
request to a WebSocket. The client opens it on the API origin with the `wss`
scheme. A successful upgrade answers 101 Switching Protocols. The route is an
operation of the [OpenAPI document](../../api/openapi.json), as
[Contract source](./rest-api.md#contract-source) requires of every route, and
it requires the session or a bearer.

## Authentication And Access

The upgrade authenticates with the `mkc_session` cookie of
[Sessions](./auth-sessions.md#sessions), or with a
[bearer](./auth-sessions.md#bearer-credentials). A browser socket cannot set
`Authorization`, so the desktop app sends its access token as a second
`Sec-WebSocket-Protocol` value, `mokly.bearer.{token}`, beside `mokly.live.v1`.
A client that uses an API key sends it the same way. The server answers with
`mokly.live.v1` only, so the token never comes back in the answer. No query
credential exists. Decision: the session cookie for the web app, not a
separate socket token, because the browser already sends it with each API
request, upgrades included. Decision: the bearer travels as a protocol value.
Rejected: a query credential, because it would reach access logs.

An upgrade with the cookie cannot carry a CSRF token, so its `Origin` must be
an admitted Origin of
[CSRF, Origins and Redirects](./auth-sessions.md#csrf-origins-and-redirects):
the app origin, or the desktop origin when the deployment admits the desktop
client. An upgrade with a bearer needs no admitted Origin, because the
browser never sends a bearer by itself.

Only a signed-in reader with [member access](./cloud-build-api.md#access) to the
project, or a project key of the project, gets a socket. The credential must
hold `projects:read`, as
[Route scopes](./scope-routes.md#projects) gives. For an anonymous reader, the
client keeps polling. A socket gets only the notices of the kinds its credential
can read, because a notice can name a record outside the reader's scopes.
A project key receives permitted notices and transport signals. Only sockets
with a member identity exchange [presence](./live-presence.md).
The server checks an upgrade in the order below.
The first failed check refuses it with the `rpc-error` envelope of
[REST transport](./rest-transport.md).

| Check                                                                                | Refusal                                                     |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| The request asks for a WebSocket upgrade, and `projectId` is a UUID                  | 400 `validation-failed`                                     |
| The request does not carry both the cookie and a bearer                              | 400 `validation-failed`                                     |
| An upgrade with the cookie has an admitted `Origin` header                           | 403 `csrf-rejected`                                         |
| The cookie or the bearer names an existing session, login or key that is not revoked | 401 `unauthenticated`                                       |
| The session has not reached its absolute or idle deadline, and the bearer is current | 401 `session-expired` for a session, `unauthenticated` else |
| The credential holds `projects:read`                                                 | 403 `scope-missing`                                         |
| The reader has member access to the project, or the project key belongs to it        | 404 `not-found`                                             |
| The live channel has become ready                                                    | 503 `operation-unavailable`                                 |

Each refusal uses a reason of the
[REST catalogue](./rest-api.md#reason-catalogue), so the channel adds no reason.
A credential that is present fails as on a project read. A missing credential
fails as on every operation that requires the session. Without access to the
project, the upgrade fails as the member-only build reads do, so it does not
tell an unknown project from an inaccessible one. The operation's `x-reasons`
lists these reasons and `internal-error`. A page cannot see the status of a
refused upgrade. See [Shutdown and reconnect](#shutdown-and-reconnect) for
how the client retries.

## Access Checks

Elsewhere in the API, a removed member or a signed-out session loses access
on its next request. A socket is one long request, so every 30 seconds the
server checks again the credential and the socket's access to the project. A
socket loses access when one of these is true:

- The credential that opened it no longer authenticates, for example after a
  sign-out, a session rotation, a revoke or an expiry. An access token
  expires after one hour, so the desktop app then opens a new socket with its
  next access token.
- Its reader no longer has member access to the project.

The server then closes the socket with code 4403. The upgrade and periodic
checks record no session activity. Socket traffic leaves the idle deadline
unchanged.

## Keepalive

The server sends a WebSocket ping frame on each socket every 25 seconds.
A browser answers each ping with a pong on its own, so the client sends no
keepalive message. The server closes a socket that has sent no pong for 60
seconds with code 4408. Ping and pong frames are control frames, not messages.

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
kind, such as a [live presence](./live-presence.md) event.

The client ignores a server message with an unknown `type`. The server ignores
a client message that is not a JSON object with a known `type`.
Decision: an unknown message is ignored, not refused, so that a client and a
server of different versions keep working during a rollout.

## Notices

A notice carries the `kind` of the changed record, its `id` and a `sequence`,
but none of its content. The client reads the change through the REST read of
that kind, so each read keeps its own access rule. A shared notice format
lets every writer of a record send the same notice.

A qualifying write sends its notice only after commit, whichever writer makes
the change. A rolled-back write sends no notice. The server delivers the
notice to the allowed sockets of its project, or sends a later [resync](#resync).
The `id` is a UUID string. The `sequence` is an integer. Each kind has one
required read scope and a protocol page that defines its writes, `id`,
`sequence` and reads.

| Kinds                                          | Scope               | Protocol page                                                        |
| ---------------------------------------------- | ------------------- | -------------------------------------------------------------------- |
| `build`, `build-log`                           | `builds:read`       | [Cloud build API](./cloud-build-api.md#live-notices)                 |
| `agent-branch`, `agent-session`, `agent-event` | `agents:read`       | [Agent sessions notices](./agent-sessions-notices.md)                |
| `thread`                                       | `agents:read`       | [Threads](./threads.md#live-notices)                                 |
| `connect-link`                                 | `projects:read`     | [Connected machines](./connected-machines-routes.md#notices)         |
| `view-sandbox`                                 | `publications:read` | [View sandboxes](./view-sandboxes.md#live-notices)                   |
| `comment-thread`                               | `reviews:read`      | [Screen comments notices](./screen-comments-notices.md#live-notices) |

A browser session holds every scope and receives all known notice kinds.

Only the writes that the doc of a kind names send its notices. The read of a
kind can take a field from another record. Unless the doc of the kind names
the write to that record, a reader sees the change only on its next read. The
doc of each kind lists these fields. Decision: such a field waits for the next
read. A notice from each write to the other record was rejected, because one
such write can change the reads of many records.

While the client has no open socket, it polls each kind that the app shows by
the poll rule of that kind.

## Client Events

A client event comes from one socket. The server sends it to other eligible
sockets of its project on a best-effort basis. A client event kind can name a
coalesce key. The server collects client events in ticks of 50 ms. In each
tick, it keeps only the last event of each socket and coalesce key, and every
event of a kind without a key. At the end of the tick, delivery of the kept
events starts. The socket that sent an event gets no copy. The server stores
no client event, so a socket that is not open when a tick goes out never
gets the events of that tick.

The server sends `resync` to a project's sockets when it learns the relay
dropped an event of that project. Live channel client events
(`docs/protocol/cloud/live-channel-client-events.md#client-events`) holds the
relay rules for client events. Live relay (`docs/protocol/cloud/live-relay.md`)
holds how the replicas relay notices and presence.

## Resync

An open socket gets each allowed notice of its project, or a later `resync`
when it can have missed one. On `resync`, the client reads again each kind
that the app shows. The cases below send `resync`.

A server that can have lost notices or relayed events sends `resync` to each
socket that it serves. The client also reads again each time
its socket opens, the first open included, because a change can commit
between its last read and the open.

The server keeps a queue of at most 256 messages for each socket. When the
queue of a socket is full, the server drops its messages and sends it
`resync`. Decision: a bounded queue for each socket. An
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
more than 120 messages a second loses the extra messages.

## Shutdown And Reconnect

On shutdown, the server closes each of its sockets with code 1001 before it
stops, so that their readers reconnect at once.

The app opens a socket only for a project with member access and an active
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
| 1001 | The server shuts down                     |
| 1009 | A client message holds more than 4 KiB    |
| 4403 | A check finds that the socket lost access |
| 4408 | No pong came for 60 seconds               |

Codes 4403 and 4408 follow the HTTP statuses 403 and 408.

Related: [REST API](./rest-api.md),
[Authentication and sessions](./auth-sessions.md) and
[Cloud build API](./cloud-build-api.md).
