# Connected Machines

Status: The sandbox record and the start of `mokly connect` with a code in `MOKLY_CONNECT_CODE` are not built yet. [Milestone 9 of the agents panel plan](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-9-session-sandbox) builds them. Until then, no sandbox start creates a code, and the API reads the end of a sandbox from the end of its current link. So the code of a sandbox that ends before its first exchange works until it expires. [Milestone 10](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-10-sessions-on-the-link) of that plan carries the runner protocol of the agent sessions on the link, and it sends the runner commands of other replicas through a Postgres notice. [Milestone 11](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-11-turns) stops a turn after 2 hours. [Milestone 12](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-12-session-screens) adds the session host, which sends the screen requests. The refusal of an upgrade on a stopping replica, by decision 203 D, is not built yet. [Milestone 9](../../../plans/mokly-connect.md#milestone-9-replicas-and-kubernetes) of the Mokly Connect plan builds it.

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

| Check                                                                      | Refusal                           |
| -------------------------------------------------------------------------- | --------------------------------- |
| The body is a JSON object with the fields and grammar of the link exchange | 400 `validation-failed`           |
| The rate window of the peer IP has room                                    | 429 `rate-limited`                |
| `linkVersion` is 1                                                         | 426 `connect-unsupported-version` |
| The code is known, unused and unexpired, and its sandbox record runs       | 400 `connect-code-invalid`        |
| `repository` and `configPath` resolve to the project of the code           | 403 `permission-denied`           |
| `branch` equals the branch of the sandbox record                           | 403 `permission-denied`           |

The version check comes before the code check, so that an earlier CLI
learns that it must update, also when its code is bad.

The rate window admits at most 20 attempts for each selected peer IP in 60
seconds, in a persistent fixed window, as for
[desktop grants](./auth-sessions.md#desktop-grants). An attempt uses
admission once it passes the body check. The 429 answer carries a positive
`Retry-After` in seconds. [REST trusted proxies](./rest-proxies.md) select
the peer IP. Decision: the exchange gets a rate window, because the route is
public and a loop of exchanges stays under every count cap. Accepted risk:
when E2B sends many sandboxes through one address, sandbox starts wait for
the window.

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

| Check                                                                        | Refusal                     |
| ---------------------------------------------------------------------------- | --------------------------- |
| The request is a `GET` that asks for a WebSocket upgrade with a bearer token | 400 `validation-failed`     |
| The replica is not shutting down and has a free slot of its [cap](#limits)   | 503 `unavailable`           |
| The token names a current link, not replaced, whose sandbox record runs      | 401 `connect-token-invalid` |

A successful upgrade answers 101. A new socket of a link closes the earlier
socket of that link. Decision: the stop and the cap are one admission step
that takes the shutdown wait before the 101, so each admitted socket closes
with 1001. So during shutdown or at the cap, a bad token gets 503.

## The Link's Own Check

Every 30 seconds, the replica that holds a socket checks that the sandbox
record of its link still runs and that its project still exists. When a check fails, the API closes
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

The session host serves the screens of a branch sandbox to the readers of
the app. Each replica serves an internal route for screen requests on a port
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
through a Postgres notice.

## Deployment

The `/v1/connect/` prefix of the API origin goes to its own Service, whose
load balancer keeps a request open for up to 3,600 seconds. A preview
environment gives the same prefix an Ingress with read and send timeouts of
3,600 seconds. Decision: on the GCP load balancer this timeout also ends a
WebSocket, so each link reconnects at least once an hour, and the reconnect
path stays in use.

## Retention

`mkc-api prune` deletes connect records after the retention window of magic
links, `MKC_AUTH_LINK_RETENTION_SECONDS`. A record becomes eligible for
deletion at these times:

- A code: the window after its expiry, also when the code was used.
- A link record: the window after its replacement or after the end of its
  sandbox record, whichever comes first.
- The heartbeat record of a replica: the window after its last heartbeat. The
  record stays while a link record names the replica.

The command deletes eligible records in bounded batches within a time budget,
as [Authentication retention](./persistence-transactions.md#authentication-retention)
says.

## Limits

Each API process has a cap on its link sockets, as a deployment setting. The
default cap is 14. Each link socket uses one slot of the cap. Its slot starts
when its upgrade passes the cap check, before the 101. The slot ends when the
replica has finished with the closed socket, which includes the release of
its claim. A replica at its cap refuses an upgrade with 503 `unavailable`, and
`mokly connect` retries after its delay. Decision: the slot starts at the cap
check, before the 101, not when the socket opens, so that two upgrades for the
last slot cannot both get the 101.

The default of the cap comes from a measurement of one busy link, which costs
the API process about 36 MiB, with one runner message of the largest size in
each direction, a full 16 MiB connection window and its 1 MiB stream windows.
The memory request of the API container covers the busy links at the default
cap and the peaks of uploads and index reads. Decision: the request equals the
limit, because the cluster reserves only the request. A lower cap and a memory
refusal were rejected, because they hold fewer sandboxes or add a failure.

Decision: a cap for each process and the exchange rate window. No cap for
each user account applies to branch sandboxes, because a workspace has at
most two unpaused branch sandboxes, which bounds its links. A cap for each workspace that grows
with its seats was rejected, because free seats are unlimited. One budget for
every long-lived connection of the API was rejected, because it reaches into
the live channel.

Related: [REST API](./rest-api.md),
[Authentication and sessions](./auth-sessions.md) and the
[cloud architecture](../../architecture/cloud.md).
