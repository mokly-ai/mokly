# Live channel foundation

Status: Active. On branch `calummoore/live-channel-foundation-implementation-n1hi`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

Mokly Cloud cannot push anything to a reader. The build card polls every 3
seconds, and comments, agent sessions and live cursors all need a push. This
change builds the shared live channel and nothing that only one feature
needs: one WebSocket for each open project in `mkc-api`, a hub on each API
replica, a Postgres `LISTEN`/`NOTIFY` relay between replicas, change notices
that Postgres sends at commit, and the app's live client. The build card is
its first user. Presence and cursors follow in
[live-presence-cursors](./live-presence-cursors.md). Comments and agent
sessions build on this channel in their own plans.

## Decisions

- **Scope, 2026-11-24, Cal.** Cal named comments, agents and cursor following
  as the three features to add soon. Postgres stays the record of every
  durable feature. Loss of presence and cursor state is harmless.
- **Approach, 2026-11-24, Cal.** Keep everything in Rust, Postgres and
  Kubernetes: a stateless channel in `mkc-api` with a Postgres relay.
  Alternatives:
  - Rivet Actors, self-hosted in GKE. Left out: Rivet 3 stores Actor data on
    its own disks and in a bucket, not in Postgres, and it adds a stateful
    control plane in each environment. Its Rust SDK was at `3.1.2-rc.7` on
    2026-11-24.
  - One Cloudflare Durable Object for each project, behind a new Worker. Left
    out: Cal chose to keep the system in Rust, Postgres and Kubernetes.
  - An actor cluster in `mkc-api` with a Postgres lease for each project.
    Left out: it adds failover and rebalancing that the features do not need.
  - Plane, Supabase Realtime, Electric, y-sweet and plain polling. Left out:
    Plane's company appears to have shut down, the next three are not Rust or
    do not use Postgres, and polling cannot carry cursors.
- **Stored changes, 2026-11-24, Cal: notices without content.** A trigger on
  each stored table calls `pg_notify` inside the write transaction, so every
  writer notifies, and only after commit. The socket carries
  `{kind, id, sequence}`. The reader reads the change through the REST read
  of that kind. Alternatives:
  - Separate long-polling REST endpoints for each feature. Left out: each
    still needs the relay to wake it, and each repeats the catch-up.
  - Change notices and agent text on the socket, sent by each writer's code.
    Left out: the hub would need an access rule for each kind, and a writer
    can forget its notice.
  - One event log table for each project, read by one long poll. Left out:
    double writes, retention, and member-only kinds next to public ones.
  - The second alternative with trigger-sent notices. Left out: it keeps the
    access rule for each kind in the hub.
  - Server-Sent Events, logical replication and short polling. Left out: the
    socket already exists, a replication slot left by a stopped pod keeps
    write log on the shared database, and a 3-second poll shows agent text in
    jumps.
- **Split, 2026-11-24, Cal.** The shared foundation merges into `main` first,
  so that comments, agents and presence can build on it in parallel.
- **Desktop live socket, 2026-11-25, Cal: the desktop CSP gets the API's
  WebSocket origin.** The desktop shell's `connect-src` names the API origin
  with `https` mapped to `wss`, the same as the app server, so the desktop
  app gets live build updates and its CSP stays equal to the web CSP.
  Alternative:
  - Keep the desktop CSP without the WebSocket origin, so the desktop polls
    every 3 seconds, and let the contract test allow the difference. Left
    out: it breaks the rule that the desktop serves the app server's CSP.
- **Relay connection budget, 2026-12-03, Cal: raise `max_connections` to 178
  and set `minReadySeconds: 35`.** These are options A and D of review
  finding 1. The two relay sessions of each API pod took the rollout case past
  the limit of 160. The `api` and `catalogue` Deployments in Cloud SQL mode now
  wait 35 seconds, so a rollout step leaves one outgoing pod of each. Option C
  stays the wider fix in
  [database-connection-budget](./follow-ups/database-connection-budget.md).
  Alternatives:
  - B, two relay slots from each API pool. Left out: fewer REST queries.
  - C, one budget for every session. Left out: Large, so it waits.
  - E, one relay session for both directions. Left out: slow sends delay notices.
  - F, `maxReplicas` 5. Left out: one sixth less peak capacity.
  - G, PgBouncer. Left out: a new component in each stable environment.
