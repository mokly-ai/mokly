# Connected Machines: Routes And Notices

This is the public sub-page of Connected machines
(`docs/protocol/cloud/connected-machines.md`). Mokly Cloud is a host of the
public [connect link](../mokly-connect-link.md), and each branch sandbox runs
[`mokly connect`](../mokly-connect.md). This page owns the two connect routes
of the API, their checks and their answers, and the live notices of a link.

## Exchange

`POST /v1/connect/exchange` is the exchange of the connect link. It reads no
session and needs no CSRF token, because the caller is a command-line
program and the code is the credential. The API checks an exchange in the
order below. The first check that fails answers with the `rpc-error`
envelope of [REST transport](./rest-transport.md), and no link opens.

| Check                                                                         | Refusal                           |
| ----------------------------------------------------------------------------- | --------------------------------- |
| The body is at most 16 KiB                                                    | 413 `payload-too-large`           |
| The body is a JSON object, and its `linkVersion` is a positive integer        | 400 `validation-failed`           |
| A body of version 1 has the fields and grammar of the link exchange           | 400 `validation-failed`           |
| The rate window of the peer IP has room                                       | 429 `rate-limited`                |
| `linkVersion` is 1                                                            | 426 `connect-unsupported-version` |
| The code is known, unused and unexpired, and its sandbox record has not ended | 400 `connect-code-invalid`        |
| `repository` and `configPath` resolve to the project of the code              | 403 `permission-denied`           |
| The checkout is the one of the sandbox record                                 | 403 `permission-denied`           |

The API reads `linkVersion` before the fields and the code, so that an earlier
CLI learns that it must update, also when its fields differ or its code is bad.
A checkout on a branch passes when `branch` equals the branch of the sandbox
record. A detached checkout sends `null`. It passes only for a
[view sandbox](./view-sandboxes.md), and only when `headSha` equals the head
commit that the server recorded for that sandbox. Reason: a view sandbox at a
pinned commit has no branch in its checkout.

A code expires 10 minutes after the API creates it. A code of a sandbox
record that ended counts as unknown.

The rate window admits at most 20 attempts for each selected peer IP in 60
seconds, in a fixed window, as for the [OAuth routes](./oauth-server.md#rate-limits).
An attempt uses admission once it passes the body checks. The 429 answer
carries a positive `Retry-After` in seconds. REST trusted proxies
(`docs/protocol/cloud/rest-proxies.md`) select the peer IP.
Decision: the exchange gets a rate window, because the route is public and a
loop of exchanges stays under every count cap. Accepted risk: when many
sandboxes share one address, sandbox starts wait for the window.

When every check passes, the API closes the earlier link of the sandbox with
close code 4409 and marks the code as used. It then answers 200 with a new
link token and these values:

- `linkUrl` is `/v1/connect/link` on the API origin, with the `wss` scheme.
- `hostOrigin` is the origin from which the app frames the screens of the
  sandbox.
- `viewerUrl` is the address of the branch of the sandbox in the app.

Decision: a new exchange replaces the earlier link of its sandbox, so that a
restarted `mokly connect` never leaves two links for one sandbox.

## Link Upgrade

`GET /v1/connect/link` upgrades the request to the socket of the link. It
reads the link token from `Authorization: Bearer`. It reads no session and
needs no CSRF token. The API checks an upgrade in the order below.

| Check                                                                                                                       | Refusal                     |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| The request is a `GET` that asks for a WebSocket upgrade with a bearer token                                                | 400 `validation-failed`     |
| The replica is not shutting down and has a free slot of its cap (`docs/protocol/cloud/connected-machines-limits.md#limits`) | 503 `unavailable`           |
| The token names a current link, not replaced, whose sandbox record has not ended                                            | 401 `connect-token-invalid` |

A successful upgrade answers 101. A new socket of a link closes the earlier
socket of that link. During shutdown or at the cap, a bad token gets 503.

## Link Lifetime

A link token works until its sandbox record ends or a newer exchange
replaces its link. A pause of the sandbox keeps the token.

Every 30 seconds, the API checks that the sandbox record of a link has not
ended and that its project still exists. When a check fails, the API closes
the link with code 4403. Its close reason is `sandbox ended` or
`project deleted`.

The API sends a ping every 25 seconds and closes a socket with code 4408
after 60 seconds with no answer to its pings. During shutdown, each admitted
socket closes with code 1001, so the machine reconnects. Each link reconnects
at least once an hour.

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
