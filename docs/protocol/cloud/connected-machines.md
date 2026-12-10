# Connected Machines

Mokly Cloud is a host of the public [connect link](../mokly-connect-link.md).
A branch sandbox is the E2B sandbox that holds the checkout of one branch for
the agents panel. Each branch sandbox runs [`mokly connect`](../mokly-connect.md)
and holds one link to the API. The link carries the runner protocol of every
agent session of the branch, and the screen requests to the serve of the
sandbox. Only Mokly's own branch sandboxes connect. No route lets a member
create a code.

Decision: Mokly's own sandboxes also run `mokly connect`, so that the screens
have one path in every place. Connect for members' machines only was
rejected, because the screens then have two paths.

[Connected machines: retention and limits](./connected-machines-limits.md)
owns the retention of the connect records and the cap on the link sockets.

## Codes

The API creates one connect code for each start of a branch sandbox. A code
is 128 random bits in URL-safe base64 with no padding. The API stores only
its SHA-256. A code belongs to one sandbox record, its project and its
branch. It expires 10 minutes after the API creates it. A code of a sandbox
record that ended counts as unknown.

The sandbox gets the code in `MOKLY_CONNECT_CODE`, the exchange URL on the
API origin in `MOKLY_ENDPOINT`, and the sandbox ID as `--name`. Each start of
a sandbox makes a new machine ID, so each start has a new checkout identity.

## Exchange

`POST /v1/connect/exchange` is the exchange of the connect link. It reads no
session and needs no CSRF token, because the caller is a command-line
program and the code is the credential. The API checks an exchange in the
order below. The first check that fails answers with the `rpc-error`
envelope of [REST transport](./rest-transport.md), and no link opens.

| Check                                                                         | Refusal                           |
| ----------------------------------------------------------------------------- | --------------------------------- |
| The body is a JSON object, and its `linkVersion` is a positive integer        | 400 `validation-failed`           |
| A body of version 1 has the fields and grammar of the link exchange           | 400 `validation-failed`           |
| The rate window of the peer IP has room                                       | 429 `rate-limited`                |
| `linkVersion` is 1                                                            | 426 `connect-unsupported-version` |
| The code is known, unused and unexpired, and its sandbox record has not ended | 400 `connect-code-invalid`        |
| `repository` and `configPath` resolve to the project of the code              | 403 `permission-denied`           |
| `branch` equals the branch of the sandbox record                              | 403 `permission-denied`           |

The API reads `linkVersion` before the fields and the code, so that an earlier
CLI learns that it must update, also when its fields differ or its code is bad.

