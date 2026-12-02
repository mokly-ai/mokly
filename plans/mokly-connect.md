# Mokly connect

Status: Active. On branch `calummoore/agents-panel-mokly-connect-plan-o4ll`,
no pull request yet. The pull request that completes the work deletes this
plan, as the `plans` skill says. Decisions 15, 18 and 19 are open.
Implementation waits for Cal's approval of this plan.

Mokly Cloud adds an agents panel beside its viewer, in the
[agents panel plan](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md)
on branch `calummoore/adding-agents-panel-plan-brrd`. A session of that panel
needs three things on one machine: a checkout, a running `mokly serve`, and
the runner of [`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner),
which drives `claude` or `codex`. This plan adds `mokly connect`, a command of
the MIT `mokly` CLI. It holds one outbound link from any machine to Mokly
Cloud. The link carries the runner protocol and the screen requests to the
`mokly serve` that `connect` starts. Mokly's own E2B session sandboxes,
members' computers, and members' own cloud machines, such as a Codespace or a
dev VM, all run the same command.

This plan builds the public link protocol, the command, the agent-runner
changes that let `mokly` embed the runner, and the host side of the link in
Mokly Cloud. It does not build session records, turns, the model gateway, the
session host, or the panel. The agents panel plan builds them. Its sandbox
milestones 9, 10 and 12 wait for the merge of this plan. Each TODO that one of
those milestones needs ends with "Needed by agents-panel Milestone N". The
desktop app does not use `mokly connect` for its own agent sessions
(agents-panel decision 7 B).

Contract owners:

- New: `docs/protocol/mokly-connect.md` and
  `docs/protocol/mokly-connect-link.md`, for the MIT command and the link.
- New: `docs/protocol/cloud/connected-machines.md`, for the host side.
- [REST API](../docs/protocol/cloud/rest-api.md), the
  [cloud architecture doc](../docs/architecture/cloud.md), and the
  [Mokly CLI README](../crates/mokly-cli/README.md).
- The docs of `Firna-AI/agent-runner` own the runner protocol, the turn
  credential and the transports. Mokly docs link them and do not repeat them.

## Decisions

### Decisions in force

These decisions of the agents panel plan govern this plan. The numbers are
those of that plan.

- **1 G**, 2026-11-26: one runner in every place, now `Firna-AI/agent-runner`
  (MIT). It runs on Linux and macOS, not on Windows.
- **2 F**, 2026-12-02: live `mokly serve` behind a Mokly session host with an
  access check, plus a credentialed transport in `@mokly/viewer`.
- **6 A**, 2026-11-26: no model login enters a machine that runs customer code
  in a Mokly sandbox. A gateway in `mkc-api` adds the login, and each turn
  gets a one-turn token.
- **7 B**, 2026-12-02: the desktop app runs the runner over stdio, keeps the
  record on the computer, and copies it to Postgres after a sign-in.
- **11 C**, 2026-12-02: each plan has a monthly pool of sandbox minutes and
  Mokly credits. Own logins and own machines keep working when a pool is
  empty.
- **12 E**, 2026-12-02, Cal: "One link in every place, in its own plan,
  `mokly-connect`, that comes first." Cal asked: "why not have our own
  sandboxes do mokly connect, to normalise everything?" Not chosen: **A**,
  `connect` for own machines only, because the screens then have two paths.
  **B**, the same link inside the agents panel plan, because that plan then
  waits for a CLI release. **C**, screens inside the runner protocol, because
  it changes the shared protocol and carries screens in JSON messages. **D**,
  a later plan with a seam, because Mokly sandboxes keep a second path.
- **14 A**, 2026-12-02: each turn picks its login when it starts: personal
  login, then workspace login, then Mokly credits.
- Repository rule: Mokly never depends on the cloud. So the link is a public
  Mokly protocol under `docs/protocol/`, and Mokly Cloud implements its host
  side in `mkc-` crates. Live cloud features use Rust, Postgres and
  Kubernetes (Cal, 2026-11-24).

### 15. Logins on a connected machine (open)

This decision belongs to the agents panel plan. This plan depends on it, so it
is repeated here with the same letters, as that plan gives them at commit
`4cbff854c`. The agents panel plan holds the full item.

- **Root question:** How does each kind of machine get a model login, with no
  login passing through a party that its vendor or its owner did not allow?
- **A.** Mokly sandboxes use the cloud gateway. Members' machines use only a
  local sidecar with that machine's logins, so Mokly credits never reach
  them.
- **B.** The cloud gateway everywhere. Mokly credits and every stored login,
  a personal subscription included, work on every machine.
- **C.** The cloud gateway everywhere, plus a local sidecar on a member's
  machine as a choice. `mokly connect` then signs the turn token for a local
  login.
- **D.** The cloud gateway carries stored logins and Mokly credits on every
  machine. A member's own machine can also use its machine login, with no
  sidecar and no turn token, behind an opt-in runner setting that a Mokly
  sandbox never sets.
- **E.** D, but the cloud gateway carries a subscription only after its
  vendor confirms Mokly in writing.
- **Recommendation in the agents panel plan:** D, or E if Anthropic's
  permission does not cover Mokly.
- **Effect here:** under B, `connect` needs no login work. Under A or C,
  Milestone 11 adds a local sidecar. Under D or E, Milestone 11 adds the
  machine login, and decision 18 must let the pinned program read it.

### 18. Agent programs on a member's machine (open)

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/runner-agents/src/claude/launch.rs:26` and
  `crates/runner-agents/src/codex/launch.rs:25` in `Firna-AI/agent-runner`
  at `e26c691`.
- **Terms:**
  - **Version pin:** the one version of `claude` or `codex` that the runner
    accepts. Today it is Claude Code 2.1.318 and Codex 0.170.0.
- **Background:**
  - The runner probes each agent program at start. It offers an agent only
    when the program reports the pinned version exactly.
  - A new pin needs a check of the stream format of that version, as the
    `runner-agents` README says.
  - Claude Code updates itself on most computers.
  - Design call D6 of 2026-12-02 says that `connect` uses the machine's own
    `claude` and `codex`, and names the versions that work.
- **Problem:** On most members' machines, the installed version is not the
  pinned version. Then `connect` offers no agent.
- **Impact if no action:** `connect` starts, but no turn runs on most members'
  machines. Each new pin breaks them again.
- **Root question:** How does a connected machine get an agent program that
  the embedded runner supports?
- **Options:**
  - **A.** Keep D6. `connect` uses the machine's own programs. When a version
    differs, it offers no such agent and prints the install command of the
    pinned version. The member must change their own install, and a
    self-update undoes the change. Effort: Small.
  - **B.** `connect` installs the pinned versions from npm into a private
    cache folder of Mokly, and uses only these. The member's own programs
    stay as they are. The first run downloads both programs. The session
    sandbox template fills the same cache when it is built. Effort: Medium.
  - **C.** agent-runner accepts a range of versions, each checked, and
    `connect` uses the machine's own programs. The runner must then parse
    each version in the range, and the range still lags each new release.
    The agent-runner page `docs/turns-and-agents.md` already asks for a
    range. Effort: Large.
  - **D.** agent-runner offers a program at or above its pin, and marks a
    newer version as unchecked in its `hello`. `connect` uses the machine's
    own programs, and the panel warns about an unchecked version. A vendor
    release that changes the stream format or the markers that the gateway
    checks then breaks turns with no check first. Added by the options
    check. Effort: Medium.
  - **E.** agent-runner installs its own pinned programs. Its build holds the
    npm package and the digest of each pin. When the settings give no path,
    `runner-agents` downloads the package, checks the digest, and runs the
    program from its own storage. `connect`, the session template, desktop
    sessions and own servers then share one source. It adds archive and
    platform code to agent-runner, and it ignores the member's npm settings,
    such as a registry mirror. Added by the options check. Effort: Large.
- **Left out:**
  - The agent programs inside the `@mokly/mokly` npm package. It
    redistributes Claude Code, and every CLI install and every cloud build
    would then download both programs. B gives the same pin without that
    cost.
  - A runner release that holds the agent programs, as the agent-runner
    update doc allows. `connect` embeds the runner as a library, so no runner
    release runs. Self-update runs only on Linux, and a Mokly feed would
    redistribute Claude Code.
  - The machine's own program when it matches, and B otherwise. A match is
    rare, and the runner gives each agent its own configuration folder, so
    the member's install adds only the binary.
  - A container image with the pinned programs. It needs Docker on every
    machine. On macOS, the checkout's `node_modules` holds the macOS build of
    the CLI that serve needs, and a Linux container cannot run it.
- **Assumptions:**
  - All options keep one runner build for every place (decision 1 G).
  - A, B and E keep exact pins, from the agent-runner code. The reason
    holds: a new version can change the stream format and the gateway
    markers. C and D drop the exact pins.
  - A, B, C and D let the host program give each program path, from the
    `runner-agents` README. E drops it.
- **Wider fix:** E. Each program's source then stays next to its pin, so every
  program that hosts the runner gets a supported program. The plan first
  named B. The options check changed it to E.
- **Previous examples:** The session template of the agents panel plan pins
  `claude` and `codex` for the same reason. Conductive pins both programs
  through npm, with an integrity hash for each package, in
  `runner/sdk-helper/package-lock.json`.
- **Related:** Decision 15. Under 15 D or E, a turn on a member's machine can
  use the machine login. The runner gives each agent process a private
  configuration folder, which hides that login today. So under B and E, the
  runner change of 15 D must also let the pinned program read the machine
  login.
- **Recommendation:** B. It works on every machine with no change to the
  member's own tools, and the runner keeps its tested pins. E protects the
  codebase best, but it moves the work into agent-runner for every host.
- **Action:** ask the user, because B downloads and runs vendor programs on
  members' machines, which no requirement covers, and it replaces D6.

### 19. Limits on connected machines (open)

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Security.
- **Location:** None.
- **Background:**
  - Each link holds a WebSocket, an HTTP/2 connection and a runner receiver
    on one `mkc-api` replica.
  - Design call D14 allows one active session for each checkout. Design call
    D16 says that members' own machines do not count toward the limit of two
    active sessions.
  - Builds have a cap for each process, `MKC_BUILDS_PER_PROCESS`, and wait
    in a queue. The upload admission refuses at once with 503 when a process
    is full.
    Desktop grants allow 20 attempts for each peer IP in 60 seconds.
- **Problem:** No rule limits the links of one member or of one replica, or
  the rate of new links.
- **Impact if no action:** One member with many checkouts, or a script, can
  hold enough links to slow every replica. A loop of exchanges for one
  checkout ends and starts sessions again and again, and each change sends a
  notice to every open viewer of the project.
- **Root question:** How does the API keep the load of connected machines
  within its capacity, so that one member or one script cannot take it from
  the others? The options check of 2026-12-02 rewrote this question, because
  the first one counted only open links.
- **Options:**
  - **A.** A cap for each process only, as a deployment setting. A full
    replica refuses the link, and `connect` tries again, often on another
    replica. One member can still fill every replica. Effort: Small.
  - **B.** A, plus at most 5 active connected sessions for each user account,
    across all its workspaces. The count is made after an exchange ends the
    earlier session of its checkout. The sixth exchange is refused with a
    message that names the open sessions. A deployment setting holds the
    number. Effort: Small.
  - **C.** A, plus a cap for each workspace that grows with its seats. Free
    seats are unlimited, so the cap grows with each account that a workspace
    adds. Effort: Medium.
  - **D.** No cap beyond one session for each checkout. The machine computes
    the checkout identity, so this limits no script. Effort: Small.
  - **E.** B, plus the rate windows of desktop grants on code creation and on
    the exchange: at most 20 attempts for each peer IP in 60 seconds, then
    429 `rate-limited` with `Retry-After`. It reuses the store of
    `crates/mkc-store-pg/src/rate_limit.rs` and an existing reason. An office
    behind one address shares one window. Added by the options check.
    Effort: Small.
  - **F.** B, but a full cap first ends the member's oldest offline session,
    and refuses only when all five are online. A sleeping laptop can then
    find its session ended. Added by the options check. Effort: Small.
  - **G.** One budget for every long-lived connection of `mkc-api`, for each
    process and each member, weighted by kind. Links and live channel
    sockets take from it, and a later kind gets the limit too. It reaches
    into the live channel, which is not on `main` yet. Added by the options
    check. Effort: Large.
  - **H.** B, with the links on their own Deployment behind the connect
    Service, so that link load never slows REST requests. It needs a new
    workload, its Helm values, its identity and its smoke test. Added by the
    options check. Effort: Large.
- **Left out:**
  - A fixed cap for each workspace, because invitations are unlimited and new
    workspaces start on Free. It stops no script that B misses, and it limits
    large teams.
  - A cap for the whole cluster, because the cap for each process times the
    replica ceiling already limits the total.
  - A count for each IP address alone, because members share office and
    cloud addresses.
  - A queue for links, because a link is interactive, and A already retries.
- **Assumptions:**
  - All options keep D14 and D16, design calls of 2026-12-02. Their reasons
    hold.
  - A to G keep the links on the API replicas, a call of this plan. H drops
    it.
  - A to D and F to H limit only open links. E drops it.
  - The number 5 is not measured. A deployment setting lets operators change
    it without a release.
- **Wider fix:** G. B and E protect against links only. G limits every kind
  of long-lived connection. The plan first named B. The options check
  changed it to G.
- **Previous examples:** `MKC_BUILDS_PER_PROCESS` for builds, the upload
  admission, the rate windows of desktop grants, and the limit of two active
  sandbox sessions in the agents panel plan.
- **Recommendation:** E. It keeps B and adds the windows that the API's other
  code exchanges already have, at small cost and with an existing reason. The
  plan first recommended B. The options check changed it to E. F can join E
  if no machine that is gone should hold a slot.
- **Action:** ask the user, because the recommended option adds two refusals
  and a rate window.

## Design

### Design calls of the brainstorm, 2026-12-02

The orchestrator of the agents panel workspace made these calls in the
brainstorm. This plan keeps each one, except D6, which decision 18 asks
again.

- **D1.** `mokly connect` is a command of the MIT CLI. It takes an endpoint
  and a token, and names no cloud.
- **D2.** The link is a public Mokly protocol doc. Mokly Cloud implements the
  host side in `mkc-` crates.
- **D3.** Members run `npx @mokly/mokly@latest connect`, which starts the
  checkout's own `mokly serve`, so serve keeps the checkout's pinned version.
- **D4.** The `mokly` binary embeds the runner on macOS and Linux. `connect`
  refuses to start on Windows, because agent-runner does not support Windows
  and publishes no releases.
- **D5.** Mokly's session sandbox template pins the CLI version used for
  `connect`.
- **D6.** `connect` uses the machine's own `claude` and `codex` programs, and
  names the versions that work. Decision 18 asks this again.
- **D7.** The link forwards screen requests only to the serve that `connect`
  started, on loopback, with a loopback `Host`.
- **D8.** The session host forwards no reader's cookies or credential headers
  to the machine.
- **D9.** Only the member who ran `connect` can send turns. The link token is
  tied to that member, the project, and the checkout.
- **D10.** Other project members view a connected session's screens through
  the session host. `connect` prints that members can view them.
- **D11.** "Connect a machine" in the app gives a command with a one-use code
  that expires after 10 minutes.
- **D12.** The project comes from the checkout's `origin` remote and its
  configuration path. The branch is the checkout's current branch, as the
  desktop local mode plan matches checkouts.
- **D13.** A connected session starts from the checkout as it is,
  uncommitted changes included.
- **D14.** One connected checkout runs one active session at a time.
- **D15.** A session on a member's own machine has no Publish button at
  first, because the checkout has its own Git. Mokly sandboxes keep Publish
  through the App (agents-panel decision 3 A).
- **D16.** Members' own machines use no sandbox minutes and do not count
  toward the limit of two active sessions.
- **D17.** The panel shows the machine as offline while the link is down. The
  session ends when `connect` stops. The runner's outbox keeps events across
  reconnects.
- **D18.** `connect` warns that the agent runs commands as this user with no
  approval prompts, says that Ctrl-C ends the session, and recommends a
  container.

### The link

Each item is my call of 2026-12-02.

- **One WebSocket that carries one HTTP/2 connection.** `connect` dials one
  WebSocket. Its binary messages carry the bytes of one HTTP/2 connection,
  and the machine is the HTTP/2 server. Reason: HTTP/2 gives streams, flow
  control for each stream, and cancellation. A screen request stays an HTTP
  request from end to end, and `h2` and `hyper` are already in the
  workspace. Not chosen: yamux, which adds a dependency and still needs
  HTTP on each stream. Our own framing, which must build its own flow
  control. Two sockets, which breaks decision 12 E.
- **Three channels.** The host opens each stream, because it is the HTTP/2
  client. The runner channel is one long full-duplex request: its request
  body carries commands, and its response body carries events. The status
  channel is one long request whose response carries JSON lines from the
  machine: serve states, branch changes, and the goodbye. Each other request
  is a screen request for serve. The `:authority` of a stream names its
  channel, so no serve path is reserved.
- **The runner stream on both sides.** Each side wraps the runner channel as
  a byte stream and passes it to `runner_transport::stdio::attach`. In
  `mkc-api`, `runner_receiver::Receiver::accept` takes that transport with
  no bearer. The link token already proved the machine, so the `Acceptance`
  policy is bound to the link. On the machine, the embedded runner's
  `Connector` waits for the next runner channel. The host opens a new runner
  channel when the old one ends while the link stays up. Needed by
  agents-panel Milestone 10.
- **The runner channel opens only with a handler.** The host opens the
  runner channel only when a runner handler is registered for the link.
  Until agents-panel Milestone 10 lands, no handler exists, and the runner
  on the machine waits.
- **Screen forwarding on the machine.** `connect` reads each screen request
  with `hyper`. It sets `Host` to serve's own loopback address, removes
  `Cookie`, `Authorization`, `Proxy-*` and `Forwarded` headers, and sends the
  request to serve only. It refuses upgrades and `CONNECT`. Bodies stream in
  both directions, so serve's event stream works. Reason: D7 then holds on
  the machine and does not depend on the host. D8 holds twice.
- **The shared crate.** A new MIT crate, `mokly-link`, holds the wire types,
  the WebSocket byte stream, and the HTTP/2 setup of both roles. `mokly-cli`
  uses the machine role, and the `mkc-` crates use the host role. Reason: the
  cloud may depend on Mokly, so both sides share one implementation, as the
  sidecar and the backend share the turn token format.
- **Limits.** The machine allows 100 concurrent streams. Each stream window
  and the connection window are 1 MiB. A header list holds at most 64 KiB.
  The runner channel keeps the runner limit of 8 MiB for each message. A
  slow reader then slows only its own stream.
- **Versions.** The exchange carries the link protocol version. A host
  refuses a version that it does not accept, and `connect` prints the
  command that gets the newest CLI.

### Codes, tokens and checkouts

Each item is my call of 2026-12-02.

- **The connect code.** A member creates a code from a project in the app.
  The code is 128 random bits, works once, and expires after 10 minutes
  (D11). The host stores only its SHA-256. `connect` takes it from
  `--code` or `MOKLY_CONNECT_CODE`, and the endpoint from `--endpoint` or
  `MOKLY_ENDPOINT`. The endpoint uses `https`, or `http` only on loopback.
  Reason: builds already pass `MOKLY_ENDPOINT`, and a used code is worthless
  in a shell history.
- **The exchange.** `connect` posts the code and a description of the
  machine: the link protocol version, the CLI version, the platform, the
  machine label, the checkout identity, the normalised `origin` remote, the
  configuration path, the branch, and the head commit. The host answers with
  a link token, the link URL, the host origin for serve, and the address of
  the session in the app.
- **The link token lives in memory only.** It is 256 random bits, tied to
  the member, the project and the checkout (D9), and works until its session
  ends. `connect` uses it for each reconnect and never writes it to disk.
  Reason: the agent runs as the same user and can read every file of that
  user. A stored token would only save one visit to the app.
- **The project check.** The exchange resolves the checkout's project from
  its `origin` remote and configuration path (D12). It refuses a checkout
  that resolves to another project than the code's.
- **The checkout identity.** It is the first 16 hex characters of the
  SHA-256 of a machine ID, the real path, and the configuration path.
  `connect` creates the machine ID once, as a random value in the user's
  state folder. It is not a secret. Reason: two Codespaces of one repository
  have the same path, and without the machine ID the second exchange would
  end the first session. Desktop local mode keeps its own identity, because
  it never leaves the computer. The options check of 2026-12-02 found this
  gap.
- **A new run replaces the old session.** An exchange for a checkout that
  still has an active session ends that session first. Reason: D14 then holds
  also after a crash of `connect`, which sends no goodbye.
- **The machine label.** The label is `--name`, or else the host name.
  Project members see it in the panel.
- **Mokly sandboxes use the same path.** `mkc-api` creates a code for the
  session and passes it to the sandbox in `MOKLY_CONNECT_CODE`. Needed by
  agents-panel Milestone 9.

### The command

Each item is my call of 2026-12-02.

- **The checkout's own serve.** `connect` runs the first
  `node_modules/.bin/mokly` from the configuration's folder upward, as cloud
  builds find the CLI. It passes `--config`, `--port 0`, `--host-origin` with
  the origin from the exchange, and the JSON reporter of the desktop local
  mode plan. A missing CLI, or a CLI older than the first release with
  `--host-origin`, stops `connect` with the install command.
- **Serve supervision.** `connect` starts serve again after a crash, with a
  delay from 1 second up to 30 seconds. The status channel reports each serve
  state. Needed by agents-panel Milestone 12.
- **The embedded runner.** The runner roots hold the checkout root only. Its
  state file is new for each session, in the user's state folder under the
  checkout identity. Self-update, ports, skills, the context folder, secret
  runs and backend tools stay off. Reason: `connect` knows the port of serve,
  and a source edit needs none of the rest.
- **The runner helpers.** The runner starts `{program} mcp` and
  `{program} git-credential` for each agent process. `mokly` must not take
  these names as top-level commands. So agent-runner lets the host program
  name its helper arguments, and `mokly` uses a hidden form under `connect`.
  Milestone 3 makes the change.
- **Windows.** `mokly-cli` depends on the agent-runner crates only on Unix
  targets. On Windows, `connect` refuses with a message that names WSL.
- **The banner.** Before the link opens, `connect` prints these facts: the
  agent runs commands as this user with no approval prompts (D18), a
  container is safer (D18), members of the project can read the session and
  its screens (D10), and Ctrl-C ends the session (D18). Then it prints the
  address of the session.
- **The end.** Ctrl-C sends the goodbye, stops a running turn, stops serve,
  and exits with code 0. A second Ctrl-C exits at once. When the host ends
  the session, `connect` prints why and exits.

### The host

Each item is my call of 2026-12-02.

- **Routes.** `POST /v1/connect/exchange` and the link upgrade
  `GET /v1/connect/link` share the `/v1/connect/` prefix on the API origin.
  The app creates codes with
  `POST /v1/projects/{projectId}/connect-codes`, which needs the session, the
  CSRF token, and the role owner, admin or member. Reviewers cannot connect,
  because they cannot start sessions.
- **Kubernetes.** The `/v1/connect/` prefix goes to its own Service with a
  `BackendConfig` of `timeoutSec: 3600`, as the live channel plan did for its
  socket. Previews get the same prefix on an nginx Ingress with 3,600-second
  read and send timeouts. The host pings every 25 seconds and closes a link
  with no pong for 60 seconds. Reason: on a GCP load balancer the timeout
  also ends a WebSocket, so each link reconnects at least once an hour, and
  the reconnect path is then always in use.
- **The online state.** The replica that accepts a link marks the link row
  online and names itself in the row. Each replica writes one heartbeat row
  for itself every 30 seconds. A closed link is offline at once. A sweeper
  marks offline each link whose replica heartbeat is older than 90 seconds. A
  trigger sends a notice through `mkc_live_notice` for each change of a link.
  Reason: database writes then grow with the replicas, not with the links.
  The options check of 2026-12-02 found the cost of a heartbeat for each
  link.
- **Access checks again.** The host checks the member's role every 30
  seconds, as the live channel does. A lost role ends the session, and
  `connect` exits with the reason.
- **Offline never ends a session.** A sleeping laptop comes back to the same
  session. The member ends a session in the panel, or with Ctrl-C.
- **Requests from other replicas.** Each replica serves an internal route
  for screen requests on a port that only pods reach. A NetworkPolicy admits
  only `mkc-api` and the catalogue server. A replica or the session host
  sends each screen request to the replica that holds the link. Needed by
  agents-panel Milestone 12. Runner commands of other replicas are agents
  panel work. My recommendation there: a Postgres notice to the holding
  replica, because a command must survive a replica restart.

### Scope of the user interface

My call of 2026-12-02: this plan draws "Connect a machine" and the machine
states in its mockup milestone, and the agents panel builds them in its panel
milestone. Reason: decision 12 E gives this plan the protocol, the command
and the host. The panel is the one place where a member sees sessions. So
when this plan merges, the command and the host work, and the panel shows
them later.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw the connect screens in the cloud mockups under
`docs/mockups/src/screens/product/viewer`, as screen components that the
agents panel pages import later. Each screen has a desktop and a mobile
variant.

- [ ] Draw "Connect a machine": the command with its code and a copy action,
      waiting for the machine, connected, the code expired, and the checkout
      of another project.
- [ ] Draw the machine states in the panel: online with the machine label and
      branch, offline, and ended because `connect` stopped.
- [ ] Draw the session list with the place of each session: a Mokly sandbox
      or a named machine.
- [ ] Register each screen in
      [Product mockups: viewer](../docs/protocol/cloud/product-mockups-viewer.md).
- [ ] Check the copy against
      [product copy](../docs/protocol/cloud/product-copy.md).
- [ ] Run the check that [the mockups README](../docs/mockups/README.md)
      gives. Smoke-test the changed pages.
- [ ] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 2: Documentation and protocol

Depends on: 1, decisions 18 and 19

State the requirements and the decisions of this plan. Each new page starts
with a status line that links this plan.

- [ ] Write `docs/protocol/mokly-connect.md`: the command, its arguments, the
      checkout rules, serve supervision, the agent programs of decision 18,
      the banner, the platforms, and the exit codes. Link it from
      [the protocol index](../docs/protocol/README.md).
- [ ] Write `docs/protocol/mokly-connect-link.md`: the exchange, the
      WebSocket, the HTTP/2 roles, the channels, the status lines, the
      limits, and the versions.
- [ ] Write `docs/protocol/cloud/connected-machines.md`: codes, link tokens,
      roles, D9, D10, D14, D16 and D17, the online state, the notices, the
      Service, and the limits of decision 19.
- [ ] Add the connect routes and their refusal reasons to
      [REST API](../docs/protocol/cloud/rest-api.md).
- [ ] Add the link to the [cloud architecture doc](../docs/architecture/cloud.md).
- [ ] Update [product direction](../docs/product-direction.md) phase 3.

## Milestone 3: Embedding changes to agent-runner

Depends on: none for the library entry and the helpers, and decision 18 for
the version TODOs

A sub-workspace on `Firna-AI/agent-runner` makes each change and merges it
into its `main`, as agents-panel Milestone 3 did. This plan then pins the
merged commit.

- [ ] Add a library entry that runs the runner from typed settings and a
      host `Connector`, so that a host program embeds the runner without a
      copy of the composition of `runner-cli`.
- [ ] Let the host program name the arguments of its `mcp` and
      `git-credential` helpers.
- [ ] Under decision 18 A or B: export each version pin with the npm package
      that holds it, so that a host program names or installs the pinned
      version. Today the pins are crate-private constants.
- [ ] Only if decision 18 chooses C or D: accept a checked range of versions,
      or a version at or above the pin, for each agent program.
- [ ] Only if decision 18 chooses E: install each pinned program, with a
      digest check, when the settings give no path.
- [ ] Record the merged commit for Mokly to pin.

## Milestone 4: Link crate

Depends on: 2

- [ ] Add the MIT crate `mokly-link` with the wire types of the exchange and
      the status lines, the WebSocket byte stream, and the HTTP/2 setup of
      the machine role and the host role.
- [ ] Test both roles against each other over an in-process pipe: the three
      channels, flow control, a cancelled stream, and a dropped socket.
- [ ] Write the crate README.

## Milestone 5: The connect command with serve

Depends on: 4, and desktop local mode Milestone 4 on `main`

The desktop local mode plan, on branch
`calummoore/local-mode-desktop-support-3cij`, adds `--host-origin` and the
JSON reporter to serve.

- [ ] Add `connect` to the grammar in `crates/mokly-cli`, with the help
      snapshot and the refusal on Windows.
- [ ] Read the checkout: its root, its identity, its normalised `origin`
      remote, its configuration path, its branch and its head.
- [ ] Find the checkout's CLI, check its version, and supervise serve. Needed
      by agents-panel Milestone 12.
- [ ] Exchange the code, take the code and the endpoint from the
      environment too, hold the link, and reconnect with a delay from 1
      second up to 30 seconds. Needed by agents-panel Milestone 9.
- [ ] Forward screen requests to serve with a loopback `Host` and without
      credential headers. Send the status lines and the goodbye.
- [ ] Print the banner, and end on Ctrl-C and on a host end.
- [ ] Test against a host of `mokly-link` in the same process: each refusal,
      the forwarding rules, a serve crash, and a reconnect.
- [ ] Add `docs/guides/cli/connect.md`, and update
      [the Mokly CLI README](../crates/mokly-cli/README.md).

## Milestone 6: The embedded runner

Depends on: 3, 5, decision 18

- [ ] Pin the agent-runner commit of Milestone 3 for Unix targets, and run
      the runner through its library entry over the runner channel.
- [ ] Provide the agent programs as decision 18 chooses. Under B, install the
      pinned versions into the cache folder from a lock file with an
      integrity hash for each package, after the exchange, so that a slow
      download never expires the code. Add the command that fills the cache
      for the session template. Needed by agents-panel Milestone 9.
- [ ] Test a runner `hello` that reaches a test receiver through the link,
      and a reconnect that resends unconfirmed events.

## Milestone 7: Codes and links in Postgres

Depends on: 2, decision 19

- [ ] Add the tables of the connect codes and the links to `mkc-db`, with
      their store in `mkc-store-pg`.
- [ ] Add `POST /v1/projects/{projectId}/connect-codes` and the reads of a
      project's links, with the OpenAPI document.
- [ ] Add `POST /v1/connect/exchange`: the code check, the project check, the
      end of an earlier session of the checkout, and the limits of decision 19.
- [ ] Add a store function that creates a code for a session of a Mokly
      sandbox. Needed by agents-panel Milestone 9.
- [ ] Test each route and each refusal against Postgres.

## Milestone 8: Link listener

Depends on: 4, 7

- [ ] Accept `GET /v1/connect/link` in `mkc-api` with the link token, and
      start the host role of `mokly-link`.
- [ ] Write the online state and the goodbye to the link row, write the
      heartbeat of each replica, and add the sweeper of the links of stale
      replicas.
- [ ] Check the member's role every 30 seconds.
- [ ] Add the seams that the agents panel uses: a runner handler that takes
      the runner transport of a link, and a function that sends one screen
      request to the serve of a link. Needed by agents-panel Milestones 10
      and 12.
- [ ] Test with the machine role of `mokly-link` in the same process: a
      screen request, a declined runner channel, a lost role, and a closed
      socket.

## Milestone 9: Replicas and Kubernetes

Depends on: 8, decision 19

- [ ] Serve the internal screen route on a port that only pods reach, and
      send each screen request to the replica that holds its link. Needed by
      agents-panel Milestone 12.
- [ ] Add the connect Service, its `BackendConfig`, the NetworkPolicy, and
      the preview Ingress under `infra/`.
- [ ] Add the cap for each process of decision 19 as a deployment setting.
      Set its default from a measurement of the memory of one busy link, an
      8 MiB runner message and the 1 MiB windows included, against the memory
      limit of the API container. Save the measurement under
      `.context/mokly-connect/`.
- [ ] Test a replica restart: the link comes back on another replica, its
      state goes offline and online, and screen requests reach it.

## Milestone 10: Link notices

Depends on: 7, and the merge of the live-channel foundation

- [ ] Add the trigger that calls `mkc_live_notice` for each change of a link.
- [ ] Test the notices against Postgres, a rolled-back write included.

## Milestone 11: Machine logins

Depends on: 6, decision 15

Keep this milestone only if decision 15 chooses A, C, D or E. Under B, delete
it, because the turn credential of `mkc-api` already names the cloud gateway.
The agents panel plan makes the agent-runner change that D and E need.

- [ ] Under A or C: run a local sidecar from `connect` with the logins that
      decision 15 allows, sign the turn tokens of local logins, and pass the
      local gateway in the runner's settings.
- [ ] Under D or E: turn on the runner setting for the machine login on a
      member's machine, never in a Mokly sandbox, and let the agent programs
      of decision 18 read that login.
- [ ] Update `docs/protocol/mokly-connect.md` with the logins of the machine.

## Milestone 12: Live proof

Depends on: 5, 6, 8, 9

- [ ] Run `mokly connect` from the workspace build against the cloud dev
      stack of `npm run dev:cloud`. Create a code, see the link online, read
      a screen through the internal route, and see the runner `hello` at a
      test handler.
- [ ] Run the same proof against a preview environment from a Linux machine
      and from a Mac, through the connect Service.
- [ ] Save the evidence under `.context/mokly-connect/`.

## Milestone 13: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the npm release with `connect`, run
      `npx @mokly/mokly@latest connect` against production. Then the session
      template of agents-panel Milestone 9 pins that release (D5).
