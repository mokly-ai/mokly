# mkc-api

The Mokly Cloud platform REST API: the `mkc-api` binary and the application
factory behind it. The crate is the composition root of the platform. It wires
the services (`mkc-auth`, `mkc-publications`, `mkc-billing`, `mkc-agent-sandboxes` and the platform,
GitHub, build, viewer, agent session and agent login services defined here) to the adapters
(`mkc-store-pg`, `mkc-email-postmark`, `mkc-github`, `mkc-billing-stripe`,
`mkc-build-sandbox`, `mkc-branch-sandbox`, `mkc-title-model` and the file stores), serves every `/v1` operation and the
model gateway under `/gateway`, maps every outcome to HTTP, and runs the
GitHub delivery, check delivery, build, branch sandbox, billing delivery, seat, overage,
session title and scoped token revoke workers in the same process. Use the binary for
local development and deployments, or `ApplicationFactory` to embed the server
in a test. It serves no app pages and no publication HTML;
`mkc-catalogue-server` is the catalogue origin.

## Responsibilities

Serve authenticated accounts, preview sign-in, workspaces, invitations,
projects, grants, billing, API keys and OAuth logins, GitHub App integration,
publication uploads, viewer reads, cloud builds, agent branches, session records, agent logins and the connect links of branch sandboxes.
Serve the model gateway of agent turns.
Revoke the scoped GitHub tokens of the turns: each token that its turn no
longer keeps, and each token of a turn that ended or that a deletion removed.
Give each agent session its title once, from its first message.
Start or resume the sandbox of an agent branch when a start or a message needs
one, within the workspace's limit of two unpaused branch sandboxes.
Run the provider work of the branch sandboxes through the worker of
`mkc-agent-sandboxes`, with the only E2B backend of the branch sandboxes.
Deliver Changes checks and derive the OpenAPI document from the Rust boundary types.

## What This Crate Does

`preview-seed --run <run>` seeds one preview run through the authentication
service, platform actions and publication ingest. It loads the serving
settings and requires configured preview sign-in before any write. It reads
the captured catalogue from the run's seed folder. It reads envelope 3 and
seeds `mokly.config.json`. It always attempts API key
revocation after creation. After a valid request, it writes the final
status after success or failure. It writes proof only after publication
validation and revocation.
It starts no HTTP server or background worker. The
[preview seed contract](../../docs/protocol/cloud/preview-seed.md) defines the run
request, identities and exact result schemas.

Rust owns the API boundary types. `utoipa` derives the
[OpenAPI document](../../docs/api/openapi.json) from those types and the
operation contracts, and the Axum routes are built from the document's
methods, paths and operation IDs. Every documented operation has a route. A
deferred operation, and an optional operation (preview sign-in, GitHub,
billing, agent logins, branch sandboxes) whose runtime configuration is
incomplete, returns
`operation-unavailable` from the dispatcher before Origin, CSRF or body
validation. The public `GET /v1/configuration` reports which of these
optional configurations the API has, from the same configuration as that
gate. Synchronous services and Diesel queries run on the blocking pool.
`ApiError` is the one translation of authentication, platform policy, store,
upload, GitHub, build, billing and connect outcomes into the pinned `rpc-error`
envelope; the reason catalogue in [REST API](../../docs/protocol/cloud/rest-api.md)
is the contract. Client failures (4xx) log at warn and internal or unavailable
failures (5xx) at error, each correlated with the echoed `X-Request-ID`.

The agent login routes list, connect, replace and remove personal and
workspace Claude logins. Personal logins accept a Claude setup token, an
API key or an own endpoint. An owner or admin can connect an API key or
an own endpoint for the workspace. All workspace members can read it.
The view gives the agent, credential kind and state, either `ready` or
`refused`. List reads use only login metadata. A replacement gets a
new login ID and starts in the `ready` state.

`MKC_SECRET_KEYS` is optional. Set it to a comma-separated list of
`keyId:base64url` pairs with 32-byte keys. The first key seals each write.
Keep earlier keys in the list to open rows that use them. The API uses
AES-256-GCM and binds each credential to its login ID, owner, agent and
kind. An absent or empty setting disables the login routes and sets
`agentLogins` to false in `GET /v1/configuration`. When the setting is
unset, the development launcher creates and reuses a private key in
`.context/secret-keys`. Set an empty value to disable local login routes.

