# mkc-api

The Mokly Cloud platform REST API: the `mkc-api` binary and the application
factory behind it. The crate is the composition root of the platform. It wires
the services (`mkc-auth`, `mkc-publications`, `mkc-billing` and the platform,
GitHub, build and viewer services defined here) to the adapters
(`mkc-store-pg`, `mkc-email-postmark`, `mkc-github`, `mkc-billing-stripe`,
`mkc-build-sandbox` and the file stores), serves every `/v1` operation, maps
every outcome to HTTP, and runs the GitHub delivery, check delivery, build,
billing delivery and seat workers in the same process. Use the binary for
local development and deployments, or `ApplicationFactory` to embed the server
in a test. It serves no app pages and no publication HTML;
`mkc-catalogue-server` is the catalogue origin.

## Responsibilities

Serve authenticated accounts, preview sign-in, workspaces, invitations,
projects, grants, billing, publishing tokens, GitHub App integration,
publication uploads, viewer reads, cloud builds, the connect links of branch
sandboxes and the operator reads; deliver Changes checks; and derive the
OpenAPI document from the Rust boundary types.

## What This Crate Does

`preview-seed --run <run>` seeds one preview run through the authentication
service, platform actions and publication ingest. It loads the serving
settings and requires configured preview sign-in before any write. It reads
the captured catalogue from the run's seed folder. It reads envelope 3 and
seeds `mokly.config.json`. It always attempts token
revocation after token creation. After a valid request, it writes the final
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
billing) whose runtime configuration is incomplete, returns
`operation-unavailable` from the dispatcher before Origin, CSRF or body
validation. The public `GET /v1/configuration` reports which of these
optional configurations the API has, from the same configuration as that
gate. Synchronous services and Diesel queries run on the blocking pool.
`ApiError` is the one translation of authentication, platform policy, store,
upload, GitHub, build, billing and connect outcomes into the pinned `rpc-error`
envelope; the reason catalogue in [REST API](../../docs/protocol/cloud/rest-api.md)
is the contract. Client failures (4xx) log at warn and internal or unavailable
failures (5xx) at error, each correlated with the echoed `X-Request-ID`.

`GET /v1/live/projects/{projectId}` opens a project WebSocket for an authorized
member. The API starts one hub with the Postgres relay when it begins serving.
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

Email, desktop grant and GitHub authentication persist the domain-validated `returnTo`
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

Every session answer carries `operator`: `true` when the account's normalized
email is on the `MKC_OPERATOR_EMAILS` list of `Settings.operators`. The flag
grants nothing. Five reads under `/v1/operator/` serve the
[operator section](../../docs/protocol/cloud/operator-section.md): the overview,
and the lists and details of every account and every workspace. The
dispatcher sends each one through `OperatorGate`, the operator check, before it
reads the path ID or the query. The check admits a session credential only
when its account is on the list. It answers `not-found` to a request without a
credential, to an unknown, revoked or expired session and to every other
account, whatever the path ID or the query, and it keeps an authentication
failure internal. The router's method and body checks still answer first, as on
every route. Each admitted read then writes one log line through
`Operator::log_read`: the operator's user ID, the operation and the target IDs,
with no email and no search text. The two lists take `search`, `cursor` and
`limit` and run newest first by creation. An empty or blank search means no
search, any other search is used as given, and a cursor is valid only for its
list and its search. The two detail reads and the overview take no query. An
account's `lastActiveOn` is its last-active UTC day, and `null` before the
account records session activity. The workspace detail holds records only: its
members, GitHub accounts and projects, and its 10 newest builds and 10 newest
publications, with no publication content. The overview counts its totals at
the read, ends each window of 7, 30 or 90 days at the read, and returns the
newest 90 days that the daily counts command stored, newest first.

`MKC_DESKTOP_CLIENT=true` admits `mokly-app://desktop` beside the public app
origin for public authentication and authenticated mutations. Both origins
receive credentialed CORS with an exact echo and `Vary: Origin`. Every other
origin receives no CORS grant. Every admitted Origin receives the ordinary
email link on the public app origin. Desktop grant, magic-link, preview and
GitHub exchanges, session rotation and
sign-out choose `SameSite=None` for the admitted desktop request and `Lax`
for the app request. All other cookie attributes stay the same. The flag
defaults to `false`; `scripts/cloud/dev-api.sh` defaults it to `true`. Public share,
billing, GitHub and viewer addresses still use the configured public app
origin. The `desktop_origin_tests` integration suite checks both flag states
against the running binary, Postgres and log mailer. It also checks that an
invalid desktop grant returns `desktop-grant-invalid` with the desktop CORS echo.