The rate window admits at most 20 attempts for each selected peer IP in 60
seconds, in a persistent fixed window, as for
[desktop grants](./auth-sessions.md#desktop-grants). An attempt uses admission
once it passes the body checks. The 429 answer carries a positive `Retry-After`
in seconds. [REST trusted proxies](./rest-proxies.md) select the peer IP.
Decision: the exchange gets a rate window, because the route is public and a
loop of exchanges stays under every count cap. Accepted risk: when E2B sends
many sandboxes through one address, sandbox starts wait for the window.

When every check passes, the API closes the earlier link of the sandbox with
close code 4409 and marks the code as used. It then answers 200 with a new
link token and these values:

- `linkUrl` is `/v1/connect/link` on the API origin, with the `wss` scheme.
- `hostOrigin` is the origin from which the app frames the screens of the
  sandbox.
- `viewerUrl` is the address of the branch of the sandbox in the app.

Decision: a new exchange replaces the earlier link of its sandbox, so that a
restarted `mokly connect` never leaves two links for one sandbox.

## Link Tokens

A link token is 256 random bits in URL-safe base64 with no padding. The API
stores only its SHA-256. A link token belongs to one sandbox record: its
project, its branch and the record. It works until that record ends or a
newer exchange replaces its link. A pause
of the sandbox keeps the token, because the resumed sandbox runs the same
`mokly connect` process with the token in its memory. Decision: the token
belongs to the sandbox, not to a member, because no member runs the command
in a Mokly sandbox. The agents panel checks the sender of each message.

## Link Upgrade

`GET /v1/connect/link` upgrades the request to the socket of the link. It
reads the link token from `Authorization: Bearer`. It reads no session and
needs no CSRF token. The API checks an upgrade in the order below.

| Check                                                                                                    | Refusal                     |
| -------------------------------------------------------------------------------------------------------- | --------------------------- |
| The request is a `GET` that asks for a WebSocket upgrade with a bearer token                             | 400 `validation-failed`     |
| The replica is not shutting down and has a free slot of its [cap](./connected-machines-limits.md#limits) | 503 `unavailable`           |
| The token names a current link, not replaced, whose sandbox record has not ended                         | 401 `connect-token-invalid` |

A successful upgrade answers 101. A new socket of a link closes the earlier
socket of that link. Decision: the stop and the cap are one admission step
that takes the shutdown wait before the 101, so each admitted socket closes
with 1001. So during shutdown or at the cap, a bad token gets 503.

## The Link's Own Check

Every 30 seconds, the replica that holds a socket checks that the sandbox
record of its link has not ended and that its project still exists. When a check fails, the API closes
the link with code 4403. Its close reason is `sandbox ended` or
`project deleted`. A check that cannot read the database keeps the link open. The next
check runs 30 seconds later.

The API sends a ping every 25 seconds and closes a socket with code 4408
after 60 seconds with no answer to its pings. On `SIGTERM`, a replica closes each of its
sockets with code 1001, so that each machine reconnects to another replica.

## Online State

The replica that accepts a socket marks its link online and names itself in
the link record. Each replica writes one heartbeat for itself every 30
seconds. Each heartbeat write creates the replica's row when it is missing. A
closed socket makes its link offline at once. A sweeper marks
offline each link whose replica has no heartbeat for 90 seconds. Decision:
one heartbeat for each replica, not for each link, so that the database
writes grow with the replicas, not with the links.

The link record keeps the latest serve state, the latest branch and the
goodbye of the status channel. The agents panel reads the record to show a
branch sandbox as starting, live or reconnecting, and to find a lost sandbox.

Offline alone never ends a link. A paused sandbox has no socket, and its
resume brings the same link back. The agents panel decides when a sandbox is
lost, under agents-panel decision 151 A, and ends its record. A link that
does not come back online after a resume counts as a lost sandbox. The sweeper
also ends each link whose sandbox record ended, online or offline, so that a
link with no socket also ends. Decision: the sweeper ends offline links,
because only the replica that holds a socket runs the link's own check.

## Notices

Writes of a link send [live notices](./live-channel.md#notices) of kind
`connect-link` to the live sockets of its project. The `id` of a notice is the
link ID.

The creation of a link sends a notice with `sequence` 0. A later write sends a
notice when it changes one of these values of the link:

- whether the link is online
- the replica that holds its socket
- the serve state, with its source, version and retry delay
- the branch of the checkout
- the goodbye
- the end
- the replacement by a new exchange

Each such write adds one to the `sequence` of the link. Its notice carries the
new `sequence`. Such a write sends one notice for each link that it changes,
also when it changes several of these values.

A write that changes none of these values sends no notice and keeps the
`sequence`. The time of the last online change is not one of these values. A
rolled-back write sends no notice and keeps the `sequence`. The deletion of a
link sends no notice.

The state of a link comes from the read of the current link of its sandbox.
The current link of a sandbox is its link that no exchange has replaced. The
read returns that link also when it is offline or ended. The read gives the
link ID, the creation time, whether the link is online, the time of the last
online change and the replica. It also gives the serve state, the branch of the
checkout, the time of the goodbye and the time of the end.

A notice names a link, but this read takes a sandbox. An exchange replaces the
earlier link of a sandbox and creates the new link in one transaction. So the
notice of the earlier link tells a reader of the sandbox that its current link
changed. The agents panel names the read that follows a notice.

## Turn Cap

Mokly stops a turn after 2 hours with a runner `stop` on the link, under
agents-panel decision 42 B. While the link is down, the `stop` waits for the
link. The expiry of the turn token ends the model requests of the turn.

## Replicas

The [session host](./catalogue-session-host.md) serves the screens of a
branch sandbox to the readers of the app. Each replica serves an internal route for screen requests on a port
that only pods reach. A network policy admits only the API and the catalogue
server to that port. A replica or the session host sends each screen request
to the replica that holds its link. A screen request carries only these parts
of the reader's request: the method, the path and query, the body without its
trailers, and the request fields that serve reads. These fields are
`Accept-Encoding`, `Content-Length`, `Content-Type`, `If-None-Match`, `Origin`
and `X-Mokly-Render-Token`.

Decision: an allow list of the fields that serve reads, not a list of removed
fields, so that no other field of a reader, such as a cookie or a credential,
reaches a sandbox. A list of removed fields was rejected, because a new
credential field passes until someone adds it to the list.

Runner commands of other replicas reach the replica that holds the link
through a Postgres notice. Each command of a turn waits in Postgres from the
transaction that takes it until the API stores the runner's end of its turn
or the sandbox record ends. A Postgres notice wakes the replica that holds the
link. That replica sends each waiting command once on the runner channel of the
link, and again on each new runner channel, with the same `commandId`. So a
command that the API takes while the link is down reaches the runner when the
link comes back.
A command that the API takes after it stored the runner's end of its turn
never acts: the API drops a `turn` or a `stop`, and the runner ignores the
other commands, as its protocol says of a turn that does not run.

Decision: commands wait in Postgres and a notice wakes the replica that holds
the link, rather than the commands inside the notice, because a notice holds
less than 8,000 bytes and is lost while the link is down.

A [diff read](./agent-sessions-diffs.md) goes to the replica that holds the
branch's current link. When the replica that takes the read holds the link, it
asks the runner itself. Else it posts the root and the path of the file to
`/links/{linkId}/diff` on the internal port of the replica that holds the
link. That replica sends `files.diff` with a new command ID on the open runner
channel of the link. It answers the runner's reply to that command ID. The
replica that takes the read waits at most 15 seconds for that answer, so that
the read answers inside the load balancer's limit of 30 seconds.

Decision: the read goes to the replica that holds the link, because the runner
sends its reply only on the connection of its command. A queued command with a
Postgres notice was rejected, because the reply then needs a second way back,
and a read must not wait for a link that is down.

The internal diff route takes any root and path, as the internal screen route
sends any request to serve. The REST diff read is the one place that checks
the reader.

## Deployment

The `/v1/connect/` prefix of the API origin goes to its own Service, whose
load balancer keeps a request open for up to 3,600 seconds. A preview
environment gives the same prefix an Ingress with read and send timeouts of
3,600 seconds. Decision: on the GCP load balancer this timeout also ends a
WebSocket, so each link reconnects at least once an hour, and the reconnect
path stays in use.

Related: [REST API](./rest-api.md),
[Authentication and sessions](./auth-sessions.md) and the
[cloud architecture](../../architecture/cloud.md).