- **Relay startup, 2026-12-03, Cal: REST serves while the relay cannot
  connect.** This is option D of review finding 2. A database URL that the
  relay could not use stopped the whole API. The relay now connects in the
  background, and a live upgrade answers 503 `operation-unavailable` until the
  relay has subscribed once. Option B stays the wider fix in
  [live-relay-ignores-tls-and-libpq-url-settings](./follow-ups/live-relay-ignores-tls-and-libpq-url-settings.md).
  Alternatives:
  - A, a TLS relay connector. Left out: no documented deployment needs it.
  - B, the relay on libpq workers. Left out: Large, so it waits.
  - C, one connection configuration for both drivers. Left out: Large.
  - E, the plain local leg as the contract. Left out: it removes direct TLS.
- **Client event size, 2026-12-03, Cal: the 4 KiB limit also applies to the
  event as the server writes it.** This is option B of review finding 4. An
  event could pass the limit as the client sent it, grow when the server wrote
  it again, and reach only the local sockets. The server now measures the
  written event at admission. The close code is my design call below. Option D
  with E stays the wider fix in
  [client-event-bytes-have-no-single-owner](./follow-ups/client-event-bytes-have-no-single-owner.md).
  Alternatives:
  - A, keep the text of the client in the event. Left out: a type change.
  - C, split a large event across relay messages. Left out: a new relay format.
  - D, one server-written text for every path. Left out: Medium, so it waits.
  - E, one owner for the byte limit. Left out: it waits with D.
- **Relay drops, 2026-12-03, Cal: a gap mark makes the other replicas send
  `resync`.** This is option D of review finding 5. A busy or failing relay
  dropped the client events of a tick, and the readers on other replicas did
  not learn of it. Client events now go to other sockets on a best-effort
  basis. The sender records each project with dropped events, and its next
  relay transaction marks that project. Alternatives:
  - A, document best-effort delivery only. Left out: no reader learns of a drop.
  - B, wait for relay capacity. Left out: the hub would hold events.
  - C, a latest-value buffer for replaceable kinds. Left out: Large.
  - E, merge waiting ticks. Left out: a drop at the byte cap still needs a mark.
- **Notice fields from other records, 2026-12-03, Cal: one notice rule for
  every kind.** This is option D of review finding 9. The `build` rule
  promised a notice for a pull request title edit and for a role change, and
  neither write sends one. A kind's notices now come only from the writes that its
  doc names. A field from another record changes on the next read, and the doc
  of the kind lists it, as `pullRequest` and `canCancel` for `build`.
  Alternatives:
  - A, narrow only the `build` rule. Left out: D adds the rule for later kinds.
  - B, `build` notices on pull request writes. Left out: work for each build.
  - C, a notice kind for pull request details. Left out: a new kind.