The public `connect` module holds `ConnectService`. `create_code` stores the
SHA-256 of a new one-use code for one sandbox start and returns its plaintext
once. `exchange` takes the raw body and the selected peer IP of an exchange,
runs the checks of
[connected machines](../../docs/protocol/cloud/connected-machines.md#exchange)
in their order, replaces the earlier link of the sandbox and returns a new
link token, the link URL on the API origin, the app origin as the host origin
and the app URL of the branch. The exchange reads the clock after it locks the
code row, so a code that expires while the exchange waits for the lock is
refused. The exchange sees the end of a sandbox only through the end of the
sandbox's current link, so the code of a sandbox that ends before its first
exchange keeps working until it expires. `POST /v1/connect/exchange` reaches
`exchange` through the dispatcher, before any session, Origin or CSRF check.
`ApiError` gives each refusal its reason of the
[connect routes](../../docs/protocol/cloud/rest-api.md#connect-routes). No
production code calls `create_code` yet.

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
a `RunnerHandler`. The production composition sets no handler yet. Every 30
seconds, the socket runs
[the link's own check](../../docs/protocol/cloud/connected-machines.md#the-links-own-check).
The check closes the socket with 4403 `sandbox ended` or `project deleted`,
with 4409 `replaced by a newer exchange`, or with 1001 when another socket or
the stale sweep took the claim. A check that cannot read the database keeps
the socket open. A new socket of the same link on the same replica closes the
earlier socket with 1001. When a socket ends, it releases its claim. Its link
then goes offline, unless a newer claim holds the row.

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
listing, repository listing and signed webhook acceptance; the durable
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
Build failure views expose typed runner causes. Unrecognized CLI codes
use `exit` and keep the publish exit code when available.

Optional billing verifies both catalogue prices once at startup; when a price
fails verification the API keeps serving but refuses Checkout, omits the
unverified amount and starts no seat writer. Billing reads are available to
owners and admins, Checkout and the Customer Portal are owner-only, and the
webhook stores the verified bytes before it returns 202. Workspace
deletion cancels a live subscription before its transaction.

The publication upload exchange (plan, blob and completion), one-use
catalogue access grants and the six viewer reads are implemented over
`mkc-publications`: a failed attempt exposes its typed failure code, an
expired exact read returns 404, a share URL carries a validated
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

The binary has thirteen commands. `serve` applies pending migrations and listens
on `MKC_BIND`. `migrate` applies them and exits. `openapi` prints the complete
OpenAPI 3.1 document as pretty JSON with a trailing newline; it needs no
serving configuration and writes no log lines. `prune` deletes retained
expired authentication records in bounded batches and logs the committed
counts; one more transaction then removes up to 1,000 finished builds after
`MKC_BUILD_RETENTION_SECONDS` (default thirty days). Last, a connect step
deletes the records of
[connected machines](../../docs/protocol/cloud/connected-machines.md#retention):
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
old failed attempts, removes expired catalogue grants and collects
unreferenced objects. It keeps every ready publication and logs abandoned,
pruned, blob and orphan counts. `record-daily-counts` stores the operator
counts of the UTC day that ended before it runs, replaces a row that an earlier
run stored for that day, and logs the day and its counts.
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

- `MKC_ENV=development`, which allows the log mailer, loopback HTTP origins and preview sign-in.
- `MKC_DATABASE_URL`, `MKC_BIND`, `MKC_APP_ORIGIN` and `MKC_API_ORIGIN`, this API's own public origin, on which upload plans build their blob and completion URLs.
- `MKC_MAILER=log`; `postmark` needs `POSTMARK_FROM`, `POSTMARK_SERVER_TOKEN` and `MKC_SITE_ORIGIN`.
- `MKC_CATALOGUE_ORIGIN`, `MKC_CATALOGUE_SIGNING_KEY`, `MKC_FILE_STORE=local` and `MKC_FILE_STORE_ROOT`; the two launch scripts share the key in `.context/catalogue-signing-key` and the blob root in `.context/blobs`. Reset that directory and the development database together, because durability markers in one refer to objects in the other.
- `MKC_PREVIEW_SIGN_IN_EMAIL`, `MKC_PREVIEW_SIGN_IN_PLAN=team` and `MKC_PREVIEW_SIGN_IN_VERIFIER`, which the script derives from its local preview password in `.context/preview-password`.
- `MKC_DESKTOP_CLIENT=true`, which admits the desktop shell's `mokly-app://desktop` origin.
- `MKC_OPERATOR_EMAILS`, which defaults to the preview account, so that it is the local operator as in a PR preview.
- Optional: the six `MKC_GITHUB_*` settings for the GitHub App, with `MKC_GITHUB_API_ORIGIN` and `MKC_GITHUB_WEB_ORIGIN` together pointing it at [`mkc-github-double`](../mkc-github-double/README.md) in development, `MKC_BILLING=stripe` with the Stripe secrets for billing, the cloud build group in [runner configuration](../../docs/protocol/cloud/cloud-build-runner.md#configuration), and `MKC_CONNECT_INTERNAL_ADDRESS` (default `127.0.0.1:0`) and `MKC_CONNECT_LINKS_PER_PROCESS` (default 14) for the connect link.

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
Command tests prove that every implemented operation dispatches to a typed
command and every platform command reaches an implemented handler. The upload
routes, the live channel, the two connect routes and the operator reads are
outside that check, because each has its own handler.

The GitHub suite starts [`mkc-github-double`](../mkc-github-double/README.md)
in-process and points the configured GitHub origins at it, so the production
provider composition runs against recorded answers over real HTTP.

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
thread through the same support. The GitHub suite runs a second API replica in
a child process. The child binds its own listener. It writes the address to a
file in its temporary directory. The parent waits for that address before it
sends a request. The parent fails when the child exits before it is ready.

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

- [main.rs](./src/main.rs) and [cli.rs](./src/cli.rs) — the executable and its thirteen commands; `cli.rs` parses and dispatches them and runs `openapi`, `preview-seed` and `serve`. `openapi` prints the document, and the other commands load the `mkc-config` settings and construct their dependencies.
- [cli_maintenance.rs](./src/cli_maintenance.rs) — `prune`, `prune-github`, `migrate`, `maintain-publications` and `record-daily-counts`, each loading only its database or database and file-store settings.
- [maintenance/daily_counts.rs](./src/maintenance/daily_counts.rs) — `DailyCounter` and `DailyCount`, the daily counts of the operator history: one clock reading selects the UTC day that ended, the counts read at READ COMMITTED, and one transaction stores the row of that day.
- [cli_recovery.rs](./src/cli_recovery.rs) — `publication-check-status`, `billing-delivery-status` and the three requeue commands, using database settings only.
- [maintenance/github.rs](./src/maintenance/github.rs) and [maintenance/factory.rs](./src/maintenance/factory.rs) — the bounded GitHub record retention service, and `PublicationMaintenanceFactory`, which composes Postgres and the shared publishing file store into the publication maintenance cycle.
- [maintenance/connect.rs](./src/maintenance/connect.rs) — `ConnectPruner` and `ConnectPrune`, the connect step of `prune`, which takes one cutoff from one clock reading and deletes codes, links and replicas in turn, one bounded batch in each transaction, until each kind returns a short batch or the time budget ends; `PruneReport` holds the committed counts.
- [preview_seed/factory.rs](./src/preview_seed/factory.rs) and [preview_seed/service.rs](./src/preview_seed/service.rs) — `PreviewSeedFactory` and `PreviewSeeder`, the configuration guard, shared server composition and ordered one-time seed.
- [preview_seed/identity.rs](./src/preview_seed/identity.rs), [preview_seed/upload.rs](./src/preview_seed/upload.rs) and [preview_seed/retry.rs](./src/preview_seed/retry.rs) — sample identity actions, captured ingestion and the injected storage retry budget.
- [publishing_storage.rs](./src/publishing_storage.rs) — shared local and GCS composition for immutable content and replaceable seed objects.
- [application.rs](./src/application.rs) defines `ApplicationFactory`, `SystemApplicationFactory` and `ConfiguredApplicationFactory`. The configured factory accepts GitHub, billing and build provider factories, a live relay and clock, and `WorkerIntervals` for embedded use.
- [application_composition.rs](./src/application_composition.rs) runs migrations, connects the store, selects the mailer, and composes the services and workers. It creates one connect link listener for each application, with a new replica ID, `HyperReplicaScreenClient` and the link cap of the settings.
- [application_server.rs](./src/application_server.rs) binds the connect internal listener, then serves it beside the router and runs the workers and the connect link listener's `maintain` loop. `serve` binds the configured address. `serve_on` uses a listener that the caller bound, and `serve_on_until` accepts the caller's shutdown signal. Shutdown closes the live sockets and runs the connect link listener's `shut_down` beside the build hand-off.
- [application_shutdown.rs](./src/application_shutdown.rs) handles SIGTERM and Ctrl-C.
- [contract/document.rs](./src/contract/document.rs) — `ApiDoc` merges the area contracts, schema adapters, security schemes and deferred types.
- [contract/parameters.rs](./src/contract/parameters.rs) — shared header and pagination parameters for the operation stubs.
- [contract/responses.rs](./src/contract/responses.rs) — the shared `ErrorResponse` component for standard operation failures.
- [contract/session_cookie.rs](./src/contract/session_cookie.rs) — `SessionCookie`, which points every declared `Set-Cookie` response header at one shared component that states the Origin-dependent `SameSite` rule.
- [contract/account.rs](./src/contract/account.rs) and [account/desktop_grant.rs](./src/contract/account/desktop_grant.rs) — account contracts, including the preview password exchange, authenticated desktop grant issue and public grant exchange with the inherited session deadline.
- [contract/metadata.rs](./src/contract/metadata.rs) — derives deferred operation markers from `Operation::implemented()` after the area merges.
- [contract/builds.rs](./src/contract/builds.rs) — the five cloud build contracts, including member-only reads with anonymous `not-found` transport.
- The project WebSocket operation and message components. [contract/live.rs](./src/contract/live.rs)
- WebSocket admission, hub and Postgres relay composition, and tracking of upgraded sockets. [live/handler.rs](./src/live/handler.rs)
- Read-only session and project access checks. [live/access.rs](./src/live/access.rs)
- Socket message delivery, keepalive, and close codes. [live/socket.rs](./src/live/socket.rs)
- `src/contract/deferred/` — request and response types for comment and approval operations that return 503 until implemented.
- [contract/_tests_/response_validation.rs](./src/contract/_tests_/response_validation.rs) — the shared schema validator for unit and integration HTTP responses.
- [worker_intervals.rs](./src/worker_intervals.rs) — `WorkerIntervals`, the pause of each polling worker loop: the GitHub and billing webhook delivery loops, the check delivery loop and the build claim loop. The default holds the production pauses: one second, five seconds and two seconds. The billing harness sets 20 ms for its delivery loop, and the GitHub harness sets 20 ms for its delivery, check delivery and build claim loops.
- [views/](./src/views/) — response schema modules preserve component names and required nullable fields beside the serde wire types.
- [router.rs](./src/router.rs) — `RouterFactory::build` registers document paths and methods by their `Operation` IDs from one in-memory `ApiDoc`, and grants credentialed CORS to exactly the admitted app and desktop origins.
- [route_contract.rs](./src/route_contract.rs) — validates operation IDs, methods, duplicate routes and anonymous-read capabilities before registration.
- [operation.rs](./src/operation.rs) — `Operation`, the typed operation identifiers shared by the OpenAPI contract and dispatch.
- [operation_policy.rs](./src/operation_policy.rs) — implementation and authentication capabilities for the typed operation inventory; `Operation::anonymous_read()` names the reads that need no session, which the route contract compares with the document's GET security requirements.
- [dispatch.rs](./src/dispatch.rs) — `ApiDispatcher` uses `Operation::implemented()` to refuse deferred operations. It answers `exchangeConnectCode` with `exchange_connect_code` in [connect/dispatch.rs](./src/connect/dispatch.rs), before any session, Origin or CSRF check, and each operator read with `dispatch_operator` in [operator_dispatch.rs](./src/operator_dispatch.rs), before any input is read. [session_cookie.rs](./src/session_cookie.rs) writes the session cookie with `SameSite=None` for the admitted desktop origin and `Lax` for the app.
- [preview_dispatch.rs](./src/preview_dispatch.rs) — preview password validation and admission. Admitted requests await one of two hash permits outside the blocking pool. The worker releases the permit when the password check ends.
- [configuration.rs](./src/configuration.rs) — `dispatch_target` gates preview sign-in, GitHub and billing before handler validation. `GET /v1/configuration` reads from the same gate.
- [contract/configuration.rs](./src/contract/configuration.rs) — the OpenAPI contract for the public configuration answer.
- [desktop_grant_dispatch.rs](./src/desktop_grant_dispatch.rs) and [desktop_grant_input.rs](./src/desktop_grant_input.rs) — desktop request validation after session, Origin and CSRF admission, the grant response, and exchange cookies whose `Max-Age` follows the inherited deadline.
- [desktop_grant_tests.rs](./tests/desktop_grant_tests.rs) — the auth service against Postgres, including issuer sign-out, a wrong verifier that leaves the grant unused, concurrent exchange and atomic session replacement.
- [connect/service.rs](./src/connect/service.rs) — `ConnectApi` and `ConnectService`: `create_code` issues the code of one sandbox start, and `exchange` reads the body with `Body::read`, takes admission from the persistent peer window in [admission.rs](./src/connect/admission.rs), refuses a body of another link version and runs the exchange transaction; its refusals are `connect::error::Error`, which [connect_error.rs](./src/connect_error.rs) maps to `ApiError`.
- [connect/exchange.rs](./src/connect/exchange.rs) — the one transaction that locks the code, reads the clock after the lock, checks the code, checks the project and the branch of the checkout, replaces the earlier link of the sandbox, stores the new link and uses the code.
- [connect/input.rs](./src/connect/input.rs) — `Body::read` parses the exchange body with `ExchangeRequest::parse` of [`mokly-link`](../mokly-link/README.md), which reads `linkVersion` first. It refuses an invalid version 1 body with `InvalidInput`, and it gives a body of another version as `Body::OtherVersion`, whatever its other fields.
- [contract/connect_request.rs](./src/contract/connect_request.rs), [connect/views.rs](./src/connect/views.rs) and [contract/connect.rs](./src/contract/connect.rs) — `ExchangeRequest`, the schema of a version 1 exchange body, whose `linkVersion` can be any positive integer, `LinkGrant`, its answer, whose `Debug` output shows no field, and the `exchangeConnectCode` and `openConnectLink` contracts with their declared reasons. The exchange contract takes its schemas from both.
- [connect_error.rs](./src/connect_error.rs) — `ConnectError`, the reasons of a refused code, an unaccepted link version and a refused link token, and the maps of `connect::error::Error` and `UpgradeError` to `ApiError`.
- [connect_tests.rs](./tests/connect_tests.rs), with its modules in [tests/connect/](./tests/connect/) — the Postgres tests of the connect routes. Direct `ConnectService` exchanges check the order of the refusals, the peer window, the exclusive expiry, one code sent by two exchanges at once, a code that expires while its exchange waits for the row lock in [expiry_lock_tests.rs](./tests/connect/expiry_lock_tests.rs), the replacement of the earlier link, and the rollback of an exchange that fails after its first write.
- [exchange_http_tests.rs](./tests/connect/exchange_http_tests.rs) and [link_http_tests.rs](./tests/connect/link_http_tests.rs) — the answers of the full API over HTTP. The exchange gives a link grant without a session, and it refuses a bad body, an unsupported version, an unknown code, a checkout that does not match the code and a full peer window. The upgrade answers 101 and marks the link online, and it refuses a `HEAD` upgrade, the token of a replaced link and an upgrade to a full replica. [application_fixture.rs](./tests/connect/application_fixture.rs) serves the full API with a fixed clock, and [machine_fixture.rs](./tests/connect/machine_fixture.rs) holds the machine peers and the link state waits that the upgrade tests and the listener tests share.
- [connect/link/mod.rs](./src/connect/link/mod.rs) and [connect/link/handshake.rs](./src/connect/link/handshake.rs) — `LinkListener` with `RunnerHandler`, `HeldLink`, `LinkTimings` and `LinkListenerOptions`, and `ConnectLinkListener`: `from_store` builds the listener, `bind_internal` binds the internal route, and `upgrade` checks the request, admits the socket, looks up the token, answers 101 and starts the socket task. [connect/link/error.rs](./src/connect/link/error.rs) holds `UpgradeError` and `ScreenError`.
- [connect/link/route.rs](./src/connect/link/route.rs) — `open`, the answer of the upgrade route, which calls `upgrade` and renders each `UpgradeError` in the `rpc-error` envelope. The router and the listener tests use it.
- [connect/link/task.rs](./src/connect/link/task.rs), [connect/link/registry.rs](./src/connect/link/registry.rs) and [connect/link/check.rs](./src/connect/link/check.rs) — the socket task, which wraps the upgraded connection with `mokly_link::socket::server`, runs it from the host connection to the release of its claim and keeps its admission until it ends, the local registry that admits sockets under the cap until the stop and closes the earlier socket of a link, and the periodic check that chooses the close code.
- [connect/link/status.rs](./src/connect/link/status.rs), [connect/link/status_queue.rs](./src/connect/link/status_queue.rs), [connect/link/status_writes.rs](./src/connect/link/status_writes.rs), [connect/link/status_unusable.rs](./src/connect/link/status_unusable.rs) and [connect/link/channels.rs](./src/connect/link/channels.rs) — the status channel that receives the status lines, the queue that keeps the latest unsaved value of each type, the writer that saves each type at most once each second under the socket's claim with retries, the count of the unusable status values of a socket with its two log lines, and the runner channel, with the backoff that both channels use before they open again.
- [connect/link/maintenance.rs](./src/connect/link/maintenance.rs) — `maintain`, the heartbeat with the internal address, the stale sweep and the end step every 30 seconds, and `shut_down`, which refuses each new upgrade, stops the internal route, closes every socket and waits within a time bound for the admitted upgrades and sockets to end.
- [connect/link/screen_request.rs](./src/connect/link/screen_request.rs) — `ScreenRequest` and `ScreenField`, the typed screen request that holds only the method, the origin-form path and query, the allowed request fields and the data of the body.
- [connect/link/screen.rs](./src/connect/link/screen.rs) — `screen`, which sends a screen request on the socket that this replica holds, or else to the internal route of the replica that the link record names.
- [connect/link/internal.rs](./src/connect/link/internal.rs) and [connect/link/screen_failure.rs](./src/connect/link/screen_failure.rs) — `InternalScreenServer` and `InternalScreenBindError`, the HTTP/1.1 internal route on the bound address with its accept loop, and `ScreenFailure`, the `mokly-screen-error` markers of that route.
- [connect/link/replica_client.rs](./src/connect/link/replica_client.rs) — `ReplicaScreenClient` and `HyperReplicaScreenClient`, the pooled HTTP/1.1 sender to the internal route of another replica, which sends `CONNECT` as `POST` with `mokly-screen-method` and maps the markers to `ScreenError`.
- [connect/link/records.rs](./src/connect/link/records.rs) — `LinkRecords` and `StoreLinkRecords`, the blocking store boundary of the listener, the screen route read included: each read runs through `Store::read` and each write through `Store::autocommit`, on the blocking pool.
- [tests/connect/listener/](./tests/connect/listener/) — the Postgres test, a module of `connect_tests.rs`, that runs the host and machine roles of `mokly-link` over loopback, through a test router whose upgrade route calls `open` on a listener with short timings: screen streaming and the field allow list, the status and runner channels, claims across sockets and replicas, screen requests through another replica after a restart, the 405 of the machine to `CONNECT` through either replica, a failed internal bind, the 1001 close at shutdown, the 503 of an upgrade after it, and the close of a link that a newer exchange replaced, whose sandbox ended or whose project was deleted.
- [health.rs](./src/health.rs) — `DatabaseHealth`, the migration readiness read at startup and after a five-second cache expiry; concurrent callers share one refresh.
- [error.rs](./src/error.rs) — `ApiError`, the one point that maps authentication, platform, store, upload, GitHub, build and connect outcomes to the `rpc-error` envelope, with the delegated [github_error.rs](./src/github_error.rs), [upload_error.rs](./src/upload_error.rs), [build_error.rs](./src/build_error.rs), [connect_error.rs](./src/connect_error.rs) and [sign_in_error.rs](./src/sign_in_error.rs) reason catalogues; `SignInError` holds the desktop grant and magic-link refusals, and `UploadError::UnsupportedVersion` carries the fixed 426 message.
- [error_data.rs](./src/error_data.rs) — the typed `data` of conflict and precondition refusals; [contract/reason_data.rs](./src/contract/reason_data.rs) pairs each type with the reasons that carry it, and [contract/error.rs](./src/contract/error.rs) documents the envelope as one closed variant per data type, keyed by `reason`.
- [response.rs](./src/response.rs) — renders a reply or an error. `reason_status` gives the HTTP status of each reason: the reason's own status where it has one, or else the standard status of its code. The renderer, the catalogue test and the severity test use it, and the [reason catalogue](../../docs/protocol/cloud/rest-api.md#reason-catalogue) gives each status. `failure` also writes that status into the `rpc-error` log record of the response, so the error log gives the status that the caller received.
- [platform/error.rs](./src/platform/error.rs) — the platform policy contract: authorization, lifecycle and validation outcomes, separate from the store's query failures.
- [platform/service.rs](./src/platform/service.rs) — runs each platform command in one transaction and executes the effects the command recorded, such as the invitation mail, only after the commit.
- [platform/initial_plan.rs](./src/platform/initial_plan.rs) — preview-account workspace defaults.
- [operator_access.rs](./src/operator_access.rs) — `OperatorAccess` and `OperatorGate`, the operator check that answers `not-found` to every caller that is not an operator, and `Operator::log_read`, the log line of each operator read. [platform/service.rs](./src/platform/service.rs) sets the session's `operator` flag from the same list.
- [operator_dispatch.rs](./src/operator_dispatch.rs) — `dispatch_operator`: the operator check, then the input in [operator/input.rs](./src/operator/input.rs), one log line and the read. Its router tests in [_tests_/operator_dispatch/](./src/_tests_/operator_dispatch/mod.rs) check the `not-found` answer before the input, the documented shapes and the one log line.
- [operator/service.rs](./src/operator/service.rs) — `OperatorApi` and `OperatorService`, the five operator reads, each in one read-only store transaction. [operator/projection.rs](./src/operator/projection.rs) maps the store rows to the views of [operator/user_views.rs](./src/operator/user_views.rs) and [operator/workspace_views.rs](./src/operator/workspace_views.rs), and [contract/operator.rs](./src/contract/operator.rs) holds the five operation contracts.
- [operator/overview.rs](./src/operator/overview.rs) — the overview read and its projection to [operator/overview_views.rs](./src/operator/overview_views.rs), and `active_accounts`, the 30-day and 90-day activity windows that the overview and the daily counts share.
- [platform/projection.rs](./src/platform/projection.rs) — the pure projections of store rows to the API views; the API and the product say workspace, while the store, the domain identifiers and the database keep the organization persistence name, so this module maps the store's `Organization` row to the `Workspace` view.
- [platform/policy.rs](./src/platform/policy.rs) — the transactional role authorization shared by every platform command; `src/platform/_tests_/authorization_tests.rs` compares the executed matrix with the Roles table of `platform-model.md`.
- [platform/members.rs](./src/platform/members.rs) — membership and invitations; `INVITATION_LIFETIME_DAYS` names the seven-day lifetime once for the stored invitation and the email copy, and the invite command records the mail as a transaction effect.
- [project_input.rs](./src/project_input.rs) and [platform/project_creation.rs](./src/platform/project_creation.rs) — the closed creation alternatives, shared duplicate rule, and optional installed repository link.
- [github/listing.rs](./src/github/listing.rs) and [github/listing_input.rs](./src/github/listing_input.rs) — member-scoped installation lists with suspended rows and the optional workspace filter.
- [platform/slugs.rs](./src/platform/slugs.rs) — the available slug suggestions, derived without exposing the incumbent.
- [publishing.rs](./src/publishing.rs) — `SystemPublishingFactory`, which composes the file store, the one stored-index reader that completion, the viewer and check delivery share, the contract validator, the upload memory budget, the ingest and access services and the viewer from `PublicationSettings`.
- [upload.rs](./src/upload.rs) with the [plan](./src/upload_plan.rs), [blob](./src/upload_blob.rs), [blob decoder](./src/upload_blob_decode.rs) and [completion](./src/upload_complete.rs) handlers — `UploadHandler` and `StreamingUpload`, the bearer-authenticated plan, raw or gzip Blob, and completion routes that verify bodies within the shared byte budget.
- [viewer/service.rs](./src/viewer/service.rs) — `ViewerService` runs the six viewer reads and pages their rows. It loads the accepted catalogue index through the shared `StoredIndexReader`, then rechecks access and publication retention.
- [viewer/snapshot.rs](./src/viewer/snapshot.rs) — the one read transaction: project access first, so a denied read performs no viewer query, then the typed rows with one lookahead row past the limit.
- [viewer/cursor.rs](./src/viewer/cursor.rs) — the opaque cursor of the viewer, the build history and the operator lists, versioned JSON encoded as lowercase hexadecimal, which binds the operation scope, project, publication, history filters and operator search to the last row's complete ordering key and is rejected on any mismatch.
- [viewer/input.rs](./src/viewer/input.rs) — strict per-operation query parsing: single keys only, the 2048-byte `branch` filter, `limit`, `cursor` and the `catalogueScreen`, `viewport` and `scheme` share selection as an `EntryPath` and two enums.
- [viewer/share_validation.rs](./src/viewer/share_validation.rs) — validates a share selection against the stored screen/view selections through the indexed existence query, without opening an artifact.
- [viewer/projection.rs](./src/viewer/projection.rs) — the pure projections of rows and index screens to the API views, including `failureCode`, the Changes state and the `catalogueScreen`, `viewport`, `scheme` key order of a share URL.
- [viewer/publication_state.rs](./src/viewer/publication_state.rs) — maps stored publication states and failures to API enums.
- [builds/service.rs](./src/builds/service.rs) — member-only build reads and scheduling.
- [builds/views.rs](./src/builds/views.rs), [builds/state.rs](./src/builds/state.rs) and [builds/step.rs](./src/builds/step.rs) — build schemas and API-owned value mappings, with a nullable `BuildStep`.
- [builds/history.rs](./src/builds/history.rs) — derives tagged history entries and closes their variant schemas without repeating their fields.
- [build_providers.rs](./src/build_providers.rs) and [build_runtime.rs](./src/build_runtime.rs) — build composition and loops.
- [check_runtime.rs](./src/check_runtime.rs) — check batches and their polling loop.
- [billing/service.rs](./src/billing/service.rs) — `BillingService` and `DatabaseBillingService`, the authorized billing read, the owner-only Checkout and Portal sessions and the durable webhook acceptance.
- [billing_providers.rs](./src/billing_providers.rs) — `BillingProviderFactory` and `SystemBillingProviderFactory`, the composition of the Stripe transport, the short-deadline verification transport and the signature verifier.
- [github_providers.rs](./src/github_providers.rs) — `GitHubProviderFactory` and `SystemGitHubProviderFactory`, the composition of the `mkc-github` adapters against GitHub's official origins.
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
- [Authentication](../../docs/protocol/cloud/auth-sessions.md), [preview sign-in](../../docs/protocol/cloud/preview-sign-in.md) and [callback landings](../../docs/protocol/cloud/auth-callbacks.md)
- [Operator section](../../docs/protocol/cloud/operator-section.md)
- [Desktop application](../../docs/protocol/cloud/desktop-app.md)
- [Connected machines](../../docs/protocol/cloud/connected-machines.md), the [Mokly connect link](../../docs/protocol/mokly-connect-link.md) and the [connect routes](../../docs/protocol/cloud/rest-api.md#connect-routes)
- [GitHub App](../../docs/protocol/cloud/github-app.md) and [GitHub sign-in](../../docs/protocol/cloud/github-sign-in.md)
- [Changes check](../../docs/protocol/cloud/changes-check.md)
- [Cloud builds](../../docs/protocol/cloud/cloud-builds.md), [Cloud build runner](../../docs/protocol/cloud/cloud-build-runner.md) and [Cloud build API](../../docs/protocol/cloud/cloud-build-api.md)
- [Billing](../../docs/protocol/cloud/billing.md) and [Billing workers](../../docs/protocol/cloud/billing-workers.md)
- [Publication ingest](../../docs/protocol/cloud/publication-ingest.md) and [Publication upload exchange](../../docs/protocol/cloud/publication-upload-exchange.md)
- [Viewer read model](../../docs/protocol/cloud/viewer-read-model.md)
- [Retention](../../docs/protocol/cloud/retention.md) and [Authentication retention](../../docs/protocol/cloud/persistence-transactions.md#authentication-retention)
- [Persistence boundaries](../../docs/protocol/cloud/persistence-boundaries.md)
- [Deployment smoke checks](../../docs/protocol/cloud/deployment-smoke-checks.md)
- [GitHub App manual smoke](../../docs/ops/github-app-smoke.md), [Publish smoke](../../docs/ops/publish-smoke.md), [Build template](../../docs/ops/build-template.md), [Maintenance](../../docs/ops/maintenance.md) and [Check recovery](../../docs/ops/check-recovery.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