The same key list turns on the
[model gateway](../../docs/protocol/cloud/model-gateway.md), the
`runner-sidecar` gateway of agent-runner. The API serves its router under
`/gateway` on the API listener, beside the `/v1` routes and outside their
layers, so its answers carry no `rpc-error` envelope, CORS grant or request
ID. The `api-gateway` Service gives these requests a 3,600-second timeout, as
the [Helm chart](../../infra/helm/mokly-cloud/README.md#model-gateway-routing)
says. Without the key list, the API serves no gateway.

The gateway's login store opens each stored personal or workspace login at
each read, with the key ring of the login routes, and keeps no copy. A
subscription becomes a fixed token, and an own endpoint keeps its address as
the upstream. A refusal report marks a refused key or token `unauthorized`,
and a refused refresh `refresh-rejected`. A report for an unknown ID marks
nothing. Model logins never refresh, so they take no rotation right and are
named for no renewal.

Mokly's own Anthropic API key, the Mokly key from `MKC_ANTHROPIC_API_KEY`, is
a hidden model login with the fixed login ID `mokly-claude`. The login store
holds the key in memory and serves it as a Claude API key at the provider's
own address. No pane shows it, and no stored login can take its ID. A refusal
report of the key marks nothing and leaves the login order as it is. The
store logs the error `mokly key refused` with only the class of the refusal,
and an alert policy matches that fixed text, as
[Mokly keys](../../docs/ops/mokly-keys.md) says. With an absent or empty
setting, the gateway holds no Mokly key, serves no Mokly credits, and the API
logs one info line at start. An invalid value never stops the API. The API
starts with no Mokly key and logs the alert line `mokly key refused` with the
class `invalid` at start, so the same alert notifies the operators.

The gateway's usage sink, `MoklyUsageSink`, meters only the `mokly-claude`
login, so the gateway reads a cut answer to its end only for a turn on Mokly
credits. Each usage record charges once, at the list price, the credits that
the hold of its request took, with `Entitlements::charge_held_model_usage`,
and deletes that hold in the same transaction, as "The End Of A Hold" of
`docs/protocol/cloud/agent-credit-holds.md` says for each case of a delete.
A record with no hold charges the turn's workspace and session starter with
`charge_model_usage`. A record of an unknown turn or of another agent
than Claude, and a record whose charge fails, log `agent usage not charged`
with the cause and charge nothing. Mokly counts no use of a personal or a
workspace login.

A gateway that holds a Mokly key gets the request hooks, `MoklyCreditHooks`,
which act only on the turns of `mokly-claude`. For a Claude message request,
the start hook reads the largest cost from the body with
`largest_request_cost` on the blocking pool, then holds it for the turn's
payer with `Entitlements::hold_mokly_credits` in one transaction. Spent
credits refuse the request with `request_refused`, other holds that leave no
credit refuse it with `request_busy`, which Claude retries, and a body that
`largest_request_cost` refuses gets `request_refused` and logs the warning
`mokly credits request refused` with only the cause. Every other request of
such a turn, its token counts included, takes no hold, and the start hook
refuses it while the credits are spent. The turn's Git requests go to the
API's own Git credential route in front of the gateway, so no hook sees them.
A store failure answers `request_check_unavailable`. The end hook deletes the
hold of a held request whose answer gives no usage record. Each replica
remembers its held requests, so the end of an unheld request makes no database
call.

The members' kept GitHub grants are the gateway's GitHub logins, named by the
grant ID. A GitHub login carries the App's client ID and secret, and with a
development `MKC_GITHUB_WEB_ORIGIN` the token URL of that origin; without
GitHub settings the store holds no GitHub login. A grant with a refusal mark
reads as no login, takes no rotation right and is named for no renewal. The
rotation right is a lease on the grant's row: a random holder ID and an end
five minutes after the take. A wait reads again after a delay that grows to
at most one second, and a stopped wait gives back any lease that it took. The
save locks the row, compares the stored tokens and the holder, and writes the
new tokens in one transaction. A failed save keeps the right only until the
lease ends, five minutes after the take. When a database outage lasts past
that end, another replica can take the lease. Its refresh with the spent
refresh token is refused, the grant is marked, and the member signs in again.
The renewal list names each unmarked grant whose newest tokens are older than
30 days. A refusal report for a GitHub login marks its grant. Open pull
request and the Git credential route take a fresh token of a kept grant from
the gateway with `Gateway::github_token`, through one shared token source. The
gateway first refreshes an expiring grant under the same lease, and Mokly
keeps no refresh path of its own.

The revocation store lets a token start a request only while its `agent_turns`
row has the token's digest, no revocation and no end. The request hooks
refuse each request of a turn on spent Mokly credits. A revocation commits
before the gateway answers. The API derives one Ed25519 key from each of the
first two keys of `MKC_SECRET_KEYS` with
HKDF-SHA256, with the key's ID as `kid`. The first key signs turn tokens, and
the gateway checks the tokens of both.

The turn issuer signs one token for each turn, which expires 2 hours 10
minutes after the turn starts. It stores the start time that the caller
sampled, and it signs the expiry from that start. Each turn start takes the
lock of its branch's sandbox record before it inserts the turn, so the turn
inserts of a session are serialized, and the start order that Postgres gives
each insert is the order in which the session's turns started. The caller gives the turn's `TurnLogin`: a
personal or a workspace login names its login ID, and Mokly credits name
`mokly-claude`. A turn on Mokly credits fails while the gateway holds no Mokly
key, and `mokly_credits()` tells the caller whether it holds one. It writes
the turn row with a digest of the token, and the turn credential names
`{API origin}/gateway/v1/model/claude`. The token names no GitHub login. When
the turn's starter has an unmarked grant, the turn's row names it, and the
credential names the API's Git credential route
`{API origin}/gateway/v1/git/credential` as `gitCredentialUrl`. The commit
author of a member's turns is the trimmed GitHub display name, or the login
when Git cannot use the name, with the account's no-reply email. No production
path starts a turn yet. At shutdown, the API stops HTTP requests and the login
renewal, waits for the live sockets, and then calls `Gateway::finish`.

The API serves `POST {API origin}/gateway/v1/git/credential` itself, in
front of the gateway, which keeps every other path under `/gateway`. The
route finds the running turn by the unpadded base64url SHA-256 digest of the
bearer token, the digest that the issuer keeps. With no such turn, it answers
`401 turn_token_invalid`. The route reads no Mokly credits, because a scoped
GitHub token spends none, so a turn whose credits are spent gets the same
answers, and its next model request stops it. A turn whose row names no grant
gets `204`. Without the GitHub settings, the route answers
`403 login_unavailable`. It then
applies the repository access rule: a failure retires the turn's kept token
and answers `403`. It takes the starter's fresh user token from the token
source, and a failure answers `403`. It answers the kept token while that
token comes from the same user token, has more than 1 minute left before
GitHub's expiry, and opens with the key ring. A kept token that the key ring
cannot open logs an error and is replaced like a stale one. Otherwise it asks
GitHub for a new scoped token of the linked repository, with the
installation's account as the target.

One blocking task, which a closed request does not stop, makes, seals and
keeps the new token, and retires the token that it replaces. When another
request of the turn kept a token first, the new token is retired, and the
route answers the earlier one. When the key ring cannot open that earlier
token, the route answers `403`, and the new token stays retired for its
revoke. When the turn ended during the call, the new
token is retired, and the route answers `401`. A new token that gets no row
is revoked at once. GitHub's refusal of the scoped call answers `403`, and
the route never answers the user token. A token answers `200` with
`{"token": ...}` and `Cache-Control: no-store`. The `401` and `403` bodies are
the gateway's own.

Each turn's scoped GitHub tokens, which GitHub makes from the starter's user
token for the repository of the branch, are sealed with the key ring of
`MKC_SECRET_KEYS`. The associated data binds each token to its row and its
turn. A token row outlives its turn: a deletion of the turn's session,
project or workspace leaves the row for the revoke loop. The scoped token
revoke loop runs beside the other workers and pauses 5 seconds after each
pass. A pass claims up to 20 due tokens for 1 minute: each retired token, and
each token whose turn has a revocation, an end or a passed expiry, or no
longer exists. A kept token of a running turn is not due, so it stays until
its turn stops. The loop calls GitHub's revoke outside the transaction, and it
deletes the token's row when it settles the token. GitHub's 204 or 404
settles the token. Any other answer is retried after 5 seconds, then after
twice the last delay, up to 5 minutes, with a warning. A due token that is
past GitHub's expiry is settled with no call. The loop then logs an error
with a fixed text only when an earlier revoke of the token failed. A due token
with no expiry is settled 8 hours after its creation, always with an error
with a fixed text. The loop delays each seal that it cannot open, for example
when its key is missing from this replica's key ring, or when the row was
copied to another row or turn. It logs the warning `scoped GitHub token could
not be opened and waits for a retry`, adds 1 to the attempts, and uses the
same backoff as a failed revoke. So a replica that holds the key can still
revoke the token. Such a row is deleted at the token's expiry, with the error
of an earlier failed try, or 8 hours after its creation when GitHub gave no
expiry, always with its error. Without the GitHub settings or the key ring,
the loop waits and does nothing. Its logs name the token and
turn IDs and the class of the outcome, never a token.

Each API operation has one classification in the
[route scope table](../../docs/protocol/cloud/scope-routes.md). Dispatch
checks the scope after it verifies the credential and any required CSRF token.
The dispatcher, upload handlers and live channel share the bearer check for
API keys and OAuth access tokens. Personal keys and OAuth access tokens use
the current project role of their user. Project keys use only their scopes
within their project. `GET /v1/publish-targets` finds the plan URLs a
credential can publish to for a repository and config path.
The live channel checks the scope before it checks project access.
A credential without the required scope gets 403 `scope-missing`. Browser
sessions hold every scope. Build upload grants use a separate check on the
publication upload routes.

The check point also enforces the project list of a personal key before a
workspace-wide change. Direct build reads and build data in publication
lists share the [build access rules](../../docs/protocol/cloud/cloud-build-api.md#access).
The availability check precedes credential header refusals on optional operations.

`GET /v1/live/projects/{projectId}` opens a WebSocket for a member or a key
owned by the project. The credential needs `projects:read`. A cookie upgrade
requires an admitted Origin. A bearer upgrade offers `mokly.bearer.{token}`
beside `mokly.live.v1`. The server selects `mokly.live.v1` when offered. Open
sockets recheck the credential and project access every 30 seconds. The API
uses the credential's scopes to select the kinds of notices the hub delivers.
The API starts one hub with the Postgres relay when it begins serving.
Each replica opens two dedicated relay connections on `MKC_DATABASE_URL`, one
to listen and one to send.
[Environments](../../docs/ops/environment.md#workload-settings) counts every
database session of an API pod. Tests can inject an in-memory relay.
On SIGTERM or Ctrl-C, the hub signals close code 1001. The server waits for
the upgraded sockets to finish during graceful shutdown.
[Live channel](../../docs/protocol/cloud/live-channel.md)

The platform service runs each command in one transaction and executes its
recorded effects, such as the invitation mail, after the commit. Workspace
and project create and full-update commands take typed slugs; a conflict
returns `slug-taken`, or the workspace-only `slug-reserved`, with a safe
suggestion, and current and retired slug lookups resolve the stable UUID
before the ordinary authorization policy runs. Entitlements are
transactional: Free projects are created public and Team projects private, a
Free private transition is refused with `plan-required`, and a private upload
refusal maps to `upload-plan-required`. Project responses carry the current
workspace slug and `publishingAllowed`. Project creation and the project
slug suggestion require a repository-relative config path that ends in
`.json`. The API supplies no default. The slug suggestion removes the final
`.json` from the config filename when it needs the config stem.

Email and GitHub authentication persist the domain-validated `returnTo`
through issue and exchange; a rejected destination resolves to `/dashboard`.
`POST /v1/auth/preview` exists only when the preview sign-in email validates.
It checks a typed password against the optional verifier, at most two checks
at once in one process, and returns the ordinary session payload and cookie,
with the request's validated `returnTo`. Optional
`MKC_PREVIEW_SIGN_IN_PLAN` accepts `free` (the absent default) or `team` under
the same email and capability. Workspace creation compares the creator's
normalized email read in its own transaction with the configured preview
email. A match uses the configured initial plan; all other workspaces
start on Free. Existing plans do not change. Team defaults projects to private
and permits private uploads, without a subscription or a change to seat
counting. Unconfigured billing still shows “Billing opens soon”.

`MKC_DESKTOP_CLIENT=true` admits `mokly-app://desktop` beside the public app
origin for public authentication and authenticated mutations. The API echoes
either admitted origin and sends `Vary: Origin`. It allows CORS credentials
for the public app origin only. Preflights for either origin allow
`Authorization`. Every other origin
receives no CORS grant. Every admitted Origin receives the ordinary
email link on the public app origin. Every exchange, session rotation and
sign-out sets the session cookie with `SameSite=Lax`. The flag
defaults to `false`; `scripts/cloud/dev-api.sh` defaults it to `true`. Public share,
billing, GitHub and viewer addresses still use the configured public app
origin. The `desktop_origin_tests` integration suite checks both flag states
against the running binary, Postgres and log mailer.

The public `connect` module holds `ConnectService`. `create_code` stores the
SHA-256 of a new one-use code for one sandbox start and returns its plaintext
once. `exchange` takes the raw body and the selected peer IP of an exchange,
runs the checks of
[connected machines](../../docs/protocol/cloud/connected-machines.md#exchange)
in their order, replaces the earlier link of the sandbox and returns a new
link token, the link URL on the API origin, the app origin as the host origin
and the app URL of the branch. The exchange reads the clock after it locks the
code row, so a code that expires while the exchange waits for the lock is
refused. The exchange reads the sandbox record of the code in its
transaction, and refuses the code with `connect-code-invalid` when the record
is missing or ended, or belongs to another project or branch than the code.
`POST /v1/connect/exchange` reaches
`exchange` through the dispatcher, before any session, Origin or CSRF check.
`ApiError` gives each refusal its reason of the
[connect routes](../../docs/protocol/cloud/rest-api.md#connect-routes). The
branch sandbox worker calls `create_code` for each start of `mokly connect`.

The public `connect::link` module holds `LinkListener`, the host listener of
the connect sockets of one replica. `ConnectLinkListener::from_store` builds
it over the store, with a `ReplicaScreenClient` for the screen requests to
other replicas and the `LinkListenerOptions` that hold the timings and the
link cap. The application factory composes one listener for each
`Application`, with a new replica ID, `HyperReplicaScreenClient` and the cap
of the `connect` settings. The router sends `GET /v1/connect/link` to `open`,
which calls `upgrade` and gives each `UpgradeError` its reason of the
[connect routes](../../docs/protocol/cloud/rest-api.md#connect-routes).
`upgrade` checks that the request is a `GET` with the WebSocket upgrade
headers and a bearer token. It then admits the socket and looks up the SHA-256
of the token. Last, it answers 101 and runs the host role of
[`mokly-link`](../mokly-link/README.md) on the upgraded connection. An unknown
token, and the token of a replaced link or of an ended link or sandbox, get
`UpgradeError::TokenRefused`. An open socket whose link a newer exchange
replaces closes with 4409 at its next check.

Each socket claims its link row for its replica. The stored replica and
change time of the row are the version of the claim. The socket saves the
serve and branch lines of its status channel to the row only under its claim.
A save that finds the claim gone closes the socket with 1001. The socket keeps
the latest unsaved value of each type and retries a failed save until it
saves or the listener stops. It saves each type at most once each second. So
a machine that changes its status in a loop causes at most two saves each
second, and a stored value can lag the machine by one second. The status task
counts the lines that `mokly-link` reports as unusable, and each
`retryInSeconds` that the row stores at its limit, across all status channels
of the socket. It logs one warning with the link ID and the first reason, and
one line with the count when it ends. When the socket ends, its status task
releases the claim in one statement that also writes the latest unsaved serve and
branch values, so the link goes offline with the last values that the host
received. It saves the goodbye on the link alone, also after the release. If
the status task fails, the socket still releases its claim. The runner
channel and the status channel start
independently. The socket opens the runner channel only when the listener has
a `RunnerHandler`. The API sets the handler when `MKC_SECRET_KEYS` has a
key. Every 30 seconds, the socket runs
[the link's own check](../../docs/protocol/cloud/connected-machines.md#the-links-own-check).
The check closes the socket with 4403 `sandbox ended` or `project deleted`,
with 4409 `replaced by a newer exchange`, or with 1001 when another socket or
the stale sweep took the claim. A check that cannot read the database keeps
the socket open. A new socket of the same link on the same replica closes the
earlier socket with 1001. When a socket ends, it releases its claim. Its link
then goes offline, unless a newer claim holds the row.

The runner handler binds each channel's receiver store to the link's sandbox.
The receiver store shares the platform store's Postgres pool. The handler
accepts an authenticated link's runner with no capabilities, extensions or
backend tools. It denies each committed `secret.request` with the command ID
`deny-{requestId}` and no message. A turn command waits in the sandbox queue
from the caller's transaction. The first key of `MKC_SECRET_KEYS` seals it with
a fresh nonce and binds it to the sandbox and command ID. The live relay gives
each committed `mkc_runner_command` notice to the command dispatcher. The
dispatcher wakes the pump if this replica holds the sandbox's runner channel.
It wakes every pump when the relay first subscribes, reports a gap or lags.
The pump sends each Stop and each command that spends no slot on its own.
Each runner thread has a queue for notes and a queue for ordinary commands.
Each queue sends one row at a time in queue order. The queues run at the
same time. A note waits for each earlier turn command for its turn to go
out on the same channel. Each new channel sends the waiting commands again.
The pump deletes a turn or Stop row if the receiver refuses the send because
it already stored the end of the turn.

`maintain` runs beside the worker loops. Every 30 seconds, it writes the
heartbeat and the internal address of the replica. It then marks offline the
links of each replica with no heartbeat for 90 seconds, and it ends the links
whose sandbox ended.

`screen` sends one `ScreenRequest` to the serve of a link. `ScreenRequest::new`
keeps the method, the path and query and the data of the body. It copies only
the request fields that serve reads: `Accept-Encoding`, `Content-Length`,
`Content-Type`, `If-None-Match`, `Origin` and `X-Mokly-Render-Token`. So no
cookie, credential or request trailer of a reader reaches the machine, as
[connected machines](../../docs/protocol/cloud/connected-machines.md#replicas)
requires. A target with no origin-form path gives
`ScreenRequestError::InvalidPath`.

`screen` uses the socket of the link when this replica holds one. Else it
reads the replica that the link record names and the internal address in the
row of that replica, and it sends the request there once. `screen` never
retries, so its caller decides whether to send a request again. No production
code calls `screen` yet.

`screen` gives a `ScreenError` only before the answer starts. Before it sends
the request, it gives `ScreenError::Failed` when the store read fails, and
`Offline` when no online, current link of a running sandbox has that ID. It
gives `NotHeld` when the link record names this replica, but this replica
holds no socket of the link. It gives `Unreachable` when the named replica has
no address. On a socket that this replica holds, `Closed` means that the
socket had already closed, so the request did not go out. A socket that
closes while the request goes out or waits for its headers gives `Failed`.

`HyperReplicaScreenClient` gives `Unreachable` when the named replica refuses
the connection, takes more than 5 seconds to open it, or drops it before the
answer starts. It sets no limit on the answer, so a replica that accepts the
connection and never answers keeps the request waiting. The caller must set
its own time limit. The internal route of the named replica marks its own
failures. The client maps the marker `not-held` to `NotHeld`, `closed` to
`Closed` and each other marker to `Failed`. It passes on an answer with no
marker as the answer of the machine. So an error of the HTTP parser of the
named replica, such as 431 for a request with very many field lines, reaches
the caller as an answer, not as a `ScreenError`.

After `screen` returns `Ok`, the caller reads the body of the answer as a
stream. A socket that closes, or a connection to the named replica that
drops, then fails the body with a `BodyError`, not with a `ScreenError`.

`bind_internal` binds the internal address, which the application takes from
`MKC_CONNECT_INTERNAL_ADDRESS`, and keeps the bound address with its real
port. The listener writes that address to the row of its replica with each
heartbeat and each claim. On that address, the replica
serves the internal route `/links/{linkId}/screen{path}` with plain HTTP/1.1.
The route answers only for a socket that its own replica holds, and it never
sends a request on to another replica. Its own failures carry the response
field `mokly-screen-error`: `invalid` with 400 for a bad target or method
field, `not-held` with 421, `closed` with 503 and `failed` with 502. It removes
that field from the answer of a machine, so a machine cannot fake a routing
failure. `HyperReplicaScreenClient` sends a `CONNECT` request as `POST` with
the field `mokly-screen-method: CONNECT`, and the route restores the method,
so the machine still answers 405. A failed accept on the internal port logs
the error, and the route accepts again after one second.

The same port serves `POST /links/{linkId}/diff`. The replica that holds
the link sends `files.diff` on its open runner channel and matches the
reply by command ID. Its 10-second deadline includes the wait for a command
slot. The replica that takes the read gives the internal exchange 15 seconds.

`MKC_CONNECT_LINKS_PER_PROCESS` caps the sockets of one process, with the
default 14. Before the token lookup, `upgrade` admits a socket in one step
under the registry lock: it counts the socket and takes a shutdown-wait token.
After `shut_down` starts, or at the cap, `upgrade` gives
`UpgradeError::Unavailable`, also for a bad token. That is the 503 `unavailable`
of the [upgrade table](../../docs/protocol/cloud/connected-machines.md#link-upgrade).

A socket counts until its task ends. The task ends only after the cleanup of
the closed socket: the release of its claim and the goodbye save. Both writes
retry after a delay that grows from 1 second to 30 seconds, until Postgres
answers or the listener stops. When a new socket of a link replaces an earlier
socket on the same replica, both count until the task of the earlier socket
ends.

The optional GitHub integration adds PKCE sign-in, installation linking and
listing, repository listing, config path detection and signed webhook
acceptance; the durable
delivery worker runs in the API process and coordinates across replicas
through fenced Postgres leases. A connection or installation keeps the
session's Mokly account even when GitHub's verified primary email differs,
and Enterprise and Bot owners are rejected with `permission-denied`. A workspace
can bind several installations. Candidate starts record an installation ID and
return OAuth authorization; the callback proves administration before binding
or refreshing it. An installation bound elsewhere returns
`github-installation-conflict`. Installation lists include suspended bindings
and accept a member-authorized `workspaceId` filter. Workspace reads summarize
all bindings through `githubInstallationState`. Account names and manage URLs
come from installation lists.
GitHub sign-in and the connection of a GitHub account keep the member's
grant: the user token, its refresh token and its expiry, sealed with the key
ring of `MKC_SECRET_KEYS` and bound to the grant, the member and the GitHub
account. Each kept grant gets a new ID and replaces the older one in the
callback's identity transaction. Without the key ring, or when GitHub gives
no refresh token or expiry, the callback succeeds, keeps no grant and logs a
warning. The installation flow keeps none, and a disconnection deletes the
grant with the identity. Each callback stores the account's display name with
its login. The session read's `githubTokenUsable` is true while the member has
an unmarked grant.
`GET /v1/github/repositories/{repositoryId}/config-paths` lists the
`mokly.config.json` files on the head of an installed repository's default
branch. It answers a member whose role may create a project, by the same
`Role::can_create_project` rule as project creation. It resolves the
repository, its installation and the role in one read transaction, then
reads the branch and its recursive tree from GitHub after that transaction.
A missing default branch answers `{paths: [], complete: true}`, and a tree past
the 8 MiB response bound answers `{paths: [], complete: false}`.
`SystemGitHubProviderFactory` uses the configured GitHub origins, which are
GitHub's own unless `MKC_ENV=development` sets `MKC_GITHUB_API_ORIGIN` and
`MKC_GITHUB_WEB_ORIGIN` together. Creating a project takes exactly one of
`repositoryId` and `repository`. The first resolves an active installed
repository in the workspace and keeps its provider spelling and link. The
second stores a canonical CLI identity from any Git host, with no repository
link and Automatic builds off.

The configured API also runs a trait-backed check loop every five seconds. Each
iteration processes at most 100 rows in each publication/build delivery and
rerequest batch.
Each event gets its own five-minute claim immediately before delivery. Claims
and outcome writes use the retry version to coordinate API replicas and recover
after a process stops. Provider requests run outside the claim transaction.
`mkc-publications` owns delivery, installation access and create recovery; the
API supplies the shared provider, storage and clock. Each batch continues after
another batch fails. Without GitHub configuration, the API starts no check delivery.

Optional cloud builds require the complete group in
[runner configuration](../../docs/protocol/cloud/cloud-build-runner.md#configuration).
Only this crate constructs `sandbox-e2b`: fixed HTTPS API, backend `e2b`,
public-egress `build` profile with the runner's deny rules and idle timeout 60.
`ConfiguredApplicationFactory` accepts a `BuildProviderFactory` for server
tests. Every replica claims attempts at a two-second idle interval, runs them
within its process limit and reconciles sandbox inventory every five minutes.
Postgres claims, leases and outcome fences coordinate replicas. With the group
absent, webhooks schedule no builds and no build worker runs.

`SIGINT` or `SIGTERM` stops build claims and starts HTTP graceful shutdown.
The API waits up to 15 seconds for builds to hand off. Publish preparation
and launch can finish before detach. The worker releases the lease after
detach settles the active log write.
It requeues work dropped before takeover without delay or an attempt charge.
A claim that returns after the stop handles its attempt in the blocking task.
Another replica can resume publish in the same attempt. The API logs a warning
if the hand-off reaches its time limit.
See [Worker stop and takeover](../../docs/protocol/cloud/cloud-build-lifecycle.md#worker-stop-and-takeover).
Beside the build hand-off, the connect link listener refuses each new upgrade
with 503. It closes each of its sockets with 1001 and stops the internal route
with its open requests. An upgrade that it admitted before the stop still
answers 101 for a good token. Its socket then closes with 1001 at once. The
listener waits up to 10 seconds for its admitted upgrades and sockets to end,
and it logs a warning if that time ends first. An upgrade counts from its
admission, so the wait also covers its token lookup and the write of its 101.

Optional branch sandboxes need the all-or-none `MKC_E2B_API_KEY`,
`MKC_E2B_BRANCH_TEMPLATE` and `MKC_E2B_BRANCH_DEPLOYMENT_ID` group, which
requires the GitHub settings. `ConfiguredApplicationFactory` accepts a
`BranchProviderFactory` for server tests. `SystemBranchProviderFactory`
constructs an E2B backend of its own, apart from the builds: fixed HTTPS API,
backend `e2b`, a public-egress `branch` profile with the settings' template and
the default deny rules of `mkc-build-sandbox`, and an idle timeout of 900
seconds. With the group and the GitHub settings, every replica runs the worker
of `mkc-agent-sandboxes` with the App's installation tokens, the store, the
runtime, the entitlements, `MKC_BRANCH_SANDBOXES_PER_PROCESS` as its cap and
the API origin. `ConnectService` issues its connect codes. On `SIGINT` or
`SIGTERM`, the worker stops claiming and gives back the claims of its jobs
beside the build hand-off. The API waits up to 15 seconds for it and logs a
warning when that time ends first. Without the group or the GitHub settings,
no branch sandbox worker runs.

Signed default-branch pushes and eligible PR actions schedule in the same
transaction as their stored observations. Webhook, request and setup triggers
share a guarded head-recording step. They capture time before the provider read
and schedule from the stored reference; duplicate refusals name that head.
The build REST API reads member-only
builds and log windows, combined publication/build history, and requests or
cancels builds. Project creation schedules the repository's default
branch after the project commits; provider failure leaves creation successful.
Project responses expose build availability and request capabilities.
Automatic builds updates preserve the stored value when the field is absent. Build-token uploads use the publication exchange.

Agent branch routes under `/v1/projects/{projectId}/agent-branches` create
an agent branch with its first Claude session and message, read the branch,
and add sessions with their first messages. A `GET` on that path,
`listAgentBranches`, lists the project's agent branches newest first, each
row as the branch read gives it, with a scoped cursor, as the
[session routes](../../docs/protocol/cloud/agent-sessions-routes.md) say.
`name-suggestion` under the
same path proposes a free branch name for the reader, and the branch start
keeps a proposed `name` when it follows the name rule and is free. Session
routes under `/v1/projects/{projectId}/agent-sessions` list sessions by agent
branch name, read sessions and their events, and record starter-only messages
and stops. `PUT` and `DELETE` on a session's `hidden` path hide and show its
tab for the reader only, and every session view carries the reader's `hidden`
flag. Every session view carries `credits`, which is null unless the
[credit facts](../../docs/protocol/cloud/agent-usage-notices.md#the-credit-facts)
apply. The session read and the session list fill it for the reader's own
sessions whose newest stored turn ran on the `mokly-claude` login, which the
store's session read gives with each session. They read the workspace's pool once,
without a lock, and only when a session of the answer shows the facts. On
Team, billing's `TeamCreditState` picks `pool`, `overage` or `spent`; on Free,
`trial` holds the starter's own trial credit. The start answers give null
`credits`. The busy rows of `agent-sandbox-limit` carry `BusyAgentSession`,
the session with a `credits` that is always null, in both the Rust type and
its schema.
`getAgentTurnFileDiff` reads the current diff for one file in the turn end
published in the session log. It checks sign-in, member access, the session,
the turn and the zero-based file index. It uses the runner of the sandbox that ran the
turn. If that sandbox has ended, the read gives `agent-sandbox-lost`. A paused
sandbox gives `agent-sandbox-paused`. A runner that is offline or does not
answer gives `agent-runner-unavailable`. The reply uses the display copies of
the path and base branch and omits the file versions. See
[Changed file diffs](../../docs/protocol/cloud/agent-sessions-diffs.md).
The branch read and the start's answer give `onGitHub`, `pullRequest` and
`sandbox`. `sandbox` holds the `state` of the branch's sandbox record that has
not ended, or `lost` when the branch has none, its setup `step` while it
starts and its setup is not done, else null, and its `link`: the `id` of that
record's current link and whether it is `online`, or null when the record has
no link or the branch has no record that has not ended. The events read gives each
`sandbox` event, with no actor and the `cause` of the sandbox's end.
A branch start inserts the branch's sandbox record, which starts its sandbox,
in the start's transaction. A session start or a message resumes the branch's
paused record, or inserts a new record with `restart` set when the branch has
none that has not ended. Before it starts or resumes a sandbox, the
transaction locks the workspace's unpaused records and pauses the idlest one
that is not busy, so that at most two stay unpaused. A record is busy while it
starts, runs a turn, or has a message waiting for a turn. When the two other unpaused records are
busy, the request gets `agent-sandbox-limit`, whose `branches` give each busy
branch that the caller can read with the session of its running turn, oldest waiting message,
or start, in that order. Such a
transaction takes its locks in the order that
[`mkc_store_interface::agent_sandboxes`](../mkc-store-interface/src/agent_sandboxes.rs)
gives. `reportAgentBranchReader`, a `POST` on a branch's
`reader` path, records the report's time on the branch's starting or running
record for the idle pause, and answers 204. Without the branch sandbox
settings, both starts and the message route answer `operation-unavailable`,
`GET /v1/configuration` reports `branchSandboxes: false`, and the reader route
still answers.
`openAgentBranchPullRequest`, a `POST` on a branch's `pull-request` path,
opens the branch's pull request with the reader's own GitHub token. The base
is the start branch. When GitHub no longer has the start branch, the route
opens once more into the base of the newest merged pull request of the start
branch. The route answers 201 with a new pull request, or 200 with the
branch's open pull request into the same base. It stores GitHub's answer, so
the branch read shows the pull request at once. A reader without a usable
GitHub token gets `github-sign-in-required`. When the token source fails for
a usable grant, the route answers `unavailable`. GitHub's refusals give
`github-sign-in-required`, `permission-denied`, `pull-request-no-commits` or
`start-branch-missing`, as the
[pull request route](../../docs/protocol/cloud/agent-sessions-pull-request-route.md)
says.
Without the GitHub settings or the gateway, the route answers
`operation-unavailable`.
`listStartBranches` at `/v1/projects/{projectId}/start-branches` lists the
Start from branches of the project's linked repository: the default branch
first, then the observed branches that GitHub did not delete, newest head
commit first and the branches with no commit date last, with an optional
case-insensitive `search`, which lists the branch whose name is exactly the
text, case included, directly after the default branch. Each row's `committedAt` is the committer date
that the push, build request or setup build kept from its branch read.
Every start checks member access, the editing role, the workspace plan, a
connected GitHub account, Mokly's access to the project's repository, the
sandbox minutes and, when it starts or resumes a sandbox, the limit of two. The shared 16 KiB body limit is the only message
size limit, and blank messages are refused.
The [session routes](../../docs/protocol/cloud/agent-sessions-routes.md)
define access and start rules, and the
[names and tabs contract](../../docs/protocol/cloud/agent-sessions-names-and-tabs.md#routes)
the name and tab routes. The [generated operations](../../docs/api/openapi.json)
define request bodies and response schemas.
Build failure views expose typed runner causes. Unrecognized CLI codes
use `exit` and keep the publish exit code when available.

Every replica runs the session title loop. Each run claims the oldest session
with no title for 2 minutes, reads its first message, and writes its title
once, which sends the session's live notice. The loop runs again at once while
sessions wait. Else it polls every 30 seconds, and both starts wake the loop of
their replica after their transaction commits. With a title key, the worker
asks Claude Haiku 5.5 through `mkc-title-model` at most three times, with waits
of one and two seconds, or the `retry-after` seconds of the answer, at most ten.
After a refusal, after the last failed try, or with no title key, the title is
the first line of the first message, and the worker logs one warning for each
fallback after a model call, with the session ID and the cause but never the
key or the message.

`MKC_TITLE_KEY` is optional. It holds the Anthropic API key of the title calls.
An absent or empty value means no title key, and the API logs one line at
start. A value that is not 1 to 4,096 visible ASCII characters also means no
title key, with one warning at start that never holds the value. The API never
refuses to start for this setting. With no title key, every session gets the
first line of its first message as its title. The
[names and tabs contract](../../docs/protocol/cloud/agent-sessions-names-and-tabs.md#session-titles)
defines the title rules.

Optional billing verifies both seat prices once at startup. A failed seat
price check makes Checkout unavailable, omits the unverified amount and
prevents seat writes. A separate meter and overage price check enables overage
and the report worker. The metered line on subscriptions, which Checkout
carries and the seat worker adds, also needs `MKC_BILLING_OVERAGE_WRITES=true`;
while it is off, both writers get a disabled overage state and every other
reader keeps the result of the check. An unanswered overage
read leaves overage unavailable while a background verifier retries with
backoff. A field mismatch stays unavailable until restart. Billing reads are available to
owners and admins, Checkout and the Customer Portal are owner-only, and the
webhook stores the verified bytes before it returns 202. Workspace
deletion stops overage, waits for a report attempt in flight, and tries the
due reports while the overage price and meter are verified, before it cancels
a live subscription with a final invoice. Use `mkc-api requeue-overage-reports` to
make safe stopped reports due again through the database.

The publication upload exchange (plan, blob and completion), one-use
catalogue access grants and the six viewer reads are implemented over
`mkc-publications`. An access grant uses the user from a session, an OAuth
access token or a personal API key with `publications:read`. A failed attempt exposes its typed failure
code, an expired exact read returns 404, a share URL carries a validated
`catalogueScreen`, and an unsupported upload version returns HTTP 426 with the
message `Update Mokly to a release newer than 0.27.0, then publish again.` PR rows also carry required
boolean `fork`, from the shared domain repository rule. Foreign or missing
head/base IDs make it true. All authorized readers receive this fact,
independently of role, plan and build availability. Build upload grants
authorize the plan, blob and completion routes. Each request checks
persistent grant and build state before reading bytes. The API records only
answered outcomes, with atomic ranking across replicas and parallel blobs.
Publication receipts and viewer reads include nullable `buildId`; app screens
use their existing behavior. `GET /v1/health` is public, sets
`Cache-Control: no-store`, never issues a session, and returns the Cargo
version, the build revision and live migration readiness; pending migrations
return 503 `migrations-pending`.

`ApplicationFactory::create` returns an `Application` with three serving entry points.
The `serve` command uses `Application::serve`, which binds the `bind` setting.
`Application::serve_on` serves a `tokio::net::TcpListener` that the caller
already bound, in place of the `bind` setting. An embedding caller can bind
port 0 and write the bound address into the `api_origin` setting. No other
socket can then take the port before the API serves. `Application::serve_on_until`
accepts a shutdown future from the caller. All three entry points serve the same
routes, run the same workers and close live sockets during graceful shutdown.
Before they serve, all three also bind the internal screen listener of the
connect link at `MKC_CONNECT_INTERNAL_ADDRESS`, and a failed bind stops the
start with an error. The default `127.0.0.1:0` takes a free loopback port, so
an embedding caller and a test need no setting.

## Quick Start

```sh
scripts/cloud/dev-api.sh        # exports the local defaults below, then runs serve
scripts/cloud/dev-catalogue.sh  # the catalogue origin, in a second terminal
cargo run -p mkc-api -- --help
cargo run -p mkc-api -- migrate
cargo run -p mkc-api -- preview-seed --run local
cargo run -p mkc-api -- openapi
cargo xtask openapi
cargo xtask openapi --check
```

The binary has twelve commands. `serve` applies pending migrations and listens
on `MKC_BIND`. `migrate` applies them and exits. `openapi` prints the complete
OpenAPI 3.1 document as pretty JSON with a trailing newline; it needs no
serving configuration and writes no log lines. `prune` deletes retained
expired authentication records in bounded batches and logs the committed
counts; one more transaction then removes up to 1,000 finished builds after
`MKC_BUILD_RETENTION_SECONDS` (default thirty days). Last, a connect step
deletes the records of
[connected machines](../../docs/protocol/cloud/connected-machines-limits.md#retention):
expired codes, replaced or ended links and the heartbeat rows of replicas that
no link names. It uses the window of magic links,
`MKC_AUTH_LINK_RETENTION_SECONDS` (default seven days), commits bounded
batches within its own time budget, as
[Authentication retention](../../docs/protocol/cloud/persistence-transactions.md#authentication-retention)
says, and logs the code, link and replica counts. `prune-github` deletes
OAuth flow hashes after `MKC_GITHUB_OAUTH_RETENTION_SECONDS` (default one day
after expiry) and terminal webhook deliveries after
`MKC_GITHUB_DELIVERY_RETENTION_SECONDS` (default 30 days after receipt), and
logs both counts. `maintain-publications` recovers abandoned uploads, prunes
old failed attempts, removes expired catalogue and screen grants and collects
unreferenced objects. It keeps every ready publication and logs abandoned,
pruned, blob and orphan counts.
`publication-check-status` counts the publication and build check dead
letters and `billing-delivery-status` the failed billing deliveries.
`requeue-publication-check --event <event-uuid>`,
`requeue-build-check --build <uuid>` and
`requeue-billing-delivery --event <evt_…>` make one dead letter due again
without contacting the provider. `maintain-publications` also needs the
file-store settings; the other maintenance commands need database settings
only. No maintenance command loads mail, GitHub or catalogue-signing
credentials; see [Maintenance](../../docs/ops/maintenance.md) and
[Check recovery](../../docs/ops/check-recovery.md). Every command exits
nonzero on failure and never prints a secret.

Before `preview-seed`, stage `request.json`, `catalogue/plan.tar.gz` and the
catalogue blobs under `seed/<run>/` in the configured store. Use `local`
for a local run. Set the preview sign-in email and plan as below; the seed
needs no verifier.
Read `seed-status.json` and `seed-proof.json` in that folder for the result.
The command retries failed seed-folder requests for up to two minutes.

`cargo xtask openapi` writes `docs/api/openapi.json` and regenerates the app's
`packages/app/src/api/generated/schema.ts`. Commit both outputs. Never hand-edit
them. The `--check` mode compares regenerated bytes without rewriting either
file. The [API contract guide](../../docs/api/README.md) records the generator
pins and validation commands.

A local API needs Postgres 16 (the root `docker-compose.yml` or a native
instance) and these settings, which `scripts/cloud/dev-api.sh` exports with local
defaults:

- `MKC_ENV=development`, which allows the log mailer, loopback HTTP origins and preview sign-in. It also allows HTTP agent login endpoints on numeric loopback addresses.
- `MKC_DATABASE_URL`, `MKC_BIND`, `MKC_APP_ORIGIN` and `MKC_API_ORIGIN`, this API's own public origin, on which upload plans build their blob and completion URLs.
- `MKC_MAILER=log`; `postmark` needs `POSTMARK_FROM`, `POSTMARK_SERVER_TOKEN` and `MKC_SITE_ORIGIN`.
- `MKC_CATALOGUE_ORIGIN`, `MKC_CATALOGUE_SIGNING_KEY`, `MKC_FILE_STORE=local` and `MKC_FILE_STORE_ROOT`; the two launch scripts share the key in `.context/catalogue-signing-key` and the blob root in `.context/blobs`. Reset that directory and the development database together, because durability markers in one refer to objects in the other.
- `MKC_PREVIEW_SIGN_IN_EMAIL`, `MKC_PREVIEW_SIGN_IN_PLAN=team` and `MKC_PREVIEW_SIGN_IN_VERIFIER`, which the script derives from its local preview password in `.context/preview-password`.
- `MKC_DESKTOP_CLIENT=true`, which admits the desktop shell's `mokly-app://desktop` origin.
- Optional: the six `MKC_GITHUB_*` settings for the GitHub App, with `MKC_GITHUB_API_ORIGIN` and `MKC_GITHUB_WEB_ORIGIN` together pointing it at [`mkc-github-double`](../mkc-github-double/README.md) in development, `MKC_BILLING=stripe` with the Stripe secrets for billing and `MKC_BILLING_OVERAGE_WRITES=true` for its metered overage line, the cloud build group in [runner configuration](../../docs/protocol/cloud/cloud-build-runner.md#configuration), the branch sandbox group (`MKC_E2B_API_KEY`, `MKC_E2B_BRANCH_TEMPLATE`, `MKC_E2B_BRANCH_DEPLOYMENT_ID` and the optional `MKC_BRANCH_SANDBOXES_PER_PROCESS`, default 4), which needs the GitHub settings, and `MKC_CONNECT_INTERNAL_ADDRESS` (default `127.0.0.1:0`) and `MKC_CONNECT_LINKS_PER_PROCESS` (default 14) for the connect link.

[Environments](../../docs/ops/environment.md) owns the complete inventory with
each setting's deployment, default and limit. All HTTP requests use `/v1`;
[REST API](../../docs/protocol/cloud/rest-api.md) and the
[OpenAPI document](../../docs/api/openapi.json) hold the request and response
shapes, and [Deployment smoke checks](../../docs/protocol/cloud/deployment-smoke-checks.md)
the health probes.

## Development

Error rules:

- HTTP boundaries render errors with the public `rpc-error` crate, pinned by
  `rev` in `[workspace.dependencies]` with the `derive` and `axum` features.
  Never write an error envelope by hand.
- Each API crate has one top-level error enum that derives `RpcError`. Each
  variant maps to one standard `code` and one stable kebab-case `reason`.
  The reason is recorded in
  [REST API](../../docs/protocol/cloud/rest-api.md), and a test runs
  `validate_unique_reasons`.
- Domain and store crates keep their `thiserror` enums and never depend on
  `rpc-error`. The API crate maps their errors.

```sh
cargo test -p mkc-api
cargo test -p mkc-api --test viewer_tests -- --nocapture
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  cargo test -p mkc-api --test github_tests -- --nocapture
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  cargo test -p mkc-api --test billing_tests -- --nocapture
cargo clippy -p mkc-api --all-targets -- -D warnings
```

Contract tests check operation coverage, deferred markers, anonymous-read security markers,
declared reasons and required nullable fields. They also check that every
`ApiError` variant with `data` has its data type in the error schema, under
its reason. Endpoint fixtures validate every JSON response, including the
`data` of each error, against the operation's response schema and status.
Router tests exercise every documented method and path, wrong-method and
unknown-path envelopes, and typed construction errors for malformed contracts.
Command tests check typed construction for operations that use the standard
endpoint parser. They also check that each platform command reaches its handler.
The upload routes, the live channel and the two connect routes are outside that
check, because each has its own handler.

The GitHub suite starts [`mkc-github-double`](../mkc-github-double/README.md)
in-process and points the configured GitHub origins at it, so the production
provider composition runs against recorded answers over real HTTP.
The build API tests check roles, bearer scopes, refusals, history pagination,
log windows across attempts and cancellation races. The smoke test uses the
fake runner to request a branch build, poll its log and read its publication
in history.

The billing suite points the Stripe client at the loopback double of
`tests/billing/stripe_double.rs`. Its harness starts with the metered overage
writes off, as an unset `MKC_BILLING_OVERAGE_WRITES` does, so a test of the
metered line states the value with `Harness::start_with_overage_writes`.
`Harness::serve_one_seat_pass` starts a further API on the same database and
double and stops it after its first seat pass, so a test can check the seat
worker that the API composes.

The API's workers run beside each GitHub test and write the same rows as the
test's own transactions. A `Harness::queries` operation returns each store
error with `?`, as production callers do, so the store retries a
serialization failure. Do not unwrap a store result inside the operation: a
conflict with a worker then fails the test instead of retrying.

`github_tests` and `billing_tests` include the shared test server support,
`tests/support/server.rs`, with `#[path]`. Include it in the same way in each
new binary that runs a test server on a thread. The support binds the API
listener of each harness once. The harness reads the listener address for the
settings and hands the same socket to `Application::serve_on`.

The support runs each test server on its own thread. Before a test uses the
server, a ready check sends `GET /v1/session` through the contract client,
which validates the answer. When the server thread ends before the API
answers, the check fails with the server's own error. On drop, the support
signals stop and joins the thread. When the test thread already panics, the
drop reports a server panic without a second panic, so the test binary does
not abort. Otherwise, a server panic fails the test.

`RecordedStripe`, the billing suite's local Stripe double, stops and joins its
thread through the same support.

The GitHub suite runs a second API replica in a child process. The child binds
its own listener. It writes the address to a file in its temporary directory.
The parent waits for that address before it sends a request. The parent fails
when the child exits before it answers, or when the shared start allowance of
[`mkc-test-support`](../mkc-test-support/README.md) passes first. Each failure
keeps the output of the child.

Integration tests read `MKC_TEST_DATABASE_URL`, default
`postgres://postgres:postgres@localhost/mkc_test`, and need Postgres 16, the
`psql` client and Python 3 for the smoke tests. Each test runs in its own
`mkc-test-pg` scratch schema with its own temporary local blob store. An
unreachable database fails when `MKC_TEST_DATABASE_URL` or `CI` is set; only
an unconfigured developer machine skips, with a printed reason. Fixtures use
unique identities and no seed migrations. `cargo xtask openapi-lint` requires
a delivery fixture for every documented GitHub subscription; see the
[fixture conventions](./tests/fixtures/github/README.md). Session cookies are
Secure in development too, so open the app on `localhost` or local HTTPS.

The `build_template_tests` integration target verifies the operator template
probe with unimock by default. The explicit `live-build-template` feature adds
the credentialed E2B probe. It uses the same build provider factory, stages
the assertion script, streams it with one added environment entry and destroys
the candidate on success or failure. It changes no API route or worker behavior.
Run it only under [Build template](../../docs/ops/build-template.md).

The App browser suite follows one real build through `fake-build-api`, a
test-only Cargo example in `tests/browser_build/`. The example loads the
serving settings from the environment as `serve` does, then adds build
settings with unused fixture values. It composes this API through
`ConfiguredApplicationFactory`, with `RecordedBuildProviders` from
`github_tests` as the `BuildProviderFactory`. That factory gives the fake
runner in place of E2B. The example includes the runner's files with
`#[path]`. It serves the API through `Application::serve_on`.

In the example, the runner writes build output, then holds the upload until a
`POST /publish/{build}` reaches a second loopback listener. The example writes
that listener's origin to the file that `--control-address-file` names. So a
test checks the running build without a sleep. Then `build_exchange.rs`
uploads the released fixture through the running API's plan, blob and
completion routes with the build's upload token. The `serve` command has no
setting or test detection that selects the fake runner. The
[App guide](../../packages/app/cloud-builds.md) describes the browser side.

### Key Code

- [main.rs](./src/main.rs) and [cli.rs](./src/cli.rs) — the executable and its twelve commands; `cli.rs` parses and dispatches them and runs `openapi`, `preview-seed` and `serve`. `openapi` prints the document, and the other commands load the `mkc-config` settings and construct their dependencies.
- [cli_maintenance.rs](./src/cli_maintenance.rs) — `prune`, `prune-github`, `migrate` and `maintain-publications`, each loading only its database or database and file-store settings.
- [cli_recovery.rs](./src/cli_recovery.rs) — `publication-check-status`, `billing-delivery-status` and the three requeue commands, using database settings only.
- [maintenance/github.rs](./src/maintenance/github.rs) and [maintenance/factory.rs](./src/maintenance/factory.rs) — the bounded GitHub record retention service, and `PublicationMaintenanceFactory`, which composes Postgres and the shared publishing file store into the publication maintenance cycle.
- [maintenance/connect.rs](./src/maintenance/connect.rs) — `ConnectPruner` and `ConnectPrune`, the connect step of `prune`, which takes one cutoff from one clock reading and deletes codes, links and replicas in turn, one bounded batch in each transaction, until each kind returns a short batch or the time budget ends; `PruneReport` holds the committed counts.
- [preview_seed/factory.rs](./src/preview_seed/factory.rs) and [preview_seed/service.rs](./src/preview_seed/service.rs) — `PreviewSeedFactory` and `PreviewSeeder`, the configuration guard, shared server composition and ordered one-time seed.
- [preview_seed/identity.rs](./src/preview_seed/identity.rs), [preview_seed/upload.rs](./src/preview_seed/upload.rs) and [preview_seed/retry.rs](./src/preview_seed/retry.rs) — sample identity actions, captured ingestion and the injected storage retry budget.
- [publishing_storage.rs](./src/publishing_storage.rs) — shared local and GCS composition for immutable content and replaceable seed objects.
- [application.rs](./src/application.rs) defines `ApplicationFactory`, `SystemApplicationFactory` and `ConfiguredApplicationFactory`. The configured factory accepts GitHub, billing and build provider factories, a live relay and clock, `WorkerIntervals`, and `title_models`, the factory of the session title model, for embedded use. A test puts a GitHub token source double in its `github_tokens` field. Production leaves the field empty and uses the gateway's source.
- [application_composition.rs](./src/application_composition.rs) runs migrations, connects the store, selects the mailer, and composes the services and workers. It creates one connect link listener for each application, with a new replica ID, `HyperReplicaScreenClient` and the link cap of the settings. The login routes and the model gateway share one key ring.
- [application_server.rs](./src/application_server.rs) binds the connect internal listener, then serves it beside the router and runs the workers and the connect link listener's `maintain` loop. `serve` binds the configured address. `serve_on` uses a listener that the caller bound, and `serve_on_until` accepts the caller's shutdown signal. It nests the model gateway under `/gateway`, runs its login renewal, and runs the revoke loop with the gateway's `scoped_token_revoker`. Shutdown closes the live sockets, runs the connect link listener's `shut_down` beside the build hand-off, and then stops the gateway.
- [model_gateway/composition.rs](./src/model_gateway/composition.rs) — `ModelGateway`, `MoklyCredits` and `compose`: the `runner-sidecar` gateway with its Postgres stores, its usage sink, its turn issuer, the shared `GatewayTokenSource` and the Git credential route, composed only when `MKC_SECRET_KEYS` holds a key. `compose` takes the `UserTokens` provider, and `ModelGateway::router` nests the route and the gateway at `/gateway`; `assemble` composes it with a given login store and the route's `RouteParts`. `assemble` also builds the revoker of the route's scoped tokens from the same `RouteParts`, and keeps it as `ModelGateway.scoped_token_revoker`, so the route and its revoker cannot drift apart.
- [model_gateway/git_credential/route.rs](./src/model_gateway/git_credential/route.rs) — `router`, which mounts `POST /v1/git/credential` and sends every other path to the gateway's router as its fallback service.
- [model_gateway/git_credential/credentials.rs](./src/model_gateway/git_credential/credentials.rs) — `GitCredentials` and `DatabaseGitCredentials`, one Git credential request: the running turn of the token digest, the grant, the repository access rule, the starter's fresh user token, and the kept token or a new one.
- [model_gateway/git_credential/mint.rs](./src/model_gateway/git_credential/mint.rs) — `Mint`, which makes, seals and keeps a new scoped token in one blocking task, and revokes at once each new token that gets no row.
- [model_gateway/git_credential/answer.rs](./src/model_gateway/git_credential/answer.rs) — the `200` token answer with `Cache-Control: no-store`, the `204` of a turn with no grant, and the gateway's `401 turn_token_invalid` and `403 login_unavailable` bodies.
- [model_gateway/token_digest.rs](./src/model_gateway/token_digest.rs) — `token_digest`, the unpadded base64url SHA-256 that the issuer and the route share.
- [model_gateway/login_store.rs](./src/model_gateway/login_store.rs) — `PostgresLoginStore`, the gateway's `LoginStore`: it opens each stored login at each read, serves the Mokly key that `with_mokly_key` gives it, and marks the login of each refusal report; [model_logins.rs](./src/model_gateway/model_logins.rs) reads the model logins.
- [model_gateway/mokly_keys.rs](./src/model_gateway/mokly_keys.rs) — `MOKLY_CLAUDE_LOGIN_ID`, the hidden login of the Mokly key, `served_key`, which turns the `MKC_ANTHROPIC_API_KEY` setting into the served key and its start log line, and the `mokly key refused` line of each refusal of the key and of an invalid setting.
- [model_gateway/usage_sink.rs](./src/model_gateway/usage_sink.rs) — `MoklyUsageSink`, the gateway's `UsageSink`, which meters only the Mokly key and charges each answer to the payer of its request's hold, else to the turn's payer.
- [model_gateway/credit_hooks.rs](./src/model_gateway/credit_hooks.rs) implements `MoklyCreditHooks`, which holds credits for Claude message requests and closes holds for answers without a usage record. A refusal for spent credits calls [the credits stop](./src/agent_turns/credits.rs) before the gateway answers.
- [model_gateway/github_logins.rs](./src/model_gateway/github_logins.rs) — `GitHubApp` and the GitHub login reads, the renewal list and the refusal mark over the kept grants.
- [model_gateway/token_lease.rs](./src/model_gateway/token_lease.rs) and [token_lock.rs](./src/model_gateway/token_lock.rs) — the rotation lease of a grant, which a dropped wait or a dropped right gives back, and `GitHubTokenLock`, its compare-and-write save.
- [model_gateway/commit_author.rs](./src/model_gateway/commit_author.rs) — `commit_author`, the Git author of a member's turns from the member's GitHub identity.
- [github_token_source.rs](./src/github_token_source.rs) — `GitHubTokenSource`, the source of a fresh access token of a kept grant. [model_gateway/token_source.rs](./src/model_gateway/token_source.rs) — `GatewayTokenSource`, the production source, which asks the gateway with `Gateway::github_token`.
- [github_grant.rs](./src/github_grant.rs) — the sealed document of a grant and the associated data that binds it to the grant, the member and the GitHub account.
- [github/kept_grant.rs](./src/github/kept_grant.rs) — the grant that a sign-in or a connection keeps in its identity transaction.
- [agent_sessions/start_branches.rs](./src/agent_sessions/start_branches.rs) — `listStartBranches`: the query, the page and the `StartBranch` view.
- [agent_sessions/branch_list.rs](./src/agent_sessions/branch_list.rs) — `listAgentBranches`: the query, the page and the cursor of the project's agent branch list.
- [model_gateway/revocation_store.rs](./src/model_gateway/revocation_store.rs) — `PostgresRevocationStore`, the gateway's `RevocationStore` over the `agent_turns` rows.
- [model_gateway/keys.rs](./src/model_gateway/keys.rs) — `derive_keys`, which derives the Ed25519 turn-token keys from the first two keys of `MKC_SECRET_KEYS`.
- [model_gateway/issuer.rs](./src/model_gateway/issuer.rs) — `TurnCredentialIssuer` and its `TurnIssuer`, which signs one turn token for a `TurnLogin`, with a life of 2 hours 10 minutes from the caller's sampled start and no GitHub login, and writes its turn row, which keeps that start and names the starter's usable grant, in the caller's transaction. The credential names `gitCredentialUrl` only when the starter has such a grant; `mokly_credits()` says whether the gateway holds a Mokly key.
- [scoped_tokens/seal.rs](./src/scoped_tokens/seal.rs) — `TokenBinding`, `seal` and `open`: the seal of a turn's scoped GitHub token, bound to its row and its turn.
- [scoped_tokens/revoker.rs](./src/scoped_tokens/revoker.rs) — `DatabaseScopedTokenRevoker`, the `WorkerPass` of the revoke loop: one pass claims the due tokens, revokes each with `UserTokens::revoke`, and deletes or delays its row. `DatabaseScopedTokenRevoker` and its fields are `pub(super)`. `compose` takes the key ring and returns the revoker as an `Option<Arc<dyn WorkerPass>>`, built only with the GitHub settings; `model_gateway/composition.rs` calls it.
- [scoped_tokens/outcome.rs](./src/scoped_tokens/outcome.rs) — `outcome_class`, the class name of a failed GitHub call in the warnings of the route and the revoke loop.
- [scoped_tokens/revoke_loop.rs](./src/scoped_tokens/revoke_loop.rs) — `compose(revoker, clock, pause)`, which returns the `PollingLoop` named `scoped GitHub token revoke`. `application_server.rs` passes it the gateway's `scoped_token_revoker`, `TokioCheckClock` and `intervals.scoped_token_revoke`.
- [polling_loop.rs](./src/polling_loop.rs) — `WorkerPass`, one pass of a worker with `run_once` (mock `WorkerPassMock`), and `PollingLoop`, the shared polling loop with its `pass`, its injected `CheckClock` as `clock`, its `pause` and its `name`. The loop runs one pass on the blocking pool, logs `{name} task failed` when the pass fails or panics, pauses on the clock, and repeats. With no pass it waits forever.
- [model_gateway/renewal.rs](./src/model_gateway/renewal.rs) — `LoginRenewalLoop`, which runs the gateway's login renewal beside the other workers, and waits forever when the API has no gateway.
- [model_gateway/blocking.rs](./src/model_gateway/blocking.rs) — runs the synchronous store calls of both gateway stores on the blocking pool.
- [agent_logins/credential.rs](./src/agent_logins/credential.rs) — the sealed JSON document of each stored login kind, which the login routes write and the gateway opens.
- [secret_sealing.rs](./src/secret_sealing.rs) — `KeyRing`, which seals each stored login and grant with AES-256-GCM and opens it for the gateway.
- [application_shutdown.rs](./src/application_shutdown.rs) handles SIGTERM and Ctrl-C.
- [contract/document.rs](./src/contract/document.rs) — `ApiDoc` merges the area contracts, schema adapters, security schemes and deferred types.
- [contract/parameters.rs](./src/contract/parameters.rs) — shared header and pagination parameters for the operation stubs.
- [contract/responses.rs](./src/contract/responses.rs) — the shared `ErrorResponse` component for standard operation failures.
- [contract/session_cookie.rs](./src/contract/session_cookie.rs) — `SessionCookie`, which points every declared `Set-Cookie` response header at one shared component for the cookie attributes.
- [contract/account.rs](./src/contract/account.rs) — the browser session, sign-in and account contracts.
- [contract/metadata.rs](./src/contract/metadata.rs) — derives deferred operation markers from `Operation::implemented()` after the area merges.
- [contract/api_keys.rs](./src/contract/api_keys.rs) and [contract/publish_targets.rs](./src/contract/publish_targets.rs) — key creation, listing, revocation and publish-target lookup.
- OAuth discovery, browser approval, form exchange and revocation, and Signed-in apps use the Rust OpenAPI contract. [contract/oauth.rs](./src/contract/oauth.rs)
- The authorization check resolves session cookies, API keys and OAuth access tokens before applying the operation's scope. [request_authorization.rs](./src/request_authorization.rs)
- [contract/builds.rs](./src/contract/builds.rs) — the five cloud build contracts, including member-only reads with anonymous `not-found` transport.
- The project WebSocket operation and message components. [contract/live.rs](./src/contract/live.rs)
- WebSocket admission, hub and Postgres relay composition, and tracking of upgraded sockets. [live/handler.rs](./src/live/handler.rs)
- Live upgrade authorization and read-only credential and project rechecks. [live/access.rs](./src/live/access.rs)
- Socket message delivery, keepalive, and close codes. [live/socket.rs](./src/live/socket.rs)
- `src/contract/deferred/` — request and response types for comment and approval operations that return 503 until implemented.
- [contract/_tests_/response_validation.rs](./src/contract/_tests_/response_validation.rs) — the shared schema validator for unit and integration HTTP responses.
- [worker_intervals.rs](./src/worker_intervals.rs) — `WorkerIntervals`, the pause of each polling worker loop: the GitHub and billing webhook delivery loops, the check delivery loop, the build claim loop, the session title loop and the scoped token revoke loop. The default holds the production pauses: one second, five seconds, two seconds, 30 seconds and five seconds. The billing harness sets 20 ms for its delivery loop, and the GitHub harness sets 20 ms for its delivery, check delivery and build claim loops.
- [views/](./src/views/) — response schema modules preserve component names and required nullable fields beside the serde wire types.
- [router.rs](./src/router.rs) — `RouterFactory::build` registers document paths and methods by their `Operation` IDs from one in-memory `ApiDoc`, and grants credentialed CORS to exactly the admitted app and desktop origins.
- [request_body.rs](./src/request_body.rs) — reads each request body within its limit and checks its JSON or form content type. Agent routes report body errors after their credential check.
- [route_contract.rs](./src/route_contract.rs) — validates operation IDs, methods, duplicate routes and anonymous-read capabilities before registration.
- [operation.rs](./src/operation.rs) — `Operation`, the typed operation identifiers shared by the OpenAPI contract and dispatch.
- [operation_policy.rs](./src/operation_policy.rs) — implementation and authentication capabilities for the typed operation inventory; `Operation::anonymous_read()` names the reads that need no session, which the route contract compares with the document's GET security requirements.
- [dispatch.rs](./src/dispatch.rs) — `ApiDispatcher` uses `Operation::implemented()` to refuse deferred operations. Its `cookie` helper writes the `SameSite=Lax` session cookie. It answers `exchangeConnectCode` with `exchange_connect_code` in [connect/dispatch.rs](./src/connect/dispatch.rs), before any session, Origin or CSRF check.
- [route_scope.rs](./src/route_scope.rs) — `Operation::require_scope` applies the exhaustive route scope mapping to a verified credential.
- [preview_dispatch.rs](./src/preview_dispatch.rs) — preview password validation and admission. Admitted requests await one of two hash permits outside the blocking pool. The worker releases the permit when the password check ends.
- [configuration.rs](./src/configuration.rs) — `dispatch_target` gates preview sign-in, GitHub, billing and agent logins before handler validation. `GET /v1/configuration` reads from the same gate.
- [contract/configuration.rs](./src/contract/configuration.rs) — the OpenAPI contract for the public configuration answer.
- [connect/service.rs](./src/connect/service.rs) — `ConnectApi` and `ConnectService`: `create_code` issues the code of one sandbox start, and `exchange` reads the body with `Body::read`, takes admission from the persistent peer window in [admission.rs](./src/connect/admission.rs), refuses a body of another link version and runs the exchange transaction; its refusals are `connect::error::Error`, which [connect_error.rs](./src/connect_error.rs) maps to `ApiError`.
- [connect/exchange.rs](./src/connect/exchange.rs) — the one transaction that locks the code, reads the clock after the lock, checks the code, checks the project and the branch of the checkout, replaces the earlier link of the sandbox, stores the new link and uses the code.
- [connect/input.rs](./src/connect/input.rs) — `Body::read` parses the exchange body with `ExchangeRequest::parse` of [`mokly-link`](../mokly-link/README.md), which reads `linkVersion` first. It refuses an invalid version 1 body with `InvalidInput`, and it gives a body of another version as `Body::OtherVersion`, whatever its other fields.
- [contract/connect_request.rs](./src/contract/connect_request.rs), [connect/views.rs](./src/connect/views.rs) and [contract/connect.rs](./src/contract/connect.rs) — `ExchangeRequest`, the schema of a version 1 exchange body, whose `linkVersion` can be any positive integer, `LinkGrant`, its answer, whose `Debug` output shows no field, and the `exchangeConnectCode` and `openConnectLink` contracts with their declared reasons. The exchange contract takes its schemas from both.
- [connect_error.rs](./src/connect_error.rs) — `ConnectError`, the reasons of a refused code, an unaccepted link version and a refused link token, and the maps of `connect::error::Error` and `UpgradeError` to `ApiError`.
- [connect_tests.rs](./tests/connect_tests.rs), with its modules in [tests/connect/](./tests/connect/) — the Postgres tests of the connect routes. Direct `ConnectService` exchanges check the order of the refusals, the peer window, the exclusive expiry, one code sent by two exchanges at once, a code that expires while its exchange waits for the row lock in [expiry_lock_tests.rs](./tests/connect/expiry_lock_tests.rs), a code whose sandbox record is missing, ended or bound to another project or branch, the replacement of the earlier link, and the rollback of an exchange that fails after its first write. [record_fixture.rs](./tests/connect/record_fixture.rs) gives each test sandbox a record on an agent branch of its own.
- [exchange_http_tests.rs](./tests/connect/exchange_http_tests.rs) and [link_http_tests.rs](./tests/connect/link_http_tests.rs) — the answers of the full API over HTTP. The exchange gives a link grant without a session, and it refuses a bad body, an unsupported version, an unknown code, a checkout that does not match the code and a full peer window. The upgrade answers 101 and marks the link online, and it refuses a `HEAD` upgrade, the token of a replaced link and an upgrade to a full replica. [application_fixture.rs](./tests/connect/application_fixture.rs) serves the full API with a fixed clock, and [machine_fixture.rs](./tests/connect/machine_fixture.rs) holds the machine peers and the link state waits that the upgrade tests and the listener tests share.
- [connect/link/mod.rs](./src/connect/link/mod.rs) and [connect/link/handshake.rs](./src/connect/link/handshake.rs) — `LinkListener` with `RunnerHandler`, `HeldLink`, `LinkTimings` and `LinkListenerOptions`, and `ConnectLinkListener`: `from_store` builds the listener, `bind_internal` binds the internal route, and `upgrade` checks the request, admits the socket, looks up the token, answers 101 and starts the socket task. [connect/link/error.rs](./src/connect/link/error.rs) holds `UpgradeError`.
- [agent_runners/composition.rs](./src/agent_runners/composition.rs) builds the runner handler, command writer and wake registry.
- [agent_runners/handler.rs](./src/agent_runners/handler.rs) serves each runner channel, denies committed secret requests and signals the projector after a committed event.
- [agent_runners/diff.rs](./src/agent_runners/diff.rs) matches file diff replies to reads on the same runner channel. [Diff routing](./src/connect/link/diff.rs), the [replica client](./src/connect/link/diff_client.rs) and the [internal route](./src/connect/link/internal_diff.rs) carry those reads across replicas.
- [agent_runners/commands.rs](./src/agent_runners/commands.rs) queues a turn command in the caller's transaction. [agent_runners/seal.rs](./src/agent_runners/seal.rs) encodes the binding and seals and opens the protocol bytes.
- [agent_runners/wakes.rs](./src/agent_runners/wakes.rs) dispatches live relay notices. [agent_runners/pump.rs](./src/agent_runners/pump.rs) reads waiting commands and starts each independent send or per-thread queue.
- [connect/link/route.rs](./src/connect/link/route.rs) — `open`, the answer of the upgrade route, which calls `upgrade` and renders each `UpgradeError` in the `rpc-error` envelope. The router and the listener tests use it.
- [connect/link/task.rs](./src/connect/link/task.rs), [connect/link/registry.rs](./src/connect/link/registry.rs) and [connect/link/check.rs](./src/connect/link/check.rs) — the socket task, which wraps the upgraded connection with `mokly_link::socket::server`, runs it from the host connection to the release of its claim and keeps its admission until it ends, the local registry that admits sockets under the cap until the stop and closes the earlier socket of a link, and the periodic check that chooses the close code.
- [connect/link/status.rs](./src/connect/link/status.rs), [connect/link/status_queue.rs](./src/connect/link/status_queue.rs), [connect/link/status_writes.rs](./src/connect/link/status_writes.rs), [connect/link/status_unusable.rs](./src/connect/link/status_unusable.rs) and [connect/link/channels.rs](./src/connect/link/channels.rs) — the status channel that receives the status lines, the queue that keeps the latest unsaved value of each type, the writer that saves each type at most once each second under the socket's claim with retries, the count of the unusable status values of a socket with its two log lines, and the runner channel, with the backoff that both channels use before they open again.
- [connect/link/maintenance.rs](./src/connect/link/maintenance.rs) — `maintain`, the heartbeat with the internal address, the stale sweep and the end step every 30 seconds, and `shut_down`, which refuses each new upgrade, stops the internal route, closes every socket and waits within a time bound for the admitted upgrades and sockets to end.
- [screen_request.rs](../mkc-session-host/src/screen_request.rs) defines the request parts that can reach a connected sandbox.
- [connect/link/screen.rs](./src/connect/link/screen.rs) — `screen`, which sends a screen request on the socket that this replica holds, or else to the internal route of the replica that the link record names.
- [connect/link/internal.rs](./src/connect/link/internal.rs) binds the HTTP/1.1 internal screen route and passes requests to the local socket.
- [replica_client.rs](../mkc-session-host/src/replica_client.rs) sends screen requests to the replica that holds the link. [screen_failure.rs](../mkc-session-host/src/screen_failure.rs) defines the route's error markers.
- [agent_sessions/screen_grant.rs](./src/agent_sessions/screen_grant.rs) issues the one-use credential for `POST /v1/projects/{projectId}/agent-branches/{branchId}/screen-grants`. The route admits any project member. [contract/screen_grants.rs](./src/contract/screen_grants.rs) defines the response schema.
- [connect/link/records.rs](./src/connect/link/records.rs) — `LinkRecords` and `StoreLinkRecords`, the blocking store boundary of the listener, the screen route read included: each read runs through `Store::read` and each write through `Store::autocommit`, on the blocking pool.
- [tests/connect/listener/](./tests/connect/listener/) — the Postgres test, a module of `connect_tests.rs`, that runs the host and machine roles of `mokly-link` over loopback, through a test router whose upgrade route calls `open` on a listener with short timings: screen streaming and the field allow list, the status and runner channels, claims across sockets and replicas, screen requests through another replica after a restart, the 405 of the machine to `CONNECT` through either replica, a failed internal bind, the 1001 close at shutdown, the 503 of an upgrade after it, and the close of a link that a newer exchange replaced, whose sandbox ended or whose project was deleted.
- [health.rs](./src/health.rs) — `DatabaseHealth`, the migration readiness read at startup and after a five-second cache expiry; concurrent callers share one refresh.
- [error.rs](./src/error.rs) — `ApiError`, the one point that maps authentication, platform, store, upload, GitHub, build and connect outcomes to the `rpc-error` envelope, with the delegated [github_error.rs](./src/github_error.rs), [upload_error.rs](./src/upload_error.rs), [build_error.rs](./src/build_error.rs), [connect_error.rs](./src/connect_error.rs) and [sign_in_error.rs](./src/sign_in_error.rs) reason catalogues; `SignInError` holds the magic-link refusals, and `UploadError::UnsupportedVersion` carries the fixed 426 message.
- [error_data.rs](./src/error_data.rs) — the typed `data` of conflict and precondition refusals; [contract/reason_data.rs](./src/contract/reason_data.rs) pairs each type with the reasons that carry it, and [contract/error.rs](./src/contract/error.rs) documents the envelope as one closed variant per data type, keyed by `reason`.
- [response.rs](./src/response.rs) — renders a reply or an error. `reason_status` gives the HTTP status of each reason: the reason's own status where it has one, or else the standard status of its code. The renderer, the catalogue test and the severity test use it, and the [reason catalogue](../../docs/protocol/cloud/rest-api.md#reason-catalogue) gives each status. `failure` also writes that status into the `rpc-error` log record of the response, so the error log gives the status that the caller received.
- [platform/error.rs](./src/platform/error.rs) — the platform policy contract: authorization, lifecycle and validation outcomes, separate from the store's query failures.
- [platform/service.rs](./src/platform/service.rs) — runs each platform command in one transaction and executes the effects the command recorded, such as the invitation mail, only after the commit.
- [platform/initial_plan.rs](./src/platform/initial_plan.rs) — preview-account workspace defaults.
- [platform/projection.rs](./src/platform/projection.rs) — the pure projections of store rows to the API views; the API and the product say workspace, while the store, the domain identifiers and the database keep the organization persistence name, so this module maps the store's `Organization` row to the `Workspace` view.
- [platform/policy.rs](./src/platform/policy.rs) — the transactional role authorization shared by every platform command; `src/platform/_tests_/authorization_tests.rs` compares the executed matrix with the Roles table of `platform-model.md`.
- [platform/members.rs](./src/platform/members.rs) — membership and invitations; `INVITATION_LIFETIME_DAYS` names the seven-day lifetime once for the stored invitation and the email copy, and the invite command records the mail as a transaction effect.
- [project_input.rs](./src/project_input.rs) and [platform/project_creation.rs](./src/platform/project_creation.rs) — the closed creation alternatives, shared duplicate rule, and optional installed repository link.
- [github/listing.rs](./src/github/listing.rs) and [github/listing_input.rs](./src/github/listing_input.rs) — member-scoped installation lists with suspended rows and the optional workspace filter.
- [github/config_paths.rs](./src/github/config_paths.rs) and [github/config_detection.rs](./src/github/config_detection.rs) — config path detection: the authorization read before the GitHub branch and tree reads, and the pure match, order, 20-path cap and completeness rules.
- [platform/slugs.rs](./src/platform/slugs.rs) — the available slug suggestions, derived without exposing the incumbent.
- [publishing.rs](./src/publishing.rs) — `SystemPublishingFactory`, which composes the file store, the one stored-index reader that completion, the viewer and check delivery share, the contract validator, the upload memory budget, the ingest and access services and the viewer from `PublicationSettings`.
- [upload.rs](./src/upload.rs) with the [plan](./src/upload_plan.rs), [blob](./src/upload_blob.rs), [blob decoder](./src/upload_blob_decode.rs) and [completion](./src/upload_complete.rs) handlers — `UploadHandler` and `StreamingUpload`, the bearer-authenticated plan, raw or gzip Blob, and completion routes that verify bodies within the shared byte budget.
- [viewer/service.rs](./src/viewer/service.rs) — `ViewerService` runs the six viewer reads and pages their rows. It loads the accepted catalogue index through the shared `StoredIndexReader`, then rechecks access and publication retention.
- [session_titles/](./src/session_titles/) — the session title job: [worker.rs](./src/session_titles/worker.rs) claims, titles and writes one session, [tries.rs](./src/session_titles/tries.rs) holds the tries and their waits behind a `Sleeper`, [runtime.rs](./src/session_titles/runtime.rs) is `TitleWorkerLoop`, the loop with its 30-second poll and the wake from both starts, and [composition.rs](./src/session_titles/composition.rs) builds the job from the title key, with no model when no key is set.
- [Agent session service](./src/agent_sessions/service.rs) checks project membership and dispatches session actions. [Session starts](./src/agent_sessions/starts.rs) create branches, sessions and first messages in one transaction. [Session writes](./src/agent_sessions/writes.rs) process sends and stops in the same transaction as their commands and log events. In [branch sandboxes](./src/agent_sessions/sandboxes.rs), `with_sandbox_step` runs the route's own write of each start and message in the sandbox step of its branch, which inserts or resumes the branch's sandbox record, and `report_reader` records reader reports. [The sandbox place](./src/agent_sessions/sandbox_place.rs) pauses the idlest unpaused sandbox or builds the `agent-sandbox-limit` refusal. [Branch names](./src/agent_sessions/names.rs) make a branch name, check a proposed name against the rule and propose a free name. [Session tabs](./src/agent_sessions/tabs.rs) hide and show a tab for the reader. [Session credits](./src/agent_sessions/credits.rs) give `AgentSessionCredits`, the credit facts of the reader's own sessions and their `pool`, `overage`, `spent` and `trial` union, which maps billing's `TeamCreditState` on Team, and `shows_credits`, which checks the starter and the newest stored turn's login. Each start wakes the title loop of its replica after its commit. The [session operation contracts](./src/contract/agent_sessions.rs), the [tab contracts](./src/contract/agent_session_tabs.rs), the [name suggestion contract](./src/contract/agent_branch_names.rs), the [reader report contract](./src/contract/agent_branch_readers.rs) and the [branch list contract](./src/contract/agent_branch_list.rs) define the thirteen routes and their reasons. [Session views](./src/agent_sessions/views.rs) give the branch view with `onGitHub`, `pullRequest` and its `sandbox` view, and `AgentSessionView`, which takes its credits type as a parameter. [The busy session](./src/agent_sessions/busy_session.rs) gives `BusyAgentSession`, the session of each busy row of `agent-sandbox-limit`: the session fields of `AgentSession` with a `credits` that is always null. The start answers keep `AgentSession`. The [event views](./src/agent_sessions/event_views.rs) give the tagged event union, including sandbox and turn events.
- [Agent turn service](./src/agent_turns/service.rs) selects the login, starts and steers turns, and records stops and ends. [Turn admission](./src/agent_sessions/admission.rs) checks the starter's effective project role and the locked workspace plan for every turn start. [The session composition](./src/agent_sessions/composition.rs) connects the service to the gateway issuer and runner command queue.
- [Receipt projection](./src/agent_turns/projection/apply.rs) writes session events and advances the runner's cursor in one transaction. It uses the [runner's display copies](./src/agent_turns/projection/display.rs) for paths when available. The [batch writer](./src/agent_turns/projection/writes.rs) records the source receipt on the turn when it publishes a main turn's runner end. It also settles unused and refused messages.
- [Turn dispatch](./src/agent_turns/dispatch.rs) checks current admission before it selects a login for waiting messages. If either check refuses, dispatch assigns the messages to a failed turn in the session log. [Turn workers](./src/agent_turns/runtime.rs) run these passes on each replica with a key ring.
- [Turn time limits](./src/agent_turns/time_limits.rs) queue stops at the turn cap and call the shared finalizer at token expiry.
- [Sandbox turn actions](./src/agent_turns/sandbox_stops.rs) finalize turns at a minutes pause, record end or token expiry. [Receipt catch-up](./src/agent_turns/projection/catch_up.rs) uses the same batch writer before any fallback end. A savepoint lets the finalizer continue when one runner's receipts fail to project.
- [agent_sessions/pull_request/](./src/agent_sessions/pull_request/) — `openAgentBranchPullRequest`. [service.rs](./src/agent_sessions/pull_request/service.rs) runs the blocking checks of the role, the branch, the repository access rule and the reader's kept grant. [open.rs](./src/agent_sessions/pull_request/open.rs) takes the fresh token, runs the press and stores GitHub's answer. [flow.rs](./src/agent_sessions/pull_request/flow.rs) holds the GitHub calls of one press: at most two creates, the reads of the start branch's merged pull requests and of the agent branch's open pull request, and the compare. [refusal.rs](./src/agent_sessions/pull_request/refusal.rs) maps every refusal to its answer, with the reasons of [agent_session_error.rs](./src/agent_session_error.rs), and [title.rs](./src/agent_sessions/pull_request/title.rs) makes the title. The [contract](./src/contract/agent_pull_requests.rs) defines the route.
- [agent_sessions_dispatch.rs](./src/agent_sessions_dispatch.rs) and [dispatch_outcome.rs](./src/dispatch_outcome.rs) — `AdmittedPullRequest` and `DispatchOutcome`, which hand an admitted press of Open pull request from the blocking phase to its async finish. The finish answers 201 for a new pull request and 200 for an open one.
- [File diff service](./src/agent_sessions/file_diff/service.rs) checks the session, receipt and link in a read-only transaction, then makes the runner request. The [file diff contract](./src/contract/agent_file_diffs.rs) defines the route and its outcomes.
- [github/pull_observation.rs](./src/github/pull_observation.rs) — `record`, the stored observation of a pull request, which the `pull_request` handler and Open pull request share.
- [viewer/snapshot.rs](./src/viewer/snapshot.rs) — the one read transaction: project access first, so a denied read performs no viewer query, then the typed rows with one lookahead row past the limit.
- [viewer/cursor.rs](./src/viewer/cursor.rs) — the opaque viewer cursor, versioned JSON encoded as lowercase hexadecimal, which binds the operation scope, project, publication and history filters to the last row's complete ordering key and is rejected on any mismatch.
- [viewer/input.rs](./src/viewer/input.rs) — strict per-operation query parsing: single keys only, the 2048-byte `branch` filter, `limit`, `cursor` and the `catalogueScreen`, `viewport` and `scheme` share selection as an `EntryPath` and two enums.
- [viewer/share_validation.rs](./src/viewer/share_validation.rs) — validates a share selection against the stored screen/view selections through the indexed existence query, without opening an artifact.
- [viewer/projection.rs](./src/viewer/projection.rs) — the pure projections of rows and index screens to the API views, including `failureCode`, the Changes state and the `catalogueScreen`, `viewport`, `scheme` key order of a share URL. Its `pull_state` and `pull_request_url` give the state and the URL of a pull request to the viewer and the agent branch read, and the builds use the same URL.
- [viewer/publication_state.rs](./src/viewer/publication_state.rs) — maps stored publication states and failures to API enums.
- [builds/service.rs](./src/builds/service.rs) — member-only build reads and scheduling.
- [builds/views.rs](./src/builds/views.rs), [builds/state.rs](./src/builds/state.rs) and [builds/step.rs](./src/builds/step.rs) — build schemas and API-owned value mappings, with a nullable `BuildStep`.
- [builds/history.rs](./src/builds/history.rs) — derives tagged history entries and closes their variant schemas without repeating their fields.
- [build_providers.rs](./src/build_providers.rs) and [build_runtime.rs](./src/build_runtime.rs) — build composition and loops.
- [branch_providers.rs](./src/branch_providers.rs) and [sandbox_runtime.rs](./src/sandbox_runtime.rs) — `BranchProviderFactory` with `SystemBranchProviderFactory`, the E2B composition of the branch sandboxes, and the composition and the shutdown hand-off of the branch sandbox worker; [connect/codes.rs](./src/connect/codes.rs) makes `ConnectService` the worker's `ConnectCodeIssuer`. The [wiring test](./src/agent_sessions/_tests_/sandbox_worker_tests.rs) serves the API with a provider double.
- [check_runtime.rs](./src/check_runtime.rs) — check batches and their polling loop.
- [billing/service.rs](./src/billing/service.rs) — `BillingService` and `DatabaseBillingService` handle billing reads, owner-only Checkout and Portal sessions, and webhook acceptance.
- [billing/agent_pool.rs](./src/billing/agent_pool.rs) — the pool returned by the billing read and the owner-only overage-limit write.
- [billing_services.rs](./src/billing_services.rs) — startup verification and composition of billing policy and workers; `metered_writes` gives Checkout and the seat worker the shared overage state only while `MKC_BILLING_OVERAGE_WRITES` is on.
- [billing_providers.rs](./src/billing_providers.rs) — `BillingProviderFactory` and `SystemBillingProviderFactory`, the composition of the Stripe transport, the short-deadline verification transport and the signature verifier.
- [github_providers.rs](./src/github_providers.rs) — `GitHubProviderFactory` and `SystemGitHubProviderFactory`, the composition of the `mkc-github` adapters against GitHub's official origins. `GitHubProviders.user_tokens` holds the App's scoped-token and revoke calls, which [github_composition.rs](./src/github_composition.rs) passes on as `GitHubServices.user_tokens`.
- [github/policy.rs](./src/github/policy.rs) — flow-bound session rechecks for connected and installation flows; it compares the CSRF token in constant time with `subtle::ConstantTimeEq`.
- [github/reconciliation.rs](./src/github/reconciliation.rs) — `Snapshot`, the current installation state (`Available` or `Removed`) that lifecycle handlers fetch outside the delivery transaction and apply atomically; binding permits several accounts per workspace and rejects a different workspace's installation.
- [github_worker/worker.rs](./src/github_worker/worker.rs) — `DeliveryWorker` and `GitHubWorker`, which claim one due delivery under a five-minute lease, apply its prepared effects and schedule the retry; [github_runtime.rs](./src/github_runtime.rs) and [billing_runtime.rs](./src/billing_runtime.rs) are the in-process polling loops of the GitHub delivery, billing delivery and seat workers.
- [tests/support/server.rs](./tests/support/server.rs) — the shared test server support, which binds the API listener of each harness once and owns each test server thread through its ready check, stop and join.
- [tests/github/build_provider.rs](./tests/github/build_provider.rs) and [tests/github/build_exchange.rs](./tests/github/build_exchange.rs) — `RecordedBuildProviders`, the fake build runner that `github_tests` and `fake-build-api` share, with its optional per-build upload gate, and its upload of the released fixture through the running API's upload exchange.
- [tests/browser_build/example.rs](./tests/browser_build/example.rs) and [tests/browser_build/server.rs](./tests/browser_build/server.rs) — `fake-build-api`, the test-only Cargo example that serves this API with the shared fake runner for the App's real-build spec, and the loopback listener that releases each held upload.

### Related Docs

- [REST API](../../docs/protocol/cloud/rest-api.md), [REST API surface](../../docs/protocol/cloud/rest-api-surface.md), [REST requests and responses](../../docs/protocol/cloud/rest-transport.md) and [REST trusted proxies](../../docs/protocol/cloud/rest-proxies.md)
- [API contract guide](../../docs/api/README.md)
- [Platform model](../../docs/protocol/cloud/platform-model.md)
- [Authentication](../../docs/protocol/cloud/auth-sessions.md), [OAuth server](../../docs/protocol/cloud/oauth-server.md), [preview sign-in](../../docs/protocol/cloud/preview-sign-in.md) and [callback landings](../../docs/protocol/cloud/auth-callbacks.md)
- [Desktop application](../../docs/protocol/cloud/desktop-app.md)
- [Connected machines](../../docs/protocol/cloud/connected-machines.md), the [Mokly connect link](../../docs/protocol/mokly-connect-link.md) and the [connect routes](../../docs/protocol/cloud/rest-api.md#connect-routes)
- [GitHub App](../../docs/protocol/cloud/github-app.md), [GitHub App requests](../../docs/protocol/cloud/github-app-requests.md) and [GitHub sign-in](../../docs/protocol/cloud/github-sign-in.md)
- [Changes check](../../docs/protocol/cloud/changes-check.md)
- [Cloud builds](../../docs/protocol/cloud/cloud-builds.md), [Cloud build runner](../../docs/protocol/cloud/cloud-build-runner.md) and [Cloud build API](../../docs/protocol/cloud/cloud-build-api.md)
- [Billing](../../docs/protocol/cloud/billing.md) and [Billing workers](../../docs/protocol/cloud/billing-workers.md)
- [Publication ingest](../../docs/protocol/cloud/publication-ingest.md) and [Publication upload exchange](../../docs/protocol/cloud/publication-upload-exchange.md)
- [Viewer read model](../../docs/protocol/cloud/viewer-read-model.md)
- [Retention](../../docs/protocol/cloud/retention.md) and [Authentication retention](../../docs/protocol/cloud/persistence-transactions.md#authentication-retention)
- [Agent sessions](../../docs/protocol/cloud/agent-sessions.md), [Agent sessions: routes](../../docs/protocol/cloud/agent-sessions-routes.md), [Agent sessions: the pull request route](../../docs/protocol/cloud/agent-sessions-pull-request-route.md) and [Agent sessions: branch sandboxes](../../docs/protocol/cloud/agent-sessions-sandbox.md)
- [Agent logins](../../docs/protocol/cloud/agent-logins.md) and [Model gateway](../../docs/protocol/cloud/model-gateway.md)
- [Agent usage: notices](../../docs/protocol/cloud/agent-usage-notices.md)
- [Persistence boundaries](../../docs/protocol/cloud/persistence-boundaries.md)
- [Deployment smoke checks](../../docs/protocol/cloud/deployment-smoke-checks.md)
- [GitHub App manual smoke](../../docs/ops/github-app-smoke.md), [Publish smoke](../../docs/ops/publish-smoke.md), [Build template](../../docs/ops/build-template.md), [Maintenance](../../docs/ops/maintenance.md) and [Check recovery](../../docs/ops/check-recovery.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
- [Architecture: the API](../../docs/architecture/cloud-api.md) — the API process, the services that own each record, the workers that it runs, and its composition root.
- [Architecture: branch sandboxes](../../docs/architecture/cloud-branch-sandboxes.md) — the branch sandbox worker, its jobs, passes and reconciler, and the connect link.