- **Socket session activity, 2026-12-03, Cal: the upgrade records no session
  activity.** This is option D of review finding 10. Each automatic reconnect
  of an open tab extended its idle session. The upgrade and the 30-second
  check now share one read-only read of the session and the access, and
  [Sessions](../docs/protocol/cloud/auth-sessions.md#sessions) names the
  exception. Option C stays the wider fix in
  [authentication-records-activity-for-every-caller](./follow-ups/authentication-records-activity-for-every-caller.md).
  Alternatives:
  - A, a read-only check at the upgrade. Left out: D is A with its place named.
  - B, an activity policy for each caller. Left out: a shared signature change.
  - C, read-only authentication by default. Left out: Large, so it waits.
- **Live sockets on demand, 2026-12-03, Cal: a socket only for active
  subscribers.** This is option C of review finding 14. A hidden member tab
  held a socket that it did not use, at a database check every 30 seconds.
  The client now opens a socket only while a subscriber asks for notice kinds
  or a callback. It closes the socket 30 seconds after the tab hides, unless a
  subscriber sets `background: true`. Alternatives:
  - A, viewer subscriptions follow tab visibility. Left out: two hooks own it.
  - B, a socket only while a build card follows. Left out: builds only.
  - D, access-change notices in place of periodic checks. Left out: Large.
- **Complete gate, 2026-12-03, Cal: the CI of the pull request is the complete
  gate.** It replaces a local run of `cargo xtask check` before the pull
  request.
- **Resync guarantee, 2026-12-04, Cal: an open socket gets every notice of
  its project, or a later `resync`.** The server keeps a bounded queue of 256
  messages for each socket, and a full queue or a lagging relay receiver sends
  `resync`. A second read restores notices but not client events, so a client
  event kind that must recover lost events defines its own answer to `resync`.
  Alternatives: list the causes of `resync` only, left out because the list
  goes stale with each new loss path; close the socket after a loss, left out
  because each loss would cost a reconnect and its access checks.

### Design calls

My calls, 2026-11-24:

- **WebSocket, not long polling or Server-Sent Events.** Cursors send up to
  one move for each animation frame, so the channel must carry client events.
- **Auth uses the existing session cookie.** The socket is on the API origin,
  so the browser sends `mkc_session`. The upgrade checks the `Origin` header
  against the admitted Origins of the auth exchanges, then the reader's
  access to the project. A failure answers as a project read does. No new
  token or key exists.
- **Members only.** Only a signed-in member with access to the project gets a
  socket. Presence will show names. An anonymous reader of a public project
  keeps polling.
- **Access checks again every 30 seconds.** The protocol docs say that a
  removed member, a private transition and a sign-out take effect on the next
  request. A socket is one long request, so the hub checks the session and
  the project access of each connection every 30 seconds. It closes a
  connection that lost access with code 4403.
- **Route `GET /v1/live/projects/{projectId}`.** The `/v1/live/` prefix lets
  one GCE ingress path rule send the socket to its own Kubernetes Service.
- **A separate Service and `BackendConfig` for the socket.** The API's
  `BackendConfig` sets `timeoutSec: 30`, and on a GCP load balancer that value
  also ends a WebSocket. The live Service gets 3,600 seconds. The REST API
  keeps 30 seconds. Previews get a separate nginx Ingress for `/v1/live/` with
  3,600-second read and send timeouts.
- **Pings every 25 seconds.** Cloudflare closes a WebSocket after 100 idle
  seconds. The server closes a socket with no pong for 60 seconds.
- **Two kinds of traffic.** A notice comes from a database trigger and goes to
  every socket of its project. A client event comes from one socket and goes
  to the other sockets of its project. The foundation defines no client
  event kind. The presence plan adds the first ones.
- **Client events coalesce on a 50 ms tick.** A client event kind can name a
  coalesce key. The hub keeps only the last event of each connection and key
  in a tick, then sends the tick to its sockets and to the relay.
- **One relay transaction for each tick.** Each `NOTIFY` transaction uses a
  transaction ID and takes a lock that serializes every notifying commit. So
  each replica sends all client events of a tick in one transaction.
  Both stable Cloud SQL instances, production and `main-preview`, use the
  1 vCPU `db-custom-1-3840` tier.
- **Two channels.** Triggers notify on `mkc_live_notice`. Replicas relay
  client events on `mkc_live_relay`. A notice holds the project, the kind, the
  ID and the sequence. A relay message holds the replica ID, the project and
  the events, and stays under 7,900 bytes. A larger tick splits. A replica
  ignores its own relay messages.
- **One SQL function for every trigger.** A migration adds
  `mkc_live_notice(project, kind, id, sequence)`. Each feature's trigger calls
  it, so the notice shape lives in one place.
- **The relay connections.** Each replica holds two dedicated `tokio-postgres`
  connections through the Cloud SQL proxy sidecar: one listens on both
  channels and one sends. Diesel can read waiting notices but cannot wait for
  one in async code.
- **Read again after a gap.** After the listener reconnects, the hub sends
  `resync` to each of its sockets. The client then reads again each kind that
  it shows. A client does the same after its own reconnect.
- **Shutdown.** On SIGTERM a replica closes each socket with code 1001. The
  client reconnects after 0.5 seconds, doubling to 15 seconds, with jitter.
- **Limits.** A client frame holds at most 4 KiB. A connection that sends
  more than 120 messages a second loses the extra messages, and the server
  logs one warning for that connection.
- **Every message has a `type`.** Later kinds join without a new route.
- **Message types.** The messages are OpenAPI component schemas from the Rust
  types, so the app's generated client holds their TypeScript types.
- **Crates.** `mkc-live-interface` holds the message types and the
  `LiveRelay` trait. `mkc-live` holds the hub, the tick, the limits and an
  in-memory relay for tests. `mkc-live-pg` holds the Postgres relay. The route
  lives in `mkc-api`. The migration lives in `mkc-db`. The interface crate
  came on 2026-11-25, as the call below says.
- **The build card is the first user.** Builds and their log rows notify
  through triggers. The build card reads on each notice. It keeps today's
  3-second poll while the socket is down, and polls every 30 seconds while the
  socket is up, as a safety net. This proves the whole path in production
  before comments and agents use it.

My calls, 2026-11-25, after a check of the code:

- **SIGTERM starts the shutdown.** The API stops only on Ctrl-C today, and
  Kubernetes sends SIGTERM. The API also handles SIGTERM: the hub closes each
  socket with code 1001, then the existing graceful shutdown runs. Without
  this, a socket stays open until Kubernetes kills the pod.
- **Two build kinds with filtered triggers.** `build` notices come from an
  insert into `builds` and from an update that changes a column that a reader
  sees, with the row's `log_sequence` as the sequence. `build-log` notices
  come from an insert into `build_log_chunks`, with the row's `sequence`. A
  lease renewal and the `log_sequence` or `log_bytes` update of a log append
  send no `build` notice, because a lease renewal changes nothing that a
  reader sees and the `build-log` notice already covers the append.
- **The route is a documented operation.** The router builds every route from
  the OpenAPI document, so the live route is an operation with a 101 answer,
  and the router sends it to the live handler, as it sends the upload
  operations to the upload handler.
- **A slow socket gets a resync, not an unbounded queue.** Each connection has
  a bounded outbound queue. When the queue is full, the hub drops the message
  and marks the connection. When the queue has room again, the hub sends
  `resync` before the next message. So the hub never holds unbounded memory,
  and a reader never misses a notice without a resync. The queue holds 256
  messages (my call, 2026-11-25): far more than one tick sends to a socket,
  and a small bound for each connection's memory.
- **An interface crate for the trait and the messages.** The 2026-11-24 call
  put the `LiveRelay` trait in `mkc-live`, beside the hub. The crate layering
  of the [architecture doc](../docs/architecture/cloud.md) puts each trait
  that crosses a boundary in an `-interface` crate, and an adapter depends
  only on interfaces. So `mkc-live-interface` holds the trait and the message
  types, and both `mkc-live` and `mkc-live-pg` depend on it.
- **Every open counts as a resync.** The client reads again each kind that it
  shows each time its socket opens, the first open included. A change can
  commit between the first REST read and the first open, and its notice then
  reaches no socket. The cost is one more read for each page load.
- **The smoke test runs locally before the merge.** A PR preview runs one
  API replica, and the chart refuses builds in a PR preview. `main-preview`
  has two replicas and builds, but it deploys only after the merge. So the
  required smoke test runs two local API replicas on one Postgres, and the
  `main-preview` smoke test is post-merge work, as the `plans` skill says.
- **Docs that the change makes stale.** The
  [viewer builds](../docs/protocol/cloud/viewer-builds.md) doc states the
  card's 3-second poll, and the [viewer](../docs/protocol/cloud/viewer.md) doc
  states the exact Content Security Policy. Both change with this work.

My call, 2026-12-03, after Cal's answer to review finding 4:

- **An event over the limit closes the socket with 1009.** Cal chose a size
  limit on the event as the server writes it, and the answer left the reply
  open. The limit rule already closes a socket with 1009 for a message over
  4 KiB, so an event that grows past the limit gets the same close. Ignoring
  the event with one warning was left out, because one limit would then have
  two replies.

Contract owners:

- A new protocol doc, `docs/protocol/cloud/live-channel.md`.
- [REST API](../docs/protocol/cloud/rest-api.md) and
  [cloud build API](../docs/protocol/cloud/cloud-build-api.md).
- The [`mkc-api` README](../crates/mkc-api/README.md), the
  [`mkc-db` README](../crates/mkc-db/README.md), the
  [Helm chart README](../infra/helm/mokly-cloud/README.md) and the
  [architecture doc](../docs/architecture/cloud.md).

## Milestone 1: Documentation and protocol

Depends on: none

- [x] Write `docs/protocol/cloud/live-channel.md` with a status line: the
      route, the auth, the access checks, the message envelope, notices,
      client events, resync, the limits and the reconnect.
- [x] Add the route to `docs/protocol/cloud/rest-api.md`.
- [x] Add build notices and the poll rule to
      `docs/protocol/cloud/cloud-build-api.md`.
- [x] Add the live channel to `docs/architecture/cloud.md`.

## Milestone 2: Live hub

Depends on: 1

- [x] Create `mkc-live-interface` with the message envelope and the
      `LiveRelay` trait, and `mkc-live` with the hub, the tick with coalesce
      keys and the limits.
- [x] Add the in-memory relay and tests for notices, client events,
      coalescing, resync and limits.

## Milestone 3: Live route

Depends on: 2

- [x] Turn on the Axum `ws` feature in `mkc-api` and add the route with the
      cookie, Origin and member checks, the access check every 30 seconds,
      the pings and the shutdown.
- [x] Add the message schemas to the OpenAPI document and regenerate the
      app's client.
- [x] Test the route with one replica and the in-memory relay.

## Milestone 4: Postgres relay and notices

Depends on: 3

- [x] Add the migration with `mkc_live_notice` and its `down.sql`.
- [x] Create `mkc-live-pg` with the listen and send connections, both
      channels, one transaction for each tick, the split and the listener
      reconnect with resync.
- [x] Test two hubs on the test Postgres: a trigger notice and a client event
      reach the sockets of the other hub.

## Milestone 5: Infrastructure

Depends on: 3

- [x] Add the live Service and its `BackendConfig` with `timeoutSec: 3600`,
      and the ingress path `/v1/live/*`.
- [x] Add the preview nginx Ingress for `/v1/live/` with 3,600-second
      timeouts.
- [x] Add the `wss://` API origin to `connect-src` in
      `infra/docker/app-server.mjs`.
- [x] Update the Helm golden renders and the chart README.

## Milestone 6: App live client and build notices

Depends on: 4

- [x] Add the live client to `packages/app`: one socket for each open
      project, reconnect with backoff, resync, and subscribe by kind.
- [x] Add the build and build log triggers in a migration with its
      `down.sql`.
- [x] Make the build card read on each build notice, with the 3-second poll
      while the socket is down and the 30-second poll while it is up.

## Milestone 7: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Smoke-test a build locally with two API replicas on one Postgres: the
      build runs on one replica, the app's socket is on the other, its steps
      show without the 3-second wait, and a stopped socket falls back to
      polling.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Smoke-test a build on `main-preview`, which runs two API replicas and
      builds: its steps show without the 3-second wait, and a stopped socket
      falls back to polling.
- [ ] Watch the Cloud SQL notice rate and the connection count in production
      for a week after the merge.
