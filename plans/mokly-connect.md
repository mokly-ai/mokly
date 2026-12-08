# Mokly connect

Status: Active. On branch `calummoore/agents-panel-mokly-connect-plan-o4ll`.
[PR #750](https://github.com/mokly-ai/mokly/pull/750) is open as a draft. The pull request that completes the work deletes this
plan, as the `plans` skill says. Cal approved the plan on 2026-12-04 ("plan
is approved"). The same day, agents-panel decision 180 narrowed it to v1:
Mokly's own E2B sandboxes only, with Claude only. The parts that only
members' own machines need are under "Later work". Cal answered decisions
200, 201, 202 and 207 on 2026-12-04, and decisions 203, 208 and 210 to 213 on
2026-12-06. Decisions 204, 205, 206 and 209 were settled on 2026-12-05 as
design calls under agents-panel decision 181 C. Cal answered decision 214 on
2026-12-07, and decisions 215, 216 and 217 on 2026-12-08. On 2026-12-08 Cal
also answered the fact under 204: Futex and Firna are one owner. Milestone 13
sends items 470 and 472 to 476 of 2026-12-07 to Cal, and Milestone 14 sends
items 500 and 501 of 2026-12-08, each as a follow-up item. The final review of
Milestone 13 sends items 526, 536, 537 and 544 of 2026-12-08 to Cal, each as a
follow-up item.

Process rules from the agents panel plan, 2026-12-06: decision 184 D runs
Milestones 12 and 13 now, beside the other work, and gives a code milestone
one review round, with a second round only after a fix of a High finding.
Decision 182 A: when Codex refuses, the step waits, and it is retried once
each time Codex answers again; a Codex action never moves to another model.
Decision 183 B: each session reads the shared skills from the updated
`Firna-AI/skills` checkout.

Mokly Cloud adds an agents panel beside its viewer, in the
[agents panel plan](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md)
on branch `calummoore/adding-agents-panel-plan-brrd`. A branch that Mokly
makes there works as a Conductive workspace: one E2B sandbox for the branch,
and any number of agent sessions on it, shown as tabs. The sandbox holds the
checkout, `git` and `gh`, the Mokly MCP server, the runner of
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner), and
`claude`. This plan adds `mokly connect`, a command of the MIT `mokly` CLI.
It holds one outbound link from the sandbox to Mokly Cloud. The link carries
the runner protocol and the screen requests to the `mokly serve` that
`connect` starts, so the viewer shows the sandbox's live screens "like serve
over the remote", in Cal's words.

This plan builds the public link protocol, the command, the agent-runner
changes that let `mokly` embed the runner, and the host side of the link in
Mokly Cloud. It does not build the branch sandboxes, session records, turns,
the model gateway, the GitHub credential helper, the MCP server, the session
host, or the panel. The agents panel plan builds them. Its sandbox
milestones 9, 10 and 12 wait for the merge of this plan. Each TODO that one of
those milestones needs ends with "Needed by agents-panel Milestone N". The
public protocol keeps the parts that later own machines need, such as the
one-use code and the checkout description, so that the later plan adds no
second protocol.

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
  record on the computer, and copies it to Postgres after a sign-in. Desktop
  sessions are later work (decision 180).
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
- **175 C**, 2026-12-04: the × of a session tab only hides the tab. No
  session ends. It replaced decision 31 C of 2026-12-03, which ended a
  session after 30 minutes of inactivity. So a link never ends with a
  session. It ends when its branch sandbox is lost or destroyed.
- **42 B**, 2026-12-03: Mokly stops a turn after 2 hours, and the panel says
  why. The turn token expires a little after the cap.
- **50 B**, 2026-12-03: the gateway reads a cut answer to its end only for
  the logins that Mokly meters, which are Mokly's own keys. Other logins
  cancel at once. It narrows decision 21 C.
- **180**, 2026-12-04, Cal: the v1 direction. In his words: "for v1, lets
  only support using our own cloud sandboxes (which will use connect - which
  will function like serve over the remote) later we will enable support for
  running locally, and running connect yourself", and "we can just support
  claude for now". One sandbox serves a branch and all its sessions. No
  Publish button: the agent commits and pushes with `git` and `gh`.
- **151 A**, 2026-12-04: a lost sandbox frees its place at once. The next
  message starts a new sandbox from the branch as pushed.
- **154 B**, 2026-12-04: at most two unpaused branch sandboxes in a
  workspace. A start past the limit pauses the sandbox that has been idle
  longest.
- **174 C**, 2026-12-04: the base prompt says nothing about commits or
  pushes. The live screens never wait for a push, because `connect` serves
  the sandbox's files.
- **176 A**, 2026-12-04: the sandbox's Mokly MCP server lists the
  catalogue's entries, renders a screen to a picture, and reads serve's build
  errors. The agents panel's call of the same day: `mokly connect` runs it
  and registers it with its embedded runner, so `mkc-api` sends no
  `mcpServers`.
- Repository rule: Mokly never depends on the cloud. So the link is a public
  Mokly protocol under `docs/protocol/`, and Mokly Cloud implements its host
  side in `mkc-` crates. Live cloud features use Rust, Postgres and
  Kubernetes (Cal, 2026-11-24).

### 15. Logins of a session: D

This decision belongs to the agents panel plan. Decided 2026-12-04, Cal:
**D**, for v1, where only Mokly sandboxes run. Mokly's gateway carries Mokly
credits, API keys and stored subscriptions. The machine logins of members'
own machines wait for the later plan. Not chosen: **A**, a local sidecar
only on members' machines. **B**, the cloud gateway everywhere. **C**, B
plus a local sidecar. **E**, no stored subscription until Anthropic confirms
Mokly in writing.

Effect here: `connect` in a sandbox needs no login work, because each turn
credential of `mkc-api` names the cloud gateway. Milestone 11, machine
logins, moved to "Later work" on 2026-12-04.

### 18. Agent programs on a member's machine: D

Decided 2026-12-03, Cal: **D**. Cal's words: "D - agent-runner should neg".
His message ended there. The rest of his sentence is pending, and the
orchestrator of the agents panel workspace asks him for it. The rest can
narrow how agent-runner treats a newer version, so the TODOs that build the
version rule wait for it.

The choice: agent-runner offers an agent program at or above its version
pin, and marks a newer version as unchecked in its `hello`. `connect` uses
the machine's own `claude` and `codex`, and the panel warns about an
unchecked version. A program below the pin is not offered. The pin is the one
version of each program that agent-runner checks: Claude Code 2.1.318 and
Codex 0.170.0 at commit `e26c691`. Accepted risk: a vendor release that
changes the stream format, or the markers that the gateway checks, breaks
turns before anyone checks that release.

Not chosen:

- **A.** The exact pin, and `connect` prints the install command of the
  pinned version. The member must change their own install, and a self-update
  undoes the change.
- **B.** `connect` installs the pinned versions from npm into a private cache.
  It was the recommendation. It downloads vendor programs on members'
  machines.
- **C.** A checked range of versions. The range still lags each new release.
- **E.** agent-runner installs its own pinned programs for every host. It was
  the wider fix. It adds archive and platform code to agent-runner.

Left out: the programs inside the `@mokly/mokly` package, a runner release
that holds the programs, the member's program only when it matches, and a
container image. The options check report gives the reasons, in
`.context/mokly-connect/options-check-2026-12-02.md`.

D settles design call D6: `connect` uses the machine's own programs. Under
decision 15 D or E, the runner change of that decision lets these programs
read the machine login.

Deferred on 2026-12-04 by decision 180. In v1 only Mokly sandboxes run
`connect`, and the session template pins `claude` at the runner's exact pin.
So the runner's exact check already holds there, and v1 needs no version
change in agent-runner. The version rule of D and the warning about an
unchecked version moved to "Later work". The rest of Cal's sentence no
longer blocks v1.

### 19. Limits on connected machines: E

Decided 2026-12-03, Cal: **E**. The options check of 2026-12-02 wrote the
root question: how does the API keep the load of connected machines within
its capacity, so that one member or one script cannot take it from the
others?

The choice has three parts:

- A cap on the links of each `mkc-api` process, as a deployment setting.
- At most 5 active connected sessions for each user account, across all its
  workspaces. The count is made after an exchange ends the earlier session of
  its checkout. A sixth exchange is refused with a message that names the
  open sessions. A deployment setting holds the number.
- The rate windows of desktop sign-in grants on code creation and on the
  exchange: at most 20 attempts for each peer IP in 60 seconds, then 429
  `rate-limited` with `Retry-After`. They reuse the store of
  `crates/mkc-store-pg/src/rate_limit.rs`.

Not chosen:

- **A.** The cap for each process only. One member can still fill every
  replica.
- **B.** A and the cap for each member, without the rate windows. A loop of
  exchanges stays under every count cap.
- **C.** A cap for each workspace that grows with its seats. Free seats are
  unlimited.
- **D.** No cap beyond one session for each checkout. It limits no script.
- **F.** E, where a full cap first ends the member's oldest offline session.
- **G.** One budget for every long-lived connection of `mkc-api`. It was the
  wider fix. It reaches into the live channel.
- **H.** The links on their own Deployment.

My call of 2026-12-03: an offline session counts toward the cap until it
ends. The inactivity end of agents-panel decision 31 C ends it after 30
minutes with no turn and no member in its panel, so a machine that is gone
frees its slot without F. Cal gave no reason for E. Its recommendation said
that it adds the windows that the API's other code exchanges already have,
at small cost and with an existing reason.

Narrowed on 2026-12-04 by decision 180. v1 keeps the cap for each process
and the rate window on the exchange, because the exchange route is public.
In v1 only `mkc-api` creates codes, so no code route and no window on code
creation exist yet. The cap of 5 connected sessions for each user account
moved to "Later work", because the limit of two unpaused branch sandboxes
(decision 154 B) bounds the links of each workspace in v1.

Changed on 2026-12-04: decision 175 C replaced 31 C, so no session ends. The
call above on offline sessions waits with the cap, for the later plan of
members' own machines.

### 200. Who builds the local mode work that v1 needs: F

Decided 2026-12-04, Cal: **F**, with the goal "get the sandbox serve to show
up in cloud browser and desktop". The orchestrator of the agents panel plan
passed the answer on.

- This plan builds local mode Milestone 4 of `plans/desktop-local-mode.md`
  (branch `calummoore/local-mode-desktop-support-3cij`) as written there, in
  Milestone 14: `mokly serve --host-origin {origin}` with its CORS,
  `frame-ancestors` and render authorization, the frame probe in served
  documents when a host origin is set, the JSON reporter for the listening,
  ready, failed and stopped states, HTTP tests for each admitted and refused
  origin, the CLI README and `docs/guides/cli/serve.md`.
- Agents-panel Milestone 12 builds local mode Milestone 5, the `live` prop of
  `@mokly/viewer` and `serveLiveSource`, with its credentialed transport.
  The agents panel plan records this in `bbb852414`. This plan does not
  build the viewer change.
- `docs/protocol/mokly-serve-host.md` states the host serve contract, with
  a status line that links Milestone 14. Serve's refusal of every other
  origin is part of the contract.
- The local mode plan is not told now. Its orchestrator notes it when its
  work resumes.

Not chosen:

- **A.** Wait for the local mode plan, which is stopped.
- **B.** Local mode Milestone 4 only, from `main`. It left local mode
  Milestone 5 with no owner.
- **C.** `connect`'s forwarder adds the headers and the probe. It has no
  composition data for the probe's map, and it removes serve's render
  check.
- **D.** Local mode Milestones 4 and 5 here. Milestone 5 changes the viewer
  files that agents-panel Milestone 12 changes.
- **E.** Serve inside the `connect` process with a typed host setting and no
  public flag in v1.
- **G.** `connect` passes the flag only when its serve has it, and the
  agents panel builds both local mode milestones.

Left out: screens without the frame probe, and a static build after each
turn. The options check of 2026-12-04 is in
`.context/mokly-connect/options-check-200-2026-12-04.md`.

### 201. The REST reasons of three connect refusals: D

Decided 2026-12-04, Cal: **D**. The orchestrator of the agents panel plan
passed the answer on.

- Three new reasons: `connect-code-invalid` (`bad-request`, 400) for an
  unknown, used or expired connect code, as `desktop-grant-invalid` is;
  `connect-unsupported-version` (`failed-precondition`, 426) for a link
  version that the API does not accept, as `upload-unsupported-version` is;
  and `connect-token-invalid` (`unauthenticated`, 401) for a link token that
  the API does not accept, the token of a replaced link included.
- One function gives the HTTP status of each reason. The renderer and both
  tests use it in place of their own lists, and
  `docs/protocol/cloud/rest-api.md` says that these reasons carry their own
  status in place of a fixed list. Behaviour does not change.
- Milestones 7 and 8 build the deferred refusals with these reasons, connect
  both handlers to the router, and mark both operations implemented.

Not chosen:

- **A.** The three reasons without the one status function. It was the
  first recommendation, with D.
- **B.** No new reason: `not-found` for a bad code, and wider texts of
  `upload-unsupported-version` and `unauthenticated`. Each reused reason
  then holds two meanings.
- **C.** Two new reasons, with one `connect-unauthorized` (401) for both a
  bad code and a bad link token.

Left out: one reason with a cause in its data, and a reason each for an
unknown, a used and an expired code. The options check of 2026-12-04 is in
`.context/mokly-connect/options-check-201-2026-12-04.md`.

### 202. When the API deletes connect codes and links: D

Decided 2026-12-04, Cal: **D**. A separate connect step of `mkc-api prune`,
as builds have, not inside the auth pruner, deletes:

- a code at its expiry plus `MKC_AUTH_LINK_RETENTION_SECONDS`, used codes
  included;
- a link at its replacement or at the end of its sandbox record, plus the
  same window. Until agents-panel Milestone 9 adds the record, the end is
  the Milestone 7 stand-in, the link's `ended_at`;
- a replica row whose heartbeat is older than the window and that no link
  names.

The step deletes in bounded batches, with partial indexes in the connect
migration, which is not on `main` yet, so it can still change. The
"Authentication Retention" section of
`docs/protocol/cloud/persistence-transactions.md`,
`docs/protocol/cloud/connected-machines.md` and `docs/ops/maintenance.md`
state the rule. The options check of 2026-12-04 rewrote the root question to
cover the replica rows, and its report is in
`.context/mokly-connect/options-check-202-2026-12-04.md`.

Not chosen:

- **A.** Codes and links in the authentication pruning job. It misses the
  replica rows and the links of lost sandboxes, and it names the wrong page.
- **B.** A foreign-key cascade from the sandbox record. A cascade runs when
  the record is deleted, not when it ends.
- **C.** Change nothing, and keep rows with no end.
- **E.** The agents panel deletes the rows when it ends a sandbox record. Every
  end path must call it, and the replica rows keep no rule.
- **F.** A reviewed retention map of every `mkc-db` table with a gate test. It
  was the wider fix. It is a new gate.

Left out: deleting a code during its exchange, because an expired, unused
code still keeps its row.

### 203. A link upgrade during shutdown: D

Decided 2026-12-06, Cal. The orchestrator of the agents panel plan passed
the answer on, recorded on the agents-panel branch at `73dc5a04d`. **D**: one admission step under the link registry lock takes the
shutdown-wait token before the 101. During shutdown an upgrade gets 503
`unavailable`. The upgrade table of `docs/protocol/cloud/connected-machines.md`
gets the row "the replica is not shutting down and holds fewer link sockets
than its cap" before the token row, and the Milestone 9 cap reuses the same
step. So during shutdown or at the cap a bad token gets 503 in place of 401.
Not chosen: A (accept and close inside the wait, which needs a second wait),
B (the refusal without the shared step), C (a new `shutting-down` reason).
It also settles finding 361 of the 201 D branch (the late upgrade after the
shutdown wait): the step refuses it. The item as it was asked follows.

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium.
- **Source:** Review, item 275 of the Milestone 8 review. It is the blocked
  wider fix of its findings 263 and 270.
- **Category:** Product bug.
- **Location:** `crates/mkc-api/src/connect/link/handshake.rs:79`,
  `crates/mkc-api/src/connect/link/maintenance.rs:58`, and the "Link
  Upgrade" table of `docs/protocol/cloud/connected-machines.md`.
- **Terms:**
  - **Link upgrade:** the `GET /v1/connect/link` request that becomes the
    WebSocket of a link.
  - **Shutdown wait:** up to 10 seconds in which a stopping API replica
    closes each link socket with code 1001 before the process exits.
- **Background:** On `SIGTERM`, a replica closes each link socket with 1001,
  so that each machine reconnects to another replica. An upgrade that began
  before the stop can finish its token lookup after the shutdown wait. The
  upgrade table has no row for a replica that is shutting down.
- **Problem:** No requirement says what a stopping replica answers to a link
  upgrade. The deferred direct fix still answers 101 and opens a socket that
  it closes a moment later.
- **Impact if no action:** The listener already closes a late socket with
  1001 at once, but nothing waits for that close. If the process exits
  first, the socket drops with no close code. In both cases the machine
  reconnects.
- **Root question:** Which link upgrades does a stopping replica still
  admit, so that each socket that it admits closes with 1001 before the
  process exits? The options check of 2026-12-04 rewrote this question.
- **Options:**
  - **A.** Accept the upgrade, and close the socket with 1001 inside the same
    10-second wait. The contract does not change. Effort: Medium. The 201 D
    branch found on 2026-12-05 that A also needs a second link wait after
    the HTTP drain, because an accepted upgrade can start after the first
    wait ends (follow-up item `connect-upgrade-after-shutdown-wait.md`,
    finding 361). The effort was Small.
  - **B.** Refuse each upgrade with 503 `unavailable` once shutdown starts,
    checked in one admission step under the registry lock. Add a row to the
    upgrade table, and widen the meaning of `unavailable` in `rest-api.md`.
    `mokly connect` already retries after a 503. Effort: Medium.
  - **C.** B with a new reason, such as `shutting-down`, chosen together with
    the reasons of decision 201. Effort: Medium.
  - **D.** B, built as one admission step under the registry lock that takes a
    shutdown-wait token before the 101, as the live channel does. The stop
    check also runs before the token lookup. The upgrade table gets one row
    before the token row: "The replica is not shutting down and holds fewer
    links than its cap: 503 `unavailable`". The Milestone 9 cap reuses the
    same step. During shutdown or at the cap, a bad token then gets 503 in
    place of 401, and the machine's retry gets 401 from another replica.
    Added by the options check. Effort: Medium.
- **Left out:**
  - A late socket that ends with no close code, because it breaks the 1001
    rule of the connected machines page.
  - A readiness probe that fails at the stop, because it does not stop
    requests already in progress. A `preStop` delay can join any option in
    Milestone 9.
- **Assumptions:** All options keep the 1001 close of every held socket at
  shutdown, from the connected machines page.
- **Wider fix:** D. It prevents every admission condition that changes
  between the check and the socket's registration: the stop now, the cap
  later. The plan first named B. The options check changed it to D.
- **Previous examples:** Commit `56c586ed0` handles a build claim that returns
  after shutdown starts.
- **Related:** Decision 201 changes the same upgrade table, so both can be
  answered together.
- **Recommendation:** D. No admitted socket can be dropped at any timing, and
  the cap needs the same step. The plan first recommended B, and the options
  check refined it to D. A is right if no new refusal is wanted now.
- **Action:** ask the user, because B, C and D add a refusal that the
  upgrade table does not list, and the always-on rules give a new rejection
  to the user.

### 204. License notices of the embedded runner: D

Decided 2026-12-05 as a design call under decision 181 C of the
agents-panel plan; Cal can reverse it. The orchestrator of the agents panel
plan passed it on. **D**: a committed `THIRD-PARTY-NOTICES` file in the four Unix native
packages, with a pack test, and the package check accepts it for those
targets. `LICENSE` stays MIT. G becomes a follow-up item.

Cal answered the fact on 2026-12-08: Futex and Firna are one owner. The
`THIRD-PARTY-NOTICES` text copies the current `LICENSE` of agent-runner word
for word, so it keeps "Futex" now. If an agent-runner change names Firna in
its `LICENSE`, the notices follow at the next pin.
The item as it was asked follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Review, item 296 of the Milestone 6 review.
- **Category:** Repository rule.
- **Location:** `crates/mokly-cli/Cargo.toml` (the agent-runner dependencies),
  `packages/native-*/LICENSE`, and `scripts/release/package_reports.mjs:5`,
  which allows only `package.json`, `LICENSE` and `README.md` beside the
  binary.
- **Terms:**
  - **Native package:** the npm package `@mokly/native-{target}` that holds
    the `mokly` binary of one platform.
- **Background:**
  - Milestone 6 embeds agent-runner in the `mokly` binary on Linux and macOS.
    agent-runner is MIT, and its `LICENSE` names "Futex". Mokly's `LICENSE`
    names "Firna".
  - Through its crate `git2`, the runner links the bundled libgit2. libgit2
    is GPL-2.0 with a linking exception. It bundles PCRE code (PCRE or
    PCRE2, to check in `libgit2/deps/`), whose license asks for its notice
    in binary packages, and xdiff code under LGPL-2.1 or later headers.
  - Each native package ships only Mokly's `LICENSE`. The base binary already
    ships no notices of its other crates either, such as the MPL-2.0
    `lightningcss`.
- **Problem:** The next Linux and macOS releases with `connect` would ship
  the runner's code and libgit2's code without their license terms.
- **Impact if no action:** The npm release breaks the terms of the runner's
  MIT notice and of libgit2's licenses.
- **Root question:** Which license and notice texts must each published copy
  of the `mokly` binary carry, where do they live, and what keeps them
  complete when a dependency adds bundled C code? The options check of
  2026-12-04 rewrote this question.
- **Options:**
  - **A.** One release staging step puts one committed notice text into each
    native package's `LICENSE`: the runner's MIT notice, libgit2's
    `COPYING` with its linking exception, PCRE2's notice, and the xdiff LGPL
    line with its source location, with a pack test. Someone keeps the list
    by hand. Effort: Medium.
  - **B.** A, and you confirm whether Futex and Firna are one owner. If they
    are, the runner's notice can name that owner at the next pin, and
    Mokly's own `LICENSE` covers the runner. libgit2 still needs A. Effort:
    Medium.
  - **C.** Generate the notices of every linked dependency for each target,
    the C code of the `-sys` crates included, in the release step. It also
    covers the gap of the base binary. Its generation step can fail a
    release. A generator that reads only crate metadata misses libgit2's
    `COPYING`, so C also needs a hand-kept list of bundled C code. Effort:
    Large.
  - **D.** A's text in a separate committed notices file, such as
    `THIRD-PARTY-NOTICES`, in the four Unix native packages only. `LICENSE`
    stays the MIT text, so license scanners keep reading the packages as MIT.
    The package check accepts the file for the Unix targets, with a pack
    test. The runner's MIT notice goes in whatever the owner answer is.
    Added by the options check. Effort: Medium.
  - **E.** agent-runner replaces `git2` with the `git` command, as Mokly's
    `mokly-git` does, or with the pure-Rust `gix`. The binary then holds no
    GPL, LGPL or PCRE code, and only the runner's MIT notice stays. It
    rewrites the Git module of `runner-files` with parity tests. Added by the
    options check. Effort: Large.
  - **F.** D or G, plus the notice text inside the binary and a
    `mokly licenses` command, so every copy carries its notices. A new public
    command. Added by the options check. Effort: Medium.
  - **G.** Generate the notices file at commit time from the crate graph of
    each release target and a reviewed list of bundled C code, with a drift
    check in the repository suite. A release never runs the generator. The
    drift check is a new gate. Added by the options check. Effort: Large.
- **Left out:** A link to a repository in place of the text, because the
  archive must hold the text.
- **Assumptions:**
  - A to D, F and G keep libgit2 in the binary. E drops it.
  - A to C put the notices into `LICENSE`. D, F and G drop that.
  - The public sources of Mokly and agent-runner at their tags meet the
    source terms of the statically linked LGPL code. Both repositories are
    public. This is a reviewer view, not legal advice.
- **Wider fix:** G. It still covers the next dependency that bundles C code
  under a license that its crate metadata does not name, and no release runs
  it. The plan first named C. The options check changed it to G.
- **Previous examples:** The viewer ships the font license
  `dist/assets/fonts/Geist-OFL.txt` in its own file, and
  `scripts/release/archive.mjs` requires it.
- **Recommendation:** D now, and G as a follow-up item. D covers the code that
  this plan adds and keeps the packages' MIT identity. The plan first
  recommended B. The options check changed it to D, because the runner's
  notice is correct to ship whatever the owner answer is. The owner question
  stays open as a fact for you to confirm: the repository suggests that
  Futex is an earlier name of the same owner.
- **Action:** ask the user, because only the user knows the owner of the
  runner, D and G change the release packages, and G adds a gate.

### 205. No planner check for bounded prune deletes: follow-up item

Decided 2026-12-05 as a design call under decision 181 C of the
agents-panel plan; Cal can reverse it. The orchestrator of the agents panel
plan passed it on. It becomes a follow-up item under `plans/follow-ups/`, because the
session delete is on `main`, outside this plan. Its decision waits until
someone takes the item. The item as it was asked follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Review, item 276 of the Milestone 7 prune review.
- **Category:** Performance.
- **Location:** `crates/mkc-store-pg/tests/maintenance/plans_tests.rs` and
  `crates/mkc-store-pg/src/session_retention.sql`.
- **Background:** The persistence rules require bounded prune deletes. When
  no single index serves both the filter and the order of a delete, each
  batch reads and sorts every eligible row. Finding 274 found this in the
  link delete, and Milestone 7 fixed it. The session delete has the same
  shape.
- **Problem:** No test makes sure that every bounded prune delete reads an
  index in its batch order.
- **Impact if no action:** A large backlog can time out in every run, and its
  rows stay after their retention window.
- **Root question:** How does the test suite show that every bounded prune
  delete reads an index in its batch order?
- **Options:**
  - **A.** Extend `plans_tests.rs` so that each bounded prune delete must
    show an index scan with an `Index Cond` and no full `Sort` node, and fix
    each delete that fails, the session delete first. Effort: Medium.
  - **B.** Fix only the session delete in a later branch, with its own
    planner check. Effort: Small.
- **Left out:** A shared builder, because it cannot prove that an index
  serves its key. A longer statement timeout, because the protocol sets five
  seconds.
- **Wider fix:** A.
- **Recommendation:** A. The class has two cases already.
- **Action:** ask the user, because A adds a test for a defect class, and
  the session delete is on `main`, outside this plan.

### 206. Work-tree programs can run with turn credentials: E

Decided 2026-12-05 as a design call under decision 181 C of the
agents-panel plan; Cal can reverse it. The orchestrator of the agents panel
plan passed it on. **E**: at start, before any thread starts, `connect` keeps only the
absolute entries of `PATH` and `LD_LIBRARY_PATH`, and it removes a variable
that is left empty. `docs/protocol/mokly-connect.md` states the rule for
every child. The item as it was asked follows.

- **Severity:** High. **Effort:** Medium.
- **Source:** Review, item 306 of the Milestone 6 re-review.
- **Category:** Security.
- **Location:** `crates/mokly-cli/src/entry.rs:142`,
  `crates/mokly-cli/src/connect/serve/select.rs:94`, and agent-runner
  `runner-agents/src/environment.rs:58` at `ae0c8c4`.
- **Background:** `connect` finds `claude` only on absolute `PATH` entries.
  Every child of `connect` still inherits the full `PATH` and
  `LD_LIBRARY_PATH`, and a relative or empty entry resolves into the work
  tree.
- **Problem:** A `claude` that is an `env python3` launcher, and serve's
  checkout shim, an `env node` launcher, can each run a work-tree
  interpreter. An empty `LD_LIBRARY_PATH` entry loads work-tree libraries.
  Each can read the turn's credential file.
- **Impact if no action:** With a relative or empty entry, code from the
  checkout can take a turn's token, for one turn (decision 6 A). In v1 the
  sandbox template sets `PATH`, so the exposure is mainly on members' own
  machines, which are later work.
- **Root question:** Which `PATH` does each process that `connect` starts
  get, so that no work-tree file runs as a program or an interpreter that
  the process finds by name?
- **Options:**
  - **A.** Set an absolute `PATH` in the sandbox template only. It covers
    v1 sandboxes, not members' own machines. Effort: Small.
  - **B.** At start, keep only the absolute `PATH` entries for every child.
    It misses `LD_LIBRARY_PATH`. Effort: Medium.
  - **C.** An explicit launch `PATH` in agent-runner, with a new pin. It
    misses serve's shim. Effort: Medium.
  - **D.** A private env file with the absolute `PATH` entries, as the
    runner's `agents.env_file`. It misses serve's shim. Effort: Small.
  - **E.** At start, before any thread starts, `connect` keeps only the
    absolute entries of `PATH` and `LD_LIBRARY_PATH` and removes a variable
    left empty. The connect page states the rule for every child. Effort:
    Medium.
  - **F.** Keep the code, and narrow the reason of 304's rule to "`connect`
    never chooses a work-tree `claude`". Effort: Small.
  - **G.** Every child gets only named variables. The list is a product
    decision. Effort: Large.
- **Left out:** A wrapper that pins Claude's interpreter, because serve's
  shim and the turn's commands still search by name. A refusal when `PATH`
  holds a relative entry, because it is a new refusal.
- **Wider fix:** G.
- **Previous examples:** None found.
- **Related:** 207. With 206 C, both runner fixes can share one
  agent-runner commit and one pin move.
- **Recommendation:** E. Only a rule for every child closes serve's shim
  too, and it needs no runner change.
- **Action:** ask the user, because the finding is a security problem after
  both fix rounds of Milestone 6, so a third fix round needs the user.

Extended on 2026-12-07, my call under decision 181 C, when Milestone 13 took
the follow-up item of the wider fix G: the rule of E also covers the other
search variables of the two dynamic loaders, `LD_PRELOAD`, `LD_AUDIT` and the
seven `DYLD_` path variables, `GCONV_PATH`, through which the C library of
each Linux child loads its `iconv` modules, and the module search variables of
the interpreters that the programs of `connect` run on: `NODE_PATH` for
Node.js, `PYTHONPATH`, `PYTHONHOME` and `PYTHONUSERBASE` for Python, and
`BASH_ENV` for Bash. `BASH_ENV` is one value, and a child gets it only when it
is absolute and holds no `$` and no backquote, because Bash expands the value
before it reads the file. Reason: serve and the checkout shim run on Node.js, a
`claude` launcher can run on Python, the commands of a turn run through Bash,
and Git loads an `iconv` module for a `working-tree-encoding` of the branch, so
a relative entry of these variables runs work-tree code in a child that can
read the credentials of a turn. This is option H of item 471,
`plans/follow-ups/connect-children-inherit-search-variables.md`, which this
milestone deleted when it settled the item with K below.
Not chosen here: the variables of other interpreters, such as `RUBYLIB` and
`PERL5LIB`, a list of named variables for every child (G), and the removal of
`NODE_OPTIONS` and the other variables that carry options (J). Reason: no list
of names ends, and G and J change what a host can pass to the agent's
commands.

Settled on 2026-12-07, my call under decision 181 C, after the options check
of item 471: **K**. The filter of E and H stays as built, and the section
"Secrets" of `docs/protocol/mokly-connect.md` states its reason: the filter
keeps relative and empty entries, which resolve in the work tree, from each
child. The rule is no boundary for the credentials of a turn, because serve
runs the CLI of the checkout and its catalogue modules, and each `claude` of a
turn reads the project settings of the checkout and runs the commands of the
branch, as the same user. Not chosen: **G**, a list of named variables for
every child, and **J**, the removal of the variables that carry options,
because they close no route that code of the work tree lacks, and the list of G
is a product decision that can drop variables that render code and Git need.
Not chosen: **L**, G for the agent processes only, with a new agent-runner pin,
and **M**, G with names that the host adds, for the same reason. Not chosen:
**I**, only the absolute entries outside the work tree, because the filter runs
before `connect` reads the checkout, so it can judge an entry only by the start
folder, and serve and the agent processes run code of the checkout by design,
so I gives that code no less reach. The harm itself waits in
[`branch-sandbox-turns-share-credentials.md`](./follow-ups/branch-sandbox-turns-share-credentials.md)
and
[`turn-github-token-outlives-turn.md`](./follow-ups/turn-github-token-outlives-turn.md).
The options check report is
`.context/mokly-connect/part2/options-check-471.md`.

### 207. Runner cleanup can kill an unrelated process: A

Decided 2026-12-04, Cal: **A**. The orchestrator of the agents panel plan
passed the answer on.

- In `Firna-AI/agent-runner`, the runner keeps the group leader of each
  agent unreaped until the final group signal (`waitid` with `WNOWAIT`),
  with a new end condition for its empty-group loop. So each stop reaches
  only that agent's processes, on every stop path.
- It goes in the agent-runner change that the follow-up of item 301 already
  plans: a force-stop operation that owns each agent's process group. Then
  `connect` moves its pin to the new commit. Cal's go-ahead of 2026-12-01
  allows the change and its merge in agent-runner.
- The source is item 307 of the Milestone 6 re-review, at
  `runner-agents/src/process.rs:64-88` of `ae0c8c4`.

Not chosen:

- **B.** The runner uses Mokly's process-tree guard through a new launcher
  interface.
- **C.** One shared Unix process-ownership library for Mokly and
  agent-runner. It was the wider fix.
- **D.** A hidden `mokly` holder process that leads each agent's group.

Left out: a check of the group just before the signal, because a race
stays, and no group signal after the leader exits, because orphans stay.
Previous example: `63f827c2b` fixed the same reap order in Mokly's own
process code.

### 208. The connect port can stop API startup: D

Decided 2026-12-06, Cal. The orchestrator of the agents panel plan passed
the answer on, recorded on the agents-panel branch at `73dc5a04d`. **D**: the chart render stops in `mkc.validate` when `api.connectPort`
equals `api.port`, or equals 9090 in Cloud SQL mode, with one rejection case
for each in the Helm tests. Not chosen: A (a named startup error only), B
(the public port only), C (ports from one helper), E (a kernel-picked port,
the wider fix), F (a port range). The item as it was asked follows.

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small.
- **Source:** Review, item 301 of the Milestone 9 review.
- **Category:** Product bug.
- **Location:** `infra/helm/mokly-cloud/values.schema.json:255`,
  `infra/helm/mokly-cloud/templates/_runtime.tpl:10`,
  `infra/helm/mokly-cloud/templates/_helpers.tpl:58`, and
  `crates/mkc-api/src/application_server.rs:26`.
- **Background:** The API pod binds the public listener on `api.port` (8080)
  and then the internal screen route on `api.connectPort` (8090). A failed
  second bind stops the API. In Cloud SQL mode, the Cloud SQL proxy sidecar
  listens on 9090 and declares no container port. The values schema cannot
  compare two values. `mkc.validate` already rejects a PR preview whose
  public port is not 8080.
- **Problem:** The chart accepts an `api.connectPort` equal to `api.port`, or
  9090 in Cloud SQL mode. The API then stops at startup with `AddrInUse`.
- **Impact if no action:** New API pods restart in a loop, and a rollout
  stalls. No environment overrides the port today.
- **Root question:** How does the API pod get a connect port that no other
  listener of the pod holds?
- **Options:**
  - **A.** Name both settings in the startup error, and document that the
    ports must differ. Effort: Small.
  - **B.** Stop the render when `api.connectPort` equals `api.port`. It
    misses the proxy port. Effort: Small.
  - **C.** One chart helper gives out the ports, with the configured port as
    a preference. Effort: Medium.
  - **D.** Stop the render in `mkc.validate` when `api.connectPort` equals
    `api.port`, or 9090 in Cloud SQL mode, with one helper for 9090 and one
    rejection case for each port. Effort: Small.
  - **E.** Bind the internal route on port 0, remove `api.connectPort`, and
    let both connect policies allow the ephemeral range through `endPort`.
    It widens both policies, and GKE enforcement of `endPort` is unproven.
    Effort: Medium.
  - **F.** Bind the first free port of a small chart range, and allow that
    range. Same `endPort` risk as E. Effort: Medium.
- **Left out:** A warning alone, a fallback port after `AddrInUse`, the
  route on the public listener, a schema rule, and a cluster admission rule.
  Each fails the goal or breaks a requirement.
- **Wider fix:** E.
- **Previous examples:** None found.
- **Related:** Follow-up `connect-port-change-cuts-old-replicas.md` (item
  303): its option G makes 8090 a chart constant, so decide it together.
  Follow-up `public-port-change-drops-old-pods.md`: its option B adds a
  rejection for `api.port` in the same helper.
- **Recommendation:** D. It stops the failed rollout for both colliding
  listeners at small cost. E best protects the codebase, but it widens both
  policies.
- **Action:** ask the user, because D adds a new Helm render rejection.

### 209. The default link cap can pass the API memory limit: E

Decided 2026-12-05 as a design call under decision 181 C of the
agents-panel plan; Cal can reverse it. The orchestrator of the agents panel
plan passed it on. **E**: the API memory request and limit become 2,048 MiB, and the cap
stays 14. The item as it was asked follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Implementation, item 300 of Milestone 9.
- **Category:** Performance.
- **Location:** `crates/mkc-config/src/connect.rs:7`,
  `infra/helm/mokly-cloud/values.yaml:63`, "API Upload Memory Sizing" of
  `docs/ops/environment.md`, and "Limits" of
  `docs/protocol/cloud/connected-machines.md`.
- **Background:** The API container requests 512 MiB and has a 1,536 MiB
  limit. The ops page estimates about 1.4 GiB for upload and index-read
  peaks. One busy link costs 35.85 MiB, so the cap of 14 adds about 502 MiB.
  GKE Autopilot reserves and bills only the request.
- **Problem:** All peaks together need about 1.9 GiB, about 370 MiB above the
  limit.
- **Impact if no action:** When the peaks meet, the kernel stops the API
  container or the node evicts the pod. Its requests fail, and its links
  reconnect elsewhere. No link opens in production until decision 201.
- **Root question:** How does the API hold a link for each unpaused branch
  sandbox, while each pod keeps its peak memory within memory that it can
  count on?
- **Options:**
  - **A.** Keep the cap and the memory, add the links to the memory table,
    and accept the risk. Effort: Small.
  - **B.** Lower the default cap to 3. Two replicas then hold 6 sandboxes.
    Effort: Small.
  - **C.** Raise the memory limit to 2,048 MiB and keep the cap. The node may
    not have the memory free. Effort: Small.
  - **D.** One process budget for upload bodies and link windows, with a
    refusal when it is full. Effort: Large.
  - **E.** Set the memory request and limit to 2,048 MiB and keep the cap.
    About $5.40 a month for each API pod, about $11 at two replicas, and at
    least about 0.31 vCPU. Effort: Small.
  - **F.** Keep both now, and measure a busy link again in the first
    agents-panel milestone that adds a runner handler or screen reads.
    Effort: Medium.
  - **G.** Keep the cap as a ceiling, and refuse an upgrade with 503 while
    the process memory passes a threshold. Adds a refusal condition. Effort:
    Medium.
- **Left out:** A cap of busy links only, window credit from a process
  budget, and a lower cap with more replicas.
- **Wider fix:** G.
- **Previous examples:** None found.
- **Related:** Follow-ups `serving-memory-limits-not-tuned.md`,
  `index-parse-copies-titles.md`, `screen-page-memory-bound.md` and
  [link-admission-ignores-api-memory.md](./follow-ups/link-admission-ignores-api-memory.md),
  which holds the wider fix G since this decision was applied.
- **Recommendation:** E. Only E reserves the memory of both estimates and
  keeps 14 links on each replica, at a small price. F is right if you prefer
  to wait for the real cost of the agents panel.
- **Action:** ask the user, because the options trade money against link
  capacity and the risk of a stopped pod, and no option is clearly best.

### 210. A host origin can match none or many: D

Decided 2026-12-06, Cal. The orchestrator of the agents panel plan passed
the answer on, recorded on the agents-panel branch at `73dc5a04d`. **D**: Serve replaces the `--host-origin` value with its serialized
origin, and it refuses only a `*` host, with `cli-invalid`. Serve then uses
the serialized form in the CORS header, in `frame-ancestors` and in its
byte-for-byte comparison with the request `Origin`. Not chosen: A (refuse
only a `*` host and keep the value), B (refuse each value that is not its own
serialized origin), C (B and a CSP host check, the wider fix). The item as it
was asked follows.

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small.
- **Source:** Implementation, item 340 of Milestone 14.
- **Category:** Product bug.
- **Location:** `crates/mokly-server/src/host_origin.rs:27-54`, "The Option"
  of `docs/protocol/mokly-serve-host.md`, and the follow-up item
  `plans/follow-ups/serve-host-origin-names-one-origin.md`, which holds the
  full item.
- **Problem:** Serve accepts `--host-origin` values such as `https://*`,
  upper-case or default-port forms, and Unicode hosts. A browser never sends
  some of them, so they never match. A `*` host makes `frame-ancestors` a
  wildcard. No current host passes such a value.
- **Root question:** How does serve make sure that `--host-origin` names
  exactly one browser origin, in the CORS header and in `frame-ancestors`?
- **Options:** A, refuse a `*` host. B, refuse a value that is not its own
  serialized origin, and a `*` host. C, B and refuse a host that is not a
  valid CSP host, after a browser check. D, use the serialized form and
  refuse only a `*` host. Each is Small.
- **Wider fix:** C.
- **Recommendation:** B. Each accepted value then names one origin.
- **Action:** ask the user, because every option adds a refusal, which
  decision 181 C of the agents-panel plan leaves to Cal.

### 211. The serve JSON report has no stated line limit: D

Decided 2026-12-06, Cal. The orchestrator of the agents panel plan passed
the answer on, recorded on the agents-panel branch at `73dc5a04d`. **D**: `docs/protocol/mokly-serve-host.md` states that a JSON report line
is at most 1,024 bytes with its LF, and `connect` warns when it drops a
longer report line. Not chosen: A (the limit only), B (fixed lines, the wider
fix), C (no limit), E (a streaming parser). The item as it was asked follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Review, item 346 of Milestone 14.
- **Category:** Docs or spec.
- **Location:** `crates/mokly-cli/src/connect/serve/report.rs:7-8`, "JSON
  Reporter" of `docs/protocol/mokly-serve-host.md`, and the follow-up item
  `plans/follow-ups/serve-json-report-line-limit.md`, which holds the full
  item.
- **Problem:** `connect` drops every report line over 1,024 bytes. No page
  states the limit, and the contract lets a later serve add fields.
- **Root question:** How can serve add startup information while every
  reader still finds its address?
- **Options:** A, state the 1,024-byte limit. B, keep `listening` and
  `ready` fixed and put new data in new lines. C, remove the bound. D, A and
  a warning when `connect` drops a line or gets `ready` without a usable
  address. E, parse the known fields as the line arrives (Large).
- **Wider fix:** B.
- **Recommendation:** D. Writers see the limit, and `connect` names the
  cause of a start that never gets ready.
- **Action:** ask the user, because each option is a new rule for hosts,
  which decision 181 C of the agents-panel plan leaves to Cal.

### 212. Runner skips the final kill after a host reap: D

Decided 2026-12-06, Cal. The orchestrator of the agents panel plan passed
the answer on, recorded on the agents-panel branch at `73dc5a04d`. **D**, in agent-runner: a host rule for every child of the runner, stated
at the embedding API: the host keeps the children waitable and waits only by
process ID. The runner warns when it sees a foreign reap. `connect` already
keeps the rule. Not chosen: A (agent children only), B (a runner-owned
parent), C (an operating-system scope), E (keep signalling while a member
lives), F (a pidfd group signal), G (a holder process). The item as it was
asked follows.

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small.
- **Source:** Review, item 381 of the 207 A branch in agent-runner (PR #24,
  merged at `00656b386fe71562c60dc9aee13cc322e328f4f8`).
- **Category:** Product bug.
- **Location:** agent-runner `crates/runner-agents/src/process_platform.rs:66`
  and `crates/runner-agents/src/process_lifecycle.rs:105`. The full item is
  agent-runner `plans/follow-ups/host-reap-skips-final-group-signal.md`.
- **Problem:** After a foreign reap of an agent's group leader, such as a host
  wait for any child or a host that ignores `SIGCHLD`, the runner sends no
  final `SIGKILL`, because the group number may belong to a new group. A live
  descendant of the agent can then outlive a stop or a force stop. Mokly
  waits only by PID, so `connect` does not meet it today.
- **Root question:** How does each stop send its final `SIGKILL` to every
  remaining member of the agent's group, and to no other process, when
  something outside the runner reaps the leader first?
- **Options:** A, a host rule for agent children. B, a runner-owned parent
  process (Large). C, an operating-system scope such as a cgroup (Large). D,
  a host rule for every child of the runner, plus a warning on a foreign
  reap. E, keep signalling while a live member remains, which brings back the
  check that decision 207 left out. F, a pidfd group signal on Linux 6.9 or
  later, with D or E on macOS (Medium). G, a holder process in each group,
  option D of decision 207.
- **Wider fix:** C, by this plan's count; the agent-runner item names D.
- **Recommendation:** D. Mokly already keeps the rule, so it costs a stated
  rule and a warning.
- **Action:** ask the user, because D is a new rule for hosts and E reverses
  part of decision 207, which decision 181 C of the agents-panel plan leaves
  to Cal.

### 213. Force stop allows later agent starts: A

Decided 2026-12-06, Cal. The orchestrator of the agents panel plan passed
the answer on, recorded on the agents-panel branch at `73dc5a04d`. **A**, in agent-runner: the `AgentProcesses` handle refuses each agent
start after a force stop, and the turn fails with `agent_failed`. Not chosen:
B (a host rule), C (the force stop ends the runner), D (no change). The item
as it was asked follows.

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small.
- **Source:** Implementation, item 387 of the 207 A branch in agent-runner.
- **Category:** Product bug.
- **Location:** agent-runner `crates/runner-agents/src/agent_processes.rs:29`
  and `crates/runner-agents/src/driver.rs:81`. The full item is agent-runner
  `plans/follow-ups/force-stop-allows-later-agent-starts.md`.
- **Problem:** An agent start that comes after `AgentProcesses::force_stop`
  starts a new process that the force stop neither kills nor waits for. The
  host can then delete its run folder under it. `connect` ends its turns
  first, so this needs a start that races with that shutdown.
- **Root question:** How does a host know that no agent process of its
  runner runs after its force stop returns?
- **Options:** A, the handle refuses each start after a force stop, and the
  turn fails with `agent_failed`. B, keep later starts and tell hosts to end
  the shutdown future first, which is a host rule with a race. C, the force
  stop also ends the runner (Medium). D, change nothing.
- **Wider fix:** None.
- **Recommendation:** A. It keeps the promise of the force stop with no host
  rule.
- **Action:** ask the user, because A adds a new rejection, which decision
  181 C of the agents-panel plan leaves to Cal.

### 214. No access to the preview database and pods: A

Decided 2026-12-07, Cal: **A**. He pre-approved the secret
`gcloud_mokly_writer` for the Milestone 12 workspace and asked whether it was
enough for the test. It was: its service account had each right of A in
`mkc-preview-pr-750`, and the proof ran the same day. The item as it was asked
follows.

- **Severity:** High. **Effort:** Small.
- **Source:** Implementation, item 480 of Milestone 12.
- **Category:** Process.
- **Location:** None. The runbook is
  `.context/mokly-connect/m12/step2-preview-runbook.md` in the Milestone 12
  workspace.
- **Background:** Step 2 of Milestone 12 proves `mokly connect` from E2B
  sandboxes against the preview of the plan's pull request #750
  (`https://pr-750.preview.api.mokly.ai`). In v1 no route creates a connect
  code; only a store write does. The internal screen route admits only pods
  of the cluster. The org has the secret `gcloud_mokly_writer`, but it is
  not available to the workspaces of this plan.
- **Problem:** The Milestone 12 workspace has only `e2b_key`. It cannot
  create codes, read `connect_links`, run a command in the API pod, or
  delete the API pod. The outward addresses and the route refusals need no
  access. The runner `hello` cannot run in any preview until agents-panel
  Milestone 10 adds a runner handler, so that check stays local.
- **Impact if no action:** The Step 2 TODO stays open, and Milestone 13
  waits for it.
- **Root question:** How does the Step 2 proof get a short-lived write and
  exec path into the namespace `mkc-preview-pr-750`?
- **Options:**
  - **A.** Make `gcloud_mokly_writer`, or a narrower identity, available to
    the Milestone 12 workspace: GKE credentials for `mkc-autopilot` with
    `pods/exec`, `pods/portforward`, `pods/delete` and `secrets/get` on
    `postgres-credentials` in `mkc-preview-pr-750`. One timed run then
    proves the whole sequence. An agent holds a cluster credential. Effort:
    Small.
  - **B.** A person with that access runs the runbook commands while the
    workspace runs the E2B side. The codes expire after 10 minutes, so both
    act at the same time. Effort: Medium.
  - **C.** Record Step 2 as partly proven: the outward addresses and the
    route refusals only. The checks that need access become a follow-up
    item against production after the merge. Effort: Small.
- **Left out:** A route that creates codes in previews, because it adds
  behaviour at a boundary for a test.
- **Wider fix:** None. This is access for one proof.
- **Previous examples:** None found.
- **Recommendation:** A. One run proves the whole sequence within the code
  expiry, with exact timing. B fits if no agent may hold a cluster
  credential.
- **Action:** ask the user, because only Cal can grant a cluster credential
  or drop part of a milestone check.

### 215. The link accepts a host origin that Serve refuses: C

Decided 2026-12-08, Cal. **C**: one host origin rule in a crate that `mokly-link` and
`mokly-server` both use. The link check of the exchange answer and Serve's
`--host-origin` check call it, so a `hostOrigin` that Serve refuses is a
refusal of the exchange, and `connect` ends with `connect-refused`. The rule
holds the checks of decisions 210 D and 216 B. Not chosen: A (copy Serve's
rule into the link check), B (`connect` runs Serve's parser before it starts
Serve). Cal asked why Serve refuses a `*` host; the answer is under 216. The
item as it was asked follows.

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium.
- **Source:** Implementation, item 450 of the 210 D and 211 D branch.
- **Category:** Product bug.
- **Location:** `crates/mokly-link/src/wire/exchange/answer.rs:185-195`. The
  full item is `plans/follow-ups/connect-link-accepts-host-origins-that-serve-refuses.md`.
- **Problem:** The link check accepts a `hostOrigin` of `file://host`,
  `https://*` or `https://%2A`. Serve refuses all three with `cli-invalid`,
  and `connect` restarts it every 1 to 30 seconds. The host sees `starting`
  and `stopped` with no cause. The cloud sends its app origin, so no current
  host meets this.
- **Root question:** How does a machine get a `hostOrigin` that its Serve
  admits, or a clear refusal?
- **Options:** A, the link check also refuses a `file:` origin and a `*`
  host (Small). B, `connect` runs Serve's own parser first and ends with
  `connect-refused` (Small). C, one host origin rule in a crate that
  `mokly-link` and `mokly-server` both use (Medium).
- **Wider fix:** C.
- **Related:** 216, whose options B and C add Serve refusals that the link
  does not have.
- **Recommendation:** C.
- **Action:** ask the user, because each option adds a refusal, which
  decision 181 C of the agents-panel plan leaves to Cal.

### 216. A `;` or `,` host splits the framing policy: B

Decided 2026-12-08, Cal. **B**: a host origin whose host holds `;` or `,` is invalid, as a host
that is `*` or holds `*` is; Serve refuses it with `cli-invalid`, and by 215 C
the link check refuses it too. Not chosen: A (no change), C (refuse each host
that is not a valid CSP host source, the wider fix), D and E (leave the value
out of the framing policy). Why the rule refuses `*` (decision 210 D): Serve
writes the host origin into `Access-Control-Allow-Origin` and into
`frame-ancestors`. In a CSP source, `*` is a wildcard, so `https://*` would let
every `https:` site frame Serve's pages and talk to the frame probe, while
CORS, which compares exactly, would admit no site at all. One value must
name one origin in both headers. The item as it was asked follows.

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small.
- **Source:** Implementation, item 451 of the 210 D and 211 D branch.
- **Category:** Product bug.
- **Location:** `crates/mokly-server/src/host_origin.rs:32-94`. The full
  item is `plans/follow-ups/serve-host-origin-can-split-the-framing-policy.md`.
- **Problem:** The URL parser keeps `;` and `,` in a host, and in an
  `https:` value it decodes `%3B` and `%2C`. With decision 210 D, Serve
  writes `frame-ancestors 'self' https://a.example;b` for
  `https://a.example%3Bb`, so `https://a.example` can frame Serve's pages.
  No real origin has `;` or `,` in its host, and no current host sends one.
- **Root question:** How does Serve make sure that its framing source names
  only the host origin?
- **Options:** A, change nothing. B, refuse a host with `;` or `,` with
  `cli-invalid`. C, refuse each host that is not a valid CSP host source,
  after a browser check. D, leave such a value out of the policy when it is
  not a valid CSP host source. E, leave it out only when it holds `;` or
  `,`. Each is Small.
- **Wider fix:** C.
- **Related:** 215.
- **Recommendation:** B. It stops the split and refuses no real origin. E
  is the option with no refusal.
- **Action:** ask the user, because B and C add a refusal and D and E change
  the framing rule.

### 217. No check of the connect chart before production: D

Cal answered on 2026-12-08: **D**. The smoke check adds two requests: an
exchange with an unknown code gets 400, and a link upgrade with a bad token
gets 401. After the `main-preview` smoke, a probe of the internal route of
each API pod on port 8090 gets 421 from a catalogue pod and no answer from an
app pod. The ops pages state both, and the change is built before the pull
request into `main`. Not chosen: A, a rule and a manual post-merge proof,
because production can take a wrong object before that proof. B alone,
because it does not reach port 8090 or the NetworkPolicies. C alone, because
it does not reach the public connect path. E, an operator install into a
scratch namespace, because it misses the objects of Cloud SQL mode and needs
a manual step for each chart change. The item as it was asked follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation, item 481 of Milestone 12.
- **Category:** Process.
- **Location:** `.github/workflows/preview.yml:466-469`,
  `infra/scripts/smoke.py` and `.github/workflows/deploy.yml:540-619`. The
  full item is
  [`plans/follow-ups/pr-preview-runs-main-chart.md`](https://github.com/mokly-ai/mokly/blob/4273820ccdb729a8ad76265bbfece12ab6ea5ecc/plans/follow-ups/pr-preview-runs-main-chart.md).
- **Background:** A PR preview runs the pull request's images with the chart
  of `main`, because the credentialed release trusts only `main`. So the
  connect objects of the chart (the connect Service and its Ingress path,
  the two connect NetworkPolicies, and the internal route on port 8090) first
  run on `main-preview` after the merge. The smoke check there checks health,
  sign-in and the app, but no connect route.
- **Problem:** No environment proves the connect objects before production.
- **Impact if no action:** A wrong connect object can reach production, and
  the first branch sandbox of the agents panel meets the fault.
- **Root question:** How does a change of the Helm chart, the connect objects
  first, get proven on the shared cluster before production relies on it?
- **Options:** A, a rule in `docs/ops/preview.md` and a manual post-merge
  proof on `main-preview` for each chart change (Small). B, two smoke
  requests: an unknown code gets 400 and a bad link token gets 401 (Medium).
  C, after the `main-preview` smoke, probe the internal route of each API pod
  on port 8090 from a catalogue pod (421) and an app pod (no answer)
  (Medium). D, B and C (Medium). E, an operator installs the chart into a
  scratch namespace before each merge with a chart change (Medium).
- **Wider fix:** D.
- **Recommendation:** D. Three cheap requests make the existing gate cover
  the link and the internal route for every later change. A fits if no new
  gate is wanted before the agents panel uses the link.
- **Action:** ask the user, because B, C and D add checks to the gate before
  production.

## Design

### Design calls of the brainstorm, 2026-12-02

The orchestrator of the agents panel workspace made these calls in the
brainstorm. Decision 18 D of 2026-12-03 settles D6. Decision 31 C added an
end to D17 on 2026-12-03, and decision 175 C removed it again on 2026-12-04.

On 2026-12-04, decision 180 limited v1 to Mokly sandboxes. In v1, D1, D2,
D5, D7, D8, D12 and D13 apply as written. D14 becomes one link for each
branch sandbox, with each session as a runner thread on it. D17 holds for
the link of a sandbox: offline while the link is down, and the outbox keeps
the events. D15 no longer applies, because decision 180 removes Publish. D3,
D4's Windows wording, D6, D9, D10, D11, D16 and D18 wait for members' own
machines, under "Later work".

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
  names the versions that work. Decision 18 D: a version at or above the pin
  works, and a newer version is unchecked.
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
  is 1 MiB, and the connection window is 16 MiB (changed on 2026-12-04, see
  "Wire details of the docs"). A header list holds at most 64 KiB.
  The runner channel keeps the runner limit of 8 MiB for each message. A
  slow reader then slows only its own stream.
- **Versions.** The exchange carries the link protocol version. A host
  refuses a version that it does not accept, and `connect` prints the
  command that gets the newest CLI.

### Codes, tokens and checkouts

Each item is my call of 2026-12-02, narrowed on 2026-12-04 for decision 180
where it says so.

- **The connect code.** The code is 128 random bits, works once, and expires
  after 10 minutes (D11). The host stores only its SHA-256. `connect` takes
  it from `--code` or `MOKLY_CONNECT_CODE`, and the endpoint from
  `--endpoint` or `MOKLY_ENDPOINT`. The endpoint uses `https`, or `http` only
  on loopback. Reason: builds already pass `MOKLY_ENDPOINT`, and a used code
  is worthless in a log. In v1, only `mkc-api` creates a code, one for each
  start of a branch sandbox, and passes it in `MOKLY_CONNECT_CODE`. Needed by
  agents-panel Milestone 9.
- **The exchange.** `connect` posts the code and a description of the
  machine: the link protocol version, the CLI version, the platform, the
  machine label, the checkout identity, the normalised `origin` remote, the
  configuration path, the branch, and the head commit. The host answers with
  a link token, the link URL, the host origin for serve, and the address of
  the branch in the app.
- **The link token lives in memory only.** It is 256 random bits. `connect`
  uses it for each reconnect and never writes it to disk. Reason: the agent
  runs as the same user and can read every file of that user. In v1 the
  token is tied to one branch sandbox: its project, its branch and its
  sandbox record. It works until that record ends. An E2B pause freezes the
  `connect` process with its memory, so a resumed sandbox reconnects with the
  same token. Changed on 2026-12-04: D9 tied the token to a member, and that
  rule returns with own machines.
- **Several sessions on one link.** Each session of the branch is one runner
  thread on the link's runner channel, as the runner protocol allows. So a
  branch sandbox holds exactly one link. My call of 2026-12-04, from decision 180.
- **The project check.** The exchange resolves the checkout's project from
  its `origin` remote and configuration path (D12). It refuses a checkout
  that resolves to another project than the code's, and in v1 also a branch
  other than the sandbox's branch.
- **The checkout identity.** It is the first 16 hex characters of the
  SHA-256 of a machine ID, the real path, and the configuration path.
  `connect` creates the machine ID once, as a random value in the user's
  state folder. It is not a secret. Reason: two machines can hold one
  repository at the same path. In a sandbox each start makes a new machine
  ID.
- **A new exchange replaces the old link.** An exchange for a sandbox that
  still has a link closes that link first. Reason: a restarted `connect`
  then never leaves two links for one sandbox.
- **The machine label.** The label is `--name`, or else the host name. In v1
  `mkc-api` passes the sandbox ID.

### The command

Each item is my call of 2026-12-02, narrowed on 2026-12-04 for decision 180
where it says so.

- **The checkout's serve.** `connect` runs the first
  `node_modules/.bin/mokly` from the configuration's folder upward, as cloud
  builds find the CLI, when its version has `--host-origin`. Otherwise it
  runs serve from its own binary. It passes `--config`, `--port 0`,
  `--host-origin` with the origin from the exchange, and the JSON reporter of
  the desktop local mode plan. It logs which CLI serves. The fallback is my
  call of 2026-12-04. Reason: a sandbox must show screens also for a checkout
  that has no install yet, as cloud builds fall back to a CLI of their own.
  Milestone 14 builds `--host-origin` and the JSON reporter, by decision
  200 F.
- **Serve supervision.** `connect` starts serve again after a crash, with a
  delay from 1 second up to 30 seconds. The status channel gives the current
  serve state. Needed by agents-panel Milestone 12.
- **The embedded runner.** The runner roots hold the checkout root only. Its
  state file is in a private folder of the run, which `connect` deletes at
  exit, and it stays across the runner's restarts inside the run. Changed
  on 2026-12-04 from item 294 of Milestone 6: the state lived in the user's
  state folder under the checkout identity, but a restarted `connect` needs
  a new code and so starts a new grant, and state that outlives its run
  could reach a later host. Self-update, ports, skills and the context
  folder stay off, and the host decides on secret runs and backend tools
  (item 291). Reason: `connect` knows the port of serve, and a source edit
  needs none of the rest.
- **The Mokly MCP server.** `connect` registers the Mokly MCP server of
  decision 176 A with its embedded runner, through the runner's MCP settings,
  so every agent process of the sandbox gets it, and `mkc-api` sends no
  `mcpServers`. The server is a command of the same `mokly` binary, which
  agents-panel Milestone 33 adds. `connect` gives it the loopback origin of
  serve in `MOKLY_SERVE_ORIGIN`. Reason: only `connect` knows serve's port.
  Changed on 2026-12-04 from my call of the same day, under which the API
  named the server in each turn, to follow the agents panel's call. Needed by
  agents-panel Milestone 33.
  The server is the top-level command `mokly mcp`. The runner's own MCP
  helper is the hidden argument under `connect`, so the two names never
  clash. My call of 2026-12-04.
- **A fixed address for serve.** `connect` opens one loopback address of its
  own when it starts and forwards each request on it to the current serve.
  `MOKLY_SERVE_ORIGIN` names that address for the whole life of the command,
  and it answers 503 while serve is not ready. My call of 2026-12-04, from
  item 290 of Milestone 6. Reason: a turn that starts before serve is ready,
  or that runs across a serve restart, would otherwise hold no address or a
  dead one.
- **Secret runs and backend tools.** The runner always offers its
  `run_with_secrets` tool, and no setting removes it. So in v1 the host
  denies each secret request and offers no backend tools. My call of
  2026-12-04, from item 291 of Milestone 6. The agents panel builds that host
  rule. A runner setting that removes the tool is a follow-up item of
  agent-runner.
- **One `notify` version.** Milestone 6 moves `mokly-watch` from
  `notify = "=9.0.0-rc.7"` to the release 9.0.0, because agent-runner's
  `runner-files` needs `^9.0.0` and Cargo keeps one version in each range.
  The watcher README already named 9.0.0 as the exit from the pin. My call of
  2026-12-04, from item 292 of Milestone 6.
- **The agent programs.** `connect` finds `claude` on its `PATH` and gives
  its path to the runner. The runner offers it only at its exact pin, and the
  session template installs that version (D5). `connect` logs one line for
  each agent: offered, or not offered with the version that works. My call
  of 2026-12-04. Reason: a template with a wrong version then shows in the
  log at once. Codex waits for later work (decision 180).
  Changed on 2026-12-04 from item 304 of Milestone 6, the plan
  orchestrator's call: the lookup searches only the absolute entries of
  `PATH`, and the agents page states the rule. Reason: a relative or empty
  entry resolves into the work tree, whose files come from the branch and
  from agents, and the program gets each turn's credentials. Not chosen:
  **A**, relative entries as the shell searches them, which is less safe;
  **F**, an explicit Claude program input, which v1 does not need; **G**, one
  absolute-only lookup helper in `mokly-platform` for every Mokly program
  search, which becomes a follow-up item.
- **The runner helpers.** The runner starts `{program} mcp` and
  `{program} git-credential` for each agent process. `mokly` must not take
  these names as top-level commands. So agent-runner lets the host program
  name its helper arguments, and `mokly` uses a hidden form under `connect`.
  Milestone 3 makes the change. The agents panel plan sets the turn's
  `gitCredentialUrl`, so that `git` and `gh` get the member's token.
- **Platforms.** `mokly-cli` depends on the agent-runner crates only on Unix
  targets, because agent-runner does not build on Windows. On Windows,
  `connect` refuses with one plain line. v1 tests Linux only.
- **The end.** `SIGINT`, `SIGTERM`, or `SIGHUP` sends the goodbye, stops each
  running turn, stops serve, and exits with code 0. A signal within one second
  of the first is a copy of it. A later signal kills each agent process and
  ends serve at once, and `connect` exits after each agent process has exited.
  Changed on 2026-12-04 by the fixes after merge of Milestone 6: `SIGHUP`
  counts, as in serve, and copies count once, as in build, because a closed
  terminal and the npm launcher send copies. Changed on 2026-12-06 by decision
  207 A: `connect` waits for the exit of each agent process before it deletes
  its run folder.
- **An end from the host.** The host closes the link when the sandbox record
  ends: the sandbox is lost (decision 151 A) or destroyed. `connect` then
  logs the reason, stops serve, and exits. A pause is not an end.
- **A cut answer.** A stop ends the agent process in the middle of an
  answer. On Mokly's own keys, the gateway reads the answer to its end and
  counts it. On every other login, the gateway cancels at once (decision 50
  B). So `connect` adds no rule of its own.

### The host

Each item is my call of 2026-12-02, narrowed on 2026-12-04 for decision 180
where it says so.

- **Routes.** `POST /v1/connect/exchange` and the link upgrade
  `GET /v1/connect/link` share the `/v1/connect/` prefix on the API origin.
  In v1 no app route creates codes. A store function creates the code of a
  sandbox start.
- **Kubernetes.** The `/v1/connect/` prefix goes to its own Service with a
  `BackendConfig` of `timeoutSec: 3600`, as the live channel plan did for its
  socket. Previews get the same prefix on an nginx Ingress with 3,600-second
  read and send timeouts. The host pings every 25 seconds and closes a link
  with no answer to its pings for 60 seconds. Reason: on a GCP load balancer the timeout
  also ends a WebSocket, so each link reconnects at least once an hour, and
  the reconnect path is then always in use.
- **The online state.** The replica that accepts a link marks the link row
  online and names itself in the row. Each replica writes one heartbeat row
  for itself every 30 seconds. A closed link is offline at once. A sweeper
  marks offline each link whose replica heartbeat is older than 90 seconds,
  and ends each link whose sandbox record ended, online or offline (my call
  of 2026-12-04: a lost sandbox has no socket, so its link's own check never
  runs). A trigger sends a notice through `mkc_live_notice` for each change of a link.
  Reason: database writes then grow with the replicas, not with the links.
  The agents panel plan reads the state to show a branch sandbox as starting,
  live or reconnecting, and to find a lost sandbox.
- **The link's own check.** In v1 the link belongs to a Mokly sandbox, not
  to a member. Every 30 seconds the host checks that the sandbox record still
  runs and its project still exists. The agents panel checks the sender of
  each message. Changed on 2026-12-04: the role check of the member who ran
  `connect` returns with own machines.
- **Replaced links and pruned heartbeats.** My calls of 2026-12-04, from the
  Milestone 7 work on decision 202 D. The upgrade refuses the token of a
  replaced link, with the refusal of any token that the API does not accept.
  Reason: a replaced link is closed with 4409, and the prune step deletes its
  record. Each heartbeat write creates its replica's row when the prune step
  has deleted it. Reason: a live replica that no link names can lose its row
  when the retention window is short.
- **Offline alone never ends a link.** A paused sandbox has no link, and its
  resume brings the same link back. A link that does not come back online
  after a resume counts as a lost sandbox (decision 151 A). The agents panel
  decides when a sandbox is lost, from the online state, and ends its
  record. The sweeper then ends the link.
- **The turn cap.** Mokly stops a turn after 2 hours with a `stop` on the
  link (decision 42 B). While the link is down, the `stop` waits for the
  link, and the expiry of the turn token ends model requests.
- **Limits.** Decision 19 E, narrowed for v1. A replica at its cap refuses
  the link upgrade with 503 `unavailable`, and `connect` tries again with its
  delay. The exchange answers 429 `rate-limited` with `Retry-After` when its
  rate window is full, and `connect` waits that long. Reason: both answers
  reuse existing reasons of the REST API. Risk: if E2B sends many sandboxes
  through one address, sandbox starts wait for the window. Milestone 12
  checks the address of each sandbox.
- **Requests from other replicas.** Each replica serves an internal route
  for screen requests on a port that only pods reach. A NetworkPolicy admits
  only `mkc-api` and the catalogue server. A replica or the session host
  sends each screen request to the replica that holds the link. Needed by
  agents-panel Milestone 12. Runner commands of other replicas reach the
  holding replica through a Postgres notice, as the agents panel plan took
  from this plan on 2026-12-02. Its Milestone 10 builds them.

### Wire details of the docs

My calls of 2026-12-04, made while Milestone 2 wrote the protocol pages,
which now state them: the endpoint is the exchange URL, and the link URL
keeps its origin. The exchange and answer field names reuse the upload
manifest grammar. A refused exchange does not use its code, and the host does
not tell unknown, used and expired codes apart. The close codes are 4403 for
an end, 4408 for unanswered pings and 4409 for a replaced link. The retry delay is
random between half and the whole delay. The status lines are NDJSON
`serve`, `branch` and `goodbye` lines. The command exits with status 0 after
an end from the host, so that a supervisor does not start it again. The new
terminal codes are `connect-refused`, `connect-unsupported-version` and
`connect-unsupported-platform`. A checkout of another project or branch gets
403 `permission-denied`. Reason for each: the pages give it next to the
requirement.

Two more calls of 2026-12-04, from items 220 and 221 of Milestone 4: the
connection window is 16 MiB on each side, and the stream window stays 1 MiB.
Reason: with a 1 MiB connection window, one stalled screen stream stopped
every other stream, the runner channel included, which breaks the page's
rule that a slow reader slows only its own stream. A 100 MiB window gives
full isolation but costs too much memory per link. The authority alone
selects a channel, and the machine answers 405 to `CONNECT` on every
channel, because a successful `CONNECT` turns a stream into a tunnel.

Two calls of 2026-12-04, from items 227 and 230 of the Milestone 4 review:
the serving version of a ready line and the exchange's `moklyVersion` use one
`mokly-link` type that holds only a CLI SemVer of at most 255 bytes, and a
host ignores a status line whose version breaks it. Reason: the page already
requires SemVer, and a type that cannot hold a wrong value removes the class.
A status line gives the current value of its type, so a host can miss values
between two lines. Reason: the machine keeps a bounded queue for each status
channel, and each new channel starts with the current values.

### Scope of the user interface

My call of 2026-12-04: v1 of this plan has no screen. The agents panel plan
draws and builds the states of a branch sandbox from the online state of its
link. The screens that this plan drew for members' own machines moved to
"Later work".

## Milestone 1: Mockups

Tags: mockup

Depends on: none

No v1 work. Its screens, "Connect a machine" and the machine states, are for
members' own machines, so they moved to "Later work" on 2026-12-04 (decision
180). The number stays, so that the agents panel plan's references stay
right.

## Milestone 2: Documentation and protocol

Depends on: none

State the requirements and the decisions of this plan for v1. Each new page
starts with a status line that links this plan.

- [x] Write `docs/protocol/mokly-connect.md`: the command, its arguments, the
      checkout rules, serve supervision and its fallback, the agent program
      line, the environment of the agent, the ends, the platforms, and the
      exit codes. Link it from [the protocol index](../docs/protocol/README.md).
- [x] Write `docs/protocol/mokly-connect-link.md`: the exchange, the
      WebSocket, the HTTP/2 roles, the channels, the status lines, the
      limits, and the versions.
- [x] Write `docs/protocol/cloud/connected-machines.md`: the code of a
      sandbox start, link tokens, the link's own check, the online state, the
      turn cap on a link, the notices, the Service, and the limits of
      decision 19 E for v1.
- [x] Add the connect routes and their refusal reasons to
      [REST API](../docs/protocol/cloud/rest-api.md).
- [x] Add the link to the [cloud architecture doc](../docs/architecture/cloud.md).
- [x] Update [product direction](../docs/product-direction.md) phase 3.

## Milestone 3: Embedding changes to agent-runner

Depends on: none

A sub-workspace on `Firna-AI/agent-runner` makes each change and merges it
into its `main`, as agents-panel Milestone 3 did. This plan then pins the
merged commit.

- [x] Add a library entry that runs the runner from typed settings and a
      host `Connector`, so that a host program embeds the runner without a
      copy of the composition of `runner-cli`. Branch: `calummoore/mokly-connect-m3-agent-runner-embedding-jb7v` in
      `Firna-AI/agent-runner`.
- [x] Let the host program name the arguments of its `mcp` and
      `git-credential` helpers. Branch: `calummoore/mokly-connect-m3-agent-runner-embedding-jb7v` in
      `Firna-AI/agent-runner`.
- [x] Export each version pin, so that a host program logs the version that
      works and the session template can check it. Today the pins are
      crate-private constants. Branch: `calummoore/mokly-connect-m3-agent-runner-embedding-jb7v` in
      `Firna-AI/agent-runner`.
- [x] Record the merged commit for Mokly to pin: `ae0c8c4`, the merge of
      [PR #21](https://github.com/Firna-AI/agent-runner/pull/21) on
      2026-12-04. The host API is
      `runner_cli::Composition::new(settings, connector, helpers)`,
      `runner_core::HelperCommands` with `with_mcp_args` and
      `with_git_credential_args`, `runner_cli::serve_mcp()`,
      `runner_cli::git_credential(operation)`, and
      `runner_agents::CLAUDE_VERSION`. Milestone 6 adds the dependency at this
      commit. Cal answered items 217 and 218 of that review on 2026-12-04:
      "follow up". Each stays a follow-up item of agent-runner, of the kind
      Fix after merge, for a later branch, and neither blocks this plan.
      Until then, `connect` uses one `HelperCommands` value to register and
      to parse its helper arguments (217), and it owns its own signals and
      never calls `runner_cli::shutdown_signal()` (218). Item 219 becomes a
      follow-up item under decision 181 C of the agents-panel plan, because it
      changes the shared skills repository; it is no longer a
      question for Cal.

## Milestone 4: Link crate

Depends on: 2

- [x] Add the MIT crate `mokly-link` with the wire types of the exchange and
      the status lines, the WebSocket byte stream, and the HTTP/2 setup of
      the machine role and the host role.
      Branch: `calummoore/mokly-connect-m4-link-crate-d1to`.
- [x] Test both roles against each other over an in-process pipe: the three
      channels, flow control, a cancelled stream, and a dropped socket.
      Branch: `calummoore/mokly-connect-m4-link-crate-d1to`.
- [x] Write the crate README.
      Branch: `calummoore/mokly-connect-m4-link-crate-d1to`.

## Milestone 5: The connect command with serve

Depends on: 4. Only the TODO that passes `--host-origin` waits for
Milestone 14.

- [x] Add `connect` to the grammar in `crates/mokly-cli`, with the help
      snapshot and the refusal on Windows.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Read the checkout: its root, its identity, its normalised `origin`
      remote, its configuration path, its branch and its head.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Find the checkout's CLI, fall back to the own binary, and supervise
      serve. Needed by agents-panel Milestone 12.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Pass `--host-origin` and the JSON reporter to serve, after Milestone
      14 has given serve the flag. Unblocked by decision 200 F.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.
- [x] Exchange the code, take the code and the endpoint from the
      environment too, hold the link, and reconnect with a delay from 1
      second up to 30 seconds, or the `Retry-After` of a refusal. Needed by
      agents-panel Milestone 9.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Forward screen requests to serve with a loopback `Host` and without
      credential headers. Send the status lines and the goodbye. Needed by
      agents-panel Milestones 9 and 12, which read the serve states, ready
      included.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] End on `SIGINT` and `SIGTERM`, and log the reason of an end from the
      host.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Test against a host of `mokly-link` in the same process: each refusal,
      the forwarding rules, a serve crash, and a reconnect.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Add the codes `connect-refused`, `connect-unsupported-version` and
      `connect-unsupported-platform` to the code table of
      `docs/protocol/mokly-terminal-errors.md`.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.
- [x] Update [the Mokly CLI README](../crates/mokly-cli/README.md). The
      members' guide `docs/guides/cli/connect.md` moved to "Later work" on
      2026-12-04, because guides describe what a member runs, and no member
      runs `connect` in v1.
      Branch: `calummoore/mokly-connect-m5-connect-command-qn3g`.

## Milestone 6: The embedded runner

Depends on: 3, 5

- [x] Pin the agent-runner commit of Milestone 3 for Unix targets, and run
      the runner through its library entry over the runner channel.
      Branch: `calummoore/mokly-connect-m6-embedded-runner-s6ci`.
- [x] Find `claude` on the `PATH`, give its path to the runner, and log one
      line for each agent from the `hello`.
      Branch: `calummoore/mokly-connect-m6-embedded-runner-s6ci`.
- [x] Name the runner's helpers as hidden arguments under `connect`, through
      the helper names of Milestone 3, and serve them: the MCP helper and the
      `git-credential` helper. The turn credential's `gitCredentialUrl` then
      gives `git` and `gh` the turn starter's token. Needed by agents-panel
      Milestone 32.
      Branch: `calummoore/mokly-connect-m6-embedded-runner-s6ci`.
- [x] Register the Mokly MCP server of decision 176 A with the runner, as a
      command of the same `mokly` binary, with `MOKLY_SERVE_ORIGIN` set to
      the fixed loopback address of `connect`, which forwards to serve (item
      290). Needed by agents-panel Milestone 33.
      Branch: `calummoore/mokly-connect-m6-embedded-runner-s6ci`.
- [x] Add one warning layer for `tracing` that writes the warnings of the
      runner, `mokly-link` and `mokly-platform` through the command's
      redacting reporter of Milestone 5, so every warning of the command has
      an output (option E of Milestone 5 item 256, my call of 2026-12-04).
      Branch: `calummoore/mokly-connect-m6-embedded-runner-s6ci`.
- [x] Test a runner `hello` that reaches a test receiver through the link,
      two threads on one runner channel, and a reconnect that resends
      unconfirmed events. Use stub agent programs.
      Branch: `calummoore/mokly-connect-m6-embedded-runner-s6ci`.
- [x] Fix after merge: `connect` treats `SIGHUP` as it treats `SIGTERM`, as
      serve does, and the Ends section of `docs/protocol/mokly-connect.md`
      says so. `connect` keeps its own signal handling and never calls
      `runner_cli::shutdown_signal()`. Today a closed terminal's `SIGHUP`
      ends `connect` with no drop guard, so agent process groups and the
      serve session can outlive it. The plan orchestrator's call of
      2026-12-04, from the checks of review round 2 of Milestone 6.
      Branch: `calummoore/mokly-connect-m6-fix-after-merge-lfmj`.
- [x] Fix after merge: `connect` deletes the run folder itself at the end, and
      it prints the cause of a failed deletion as a warning, by the decision
      that each recovered failure prints its cause. Today only the drop of
      the folder deletes it, and the drop ignores every error. The plan
      orchestrator's call of 2026-12-04, from the checks of review round 2
      of Milestone 6.
      Branch: `calummoore/mokly-connect-m6-fix-after-merge-lfmj`.
- [x] Fix after merge, item 308 of Milestone 6, option B: the two-signal
      process test proves that the second real signal, not the end of the
      graceful stop, ends `connect`. The binary turns the operating system's
      signals into a controlled source, and the library holds the logic of
      the first and the second signal, so a test can hold the graceful stop
      until the second signal has ended the command. The same test must also
      catch a return of item 301's defect: before the fix of `654550ce8`, it
      failed only on the seventh run. My call of 2026-12-04, because the
      review found it after the second fix round. I removed "on each run" on
      2026-12-04, in my answer to item 320 of the fix-after-merge branch.
      Branch: `calummoore/mokly-connect-m6-fix-after-merge-lfmj`.

Calls of the fix-after-merge workspace, 2026-12-04, for the TODOs above. The
library owns the end of a run: the runtime, the stop signals, the wait for
the runtime's tasks, and the deletion of the run folder. Reason: a test then
runs the real end with signals from a channel and a graceful stop that waits
for the test. The real binary has no such wait, so the process test keeps the
real-process checks and sends `SIGHUP` first.

A current-thread runtime was tried and withdrawn the same day, after the plan
orchestrator's check. Reason for the try: the runtime's end would then drop
each agent task on the command's own thread, so a test catches a return of
item 301's defect on each run. The old test caught such a return in only 2 of
20 runs, and the new test in 1 of 20 on the 2-worker runtime.

Reason for the withdrawal: agent-runner at `ae0c8c4` blocks its async thread.
On Linux, each runner start waits while `notify` walks every folder of the
checkout, and the walk repeats every 10 seconds while the watch fails. On one
thread, that walk stalls the link and the screens.

The plan orchestrator's calls of 2026-12-04, on items of the branch:

- Item 320, option A: keep the 2-worker runtime and the one-second wait, and
  catch a return of item 301's defect without "on each run". Reason: the wait
  ends every agent in practice, and each exact option needs a second runtime
  or an agent-runner change. Moving the runner's blocking work off its async
  thread becomes an agent-runner follow-up item, with decision 207 A.
- Item 325, option D: a stop signal within one second of the first counts as
  the same request, as in build. Reason: a closed terminal sends two `SIGHUP`
  copies, and the npm launcher forwards more, so one terminal close forced
  the stop. Item 321, option E: a dedicated `signal-hook` thread reads the
  signals, as in build, so a blocked command thread loses no request.
- Item 324, option D: the forced stop waits at most one second for the
  runtime to drop the agent tasks before it deletes the run folder. The
  status line of `docs/protocol/mokly-connect.md` names this limit. A runner
  that confirms each agent's exit becomes a follow-up item.

Evidence of the branch: `.context/mokly-connect/m6-fix/` in its workspace.

- [x] Decision 207 A: in `Firna-AI/agent-runner`, keep each agent's group
      leader unreaped until the final group signal, in one change with the
      force-stop operation of item 301's follow-up, test it, and merge it
      there. Then move the pin of the four runner crates in `Cargo.toml` and
      `Cargo.lock` to the merged commit, and run the connect tests.
      Branch: `calummoore/mokly-connect-207-a-pin-move-and-force-bo9u`.
- [x] Use the force stop of agent-runner in `connect`: one `AgentProcesses`
      handle for every runner start of the run, and a force stop that
      `connect` awaits before it returns, on every path. So a second stop
      signal kills every agent process, and `connect` waits for each exit
      before it deletes its run folder. Remove the limit from the status line
      of `docs/protocol/mokly-connect.md`.
      Branch: `calummoore/mokly-connect-207-a-pin-move-and-force-bo9u`.

- [x] Decision 206 E: at start, before any thread starts, `connect` keeps only
      the absolute entries of `PATH` and `LD_LIBRARY_PATH`, and removes a
      variable that is left empty. State the rule for every child on
      `docs/protocol/mokly-connect.md`, with tests.
      Branch: `calummoore/mokly-connect-181-c-settlements-pqsm`.
- [x] Decision 204 D: add a committed `THIRD-PARTY-NOTICES` file to the four
      Unix native packages, with the notices of agent-runner, libgit2 with
      its linking exception, its bundled PCRE code and the xdiff LGPL code.
      Let the package check accept it for those targets, with a pack test.
      `LICENSE` stays MIT.
      Branch: `calummoore/mokly-connect-181-c-settlements-pqsm`.

My calls of 2026-12-05 in the workspace of the 181 C settlements, for the
TODOs above:

- 206 E: an entry of `LD_LIBRARY_PATH` also ends at `;`, as for the glibc
  loader, and an entry of `PATH` ends at `:` only, as for `execvp`. Reason:
  `/opt/lib;lib` would otherwise keep the relative entry `lib`. The filter
  prints no warning, because the decision rejected a refusal and the filter
  cannot fail.
- 204 D: one field of the release target table names the four targets with
  notices, and the exact inventory of each of these packages holds the file.
  Reason: the package check already requires an exact inventory, so no release
  can drop the notices. The bundled regex code is PCRE2, so the file holds the
  PCRE2 licence. It also holds libgit2's whole `COPYING`, with the notices of
  all its bundled code, and the Eclipse Distribution License notice of
  `xhistogram.c`, the one xdiff file that is not LGPL. Reason: the build
  compiles all of that code into the binary.

Evidence of the branch: `.context/mokly-connect/181c/` in its workspace.

My calls of 2026-12-06 in the workspace of the 207 A pin move and force stop,
for the two TODOs of decision 207 A above. agent-runner PR #24 merged the reap
order and the force stop at `00656b3`.

- All five agent-runner Git dependencies move, `runner-receiver` included.
  Reason: each revision is its own Cargo source, so an old pin brings a second
  copy of the runner protocol types.
- `ComposedRunner` holds one `AgentProcesses` handle and gives a clone to each
  `Composition`. Reason: the supervisor starts a new runner after each early
  exit, and an agent process of an earlier start can still run.
- `connect` awaits the force stop on every path, after its session ends.
  Reason: one place covers every path, and after a graceful stop the call ends
  only an agent process that is left.
- The force stop has no time limit. Reason: a limit lets the run folder go
  while an agent process still runs and uses it.
- The one-second runtime wait of item 324 D stays, for the other tasks, such
  as the wait for serve. Reason: the agent processes no longer depend on it.
- The status line of `docs/protocol/mokly-connect.md` goes, and
  `docs/protocol/mokly-connect-agents.md` states the deletion after each exit.
  Reason: the forced stop now waits for each agent process.

Evidence of the branch: `.context/mokly-connect/207-a/` in its workspace.

- [x] Decisions 212 D and 213 A, and agents-panel item 420 C, in one
      `Firna-AI/agent-runner` change merged into its `main`: the host rule
      for every child of the runner at the embedding API, with a warning on a
      foreign reap; the refusal of each agent start after a force stop, so
      the turn fails with `agent_failed`; and the replace rule of
      `docs/sidecar-stores.md`, which deletes agent-runner's
      `plans/follow-ups/refusal-report-can-name-a-replaced-login.md`. Then
      move the pin of the runner crates to the merged commit, and take
      `plans/follow-ups/connect-runner-restart-meets-left-over-agent.md`,
      whose design waited for 213.
      Branch: `calummoore/mokly-connect-runner-pin-c853e2f-and-aoch`.

My calls of 2026-12-07 and 2026-12-08 in the workspace of the `c853e2f` pin
move, for the TODO above. agent-runner PR #26 merged decisions 212 D and 213 A
and item 420 C at `c853e2f`. Cal told me on 2026-12-07 to settle the design of
the restart item as a call under agents-panel decision 181 C, so the branch
builds its option B and deletes the item.

- All five agent-runner Git dependencies move to `c853e2f`. The four
  `THIRD-PARTY-NOTICES` files name `c853e2f` as the agent-runner source.
  Reason: they named `ae0c8c4`, two pins old, and the binary compiles the
  pinned commit.
- After each early stop, the supervisor prints its warning, force-stops the
  agents of the stopped start, and only then waits the delay. Reason: the next
  start then finds no agent of the stopped start, and the warning does not
  wait for the force stop.
- `ComposedRunner` keeps the current `AgentProcesses` handle and replaces it
  only after the force stop of a restart returns. The final force stop keeps
  its handle. Reason: 213 A refuses each start on a force-stopped handle, and
  a handle that is replaced after its force stop holds no process that can
  still run, so the final force stop needs no list of handles.
- The stop of the session does not cancel the force stop of a restart.
  Reason: the force stop has no time limit, by the 207 A calls, and a forced
  stop that drops it leaves the handle for the final force stop.
- `connect` keeps the 212 D host rule with no code change, because it waits
  for its children only by process ID and does not ignore `SIGCHLD`.
  `docs/protocol/mokly-connect-agents.md` states it in one sentence and gets
  the new restart step with its decision.
- The restart test waits for the state file lock of the stopped start before
  it ends the delay. Reason: a state save of a faulted start can hold that
  lock for some milliseconds after the start returns, and the real delay of at
  least 1 second covers it. A save that is slower than the delay goes to
  `plans/follow-ups/connect-restart-meets-a-pending-state-save.md`.

Evidence of the branch: `.context/mokly-connect/pin-c853e2f/` in its workspace.

## Milestone 7: Codes and links in Postgres

Depends on: 2

- [x] Add the tables of the connect codes and the links to `mkc-db`, with
      their store in `mkc-store-pg`. A link belongs to one branch sandbox
      record of the agents panel. Until that record exists, it belongs to an
      opaque sandbox ID.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
- [x] Add a store function that creates the code of a sandbox start, and a
      read of a sandbox's link state. Needed by agents-panel Milestone 9.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
- [x] Add `POST /v1/connect/exchange` with the OpenAPI document: the code
      check, the project and branch check, the close of an earlier link of
      the sandbox, and the rate window of decision 19 E through
      `crates/mkc-store-pg/src/rate_limit.rs`.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
  - [x] Build the exchange handler with each check in the order of the
        connected machines page, the replacement of the earlier link and the
        rate window, and add the operation to the OpenAPI document as
        deferred, so that the router answers it with 503
        `operation-unavailable`.
        Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
  - [x] Add the three reasons of decision 201 D to the reason catalogue,
        `docs/protocol/cloud/rest-api.md` and the OpenAPI document, and
        replace the three lists of status overrides with one function that
        gives the HTTP status of each reason. Behaviour does not change.
        Branch: `calummoore/mokly-connect-201-d-connect-routes-o7bs`.
  - [x] Give the unaccepted link version and the refused code the reasons
        of decision 201 D, connect the handler to the router, and mark the
        operation implemented. First make the
        exchange read its clock after its lock waits, as review finding 235
        of the branch says, so that no wait keeps an expired code valid.
        Branch: `calummoore/mokly-connect-201-d-connect-routes-o7bs`.
- [x] Test the route and each refusal against Postgres.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
  - [x] Test each check of the exchange handler against Postgres, a code
        used by two exchanges at the same time, and the replacement of an
        earlier link.
        Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
  - [x] Test the answers of the route over HTTP, the two refusals of
        decision 201 D included.
        Branch: `calummoore/mokly-connect-201-d-connect-routes-o7bs`.
- [x] Add the connect step of `mkc-api prune` of decision 202 D: delete
      codes at their expiry, links at their replacement or their sandbox's
      end, each plus `MKC_AUTH_LINK_RETENTION_SECONDS`, and replica rows
      whose heartbeat is older than that window and that no link names, in
      bounded batches. Add the partial indexes to the connect migration.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
- [x] Test the step against Postgres: each kind of row before and after its
      window, a replica row that a link still names, and a batch boundary.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.
- [x] State the rule of decision 202 D in the "Authentication Retention"
      section of `docs/protocol/cloud/persistence-transactions.md`, in
      `docs/protocol/cloud/connected-machines.md`, and in
      `docs/ops/maintenance.md`.
      Branch: `calummoore/mokly-connect-m7-codes-and-links-otl8`.

My call of 2026-12-04, from review finding 237 of the branch: until the
agents panel adds the sandbox record, the exchange treats a sandbox as ended
when its current link has an end time. Reason: no other data records the end
of a sandbox yet. Limit: the code of a sandbox that ends before its first
exchange keeps working until it expires, at most 10 minutes. The record check
of agents-panel Milestone 9 replaces this stand-in.

Evidence of the branch: `.context/mokly-connect/m7/checks.md` in its
workspace.

## Milestone 8: Link listener

Depends on: 4, 7

- [x] Accept `GET /v1/connect/link` in `mkc-api` with the link token, and
      start the host role of `mokly-link`.
      Branch: `calummoore/mokly-connect-m8-link-listener-16lo`.
  - [x] Build the upgrade handler with the checks of the connected
        machines page and the host role on the upgraded socket, and add
        `openConnectLink` to the OpenAPI document as deferred, so that the
        router answers it with 503 `operation-unavailable`.
        Branch: `calummoore/mokly-connect-m8-link-listener-16lo`.
  - [x] Give the refused link token the reason of decision 201 D, connect the
        handler to the router, mark the operation implemented, and test the
        answers of the route over HTTP. In the same change, refuse a method
        other than `GET` before the token lookup, and make the shutdown wait
        cover the upgrades that are still in progress, because both become
        reachable when the router calls the handler (review findings 266 and
        263 of the branch).
        Branch: `calummoore/mokly-connect-201-d-connect-routes-o7bs`.
- [x] Write the online state and the goodbye to the link row, write the
      heartbeat of each replica, and add the sweeper of the links of stale
      replicas. The sweeper also ends each link whose sandbox record ended,
      online or offline, because only the replica that holds a socket runs
      the link's own check. A lost sandbox has no socket (my call of
      2026-12-04, from the options check of decision 202).
      Branch: `calummoore/mokly-connect-m8-link-listener-16lo`.
- [x] Check every 30 seconds that the link's sandbox record runs, and close
      the link with its reason when the record ends. Needed by agents-panel
      Milestone 9.
      Branch: `calummoore/mokly-connect-m8-link-listener-16lo`.
- [x] Add the seams that the agents panel uses: a runner handler that takes
      the runner transport of a link, and a function that sends one screen
      request to the serve of a link. Needed by agents-panel Milestones 10
      and 12.
      Branch: `calummoore/mokly-connect-m8-link-listener-16lo`.
- [x] Test with the machine role of `mokly-link` in the same process: a
      screen request, a declined runner channel, an ended record, and a
      closed socket.
      Branch: `calummoore/mokly-connect-m8-link-listener-16lo`.

My calls of 2026-12-04, made while Milestone 8 built the listener:

- The upgrade runs the WebSocket of `mokly-link` on the upgraded HTTP
  connection. Reason: the API then has no second WebSocket library, and it
  keeps the message limit and the close rules that both roles share.
- The stored replica and change time of the online state are the version of
  a claim. A socket marks its link offline only over its own claim. Reason:
  an earlier socket then never marks offline a link that a newer socket
  holds, and the table needs no new column.
- A socket closes with 1001 when a newer socket of its link takes over, on
  the same replica or another, or when the sweeper cleared its claim.
  Reason: the pages name no code for this case, and 1001 makes a machine
  that still reads the socket reconnect.
- One runner handler for each replica receives the runner channel of each
  link that the replica holds. Reason: only the holding replica knows when
  it holds a link, so the agents panel registers its handler once.
- The replica that holds an earlier socket closes it with 4409 at its next
  check, at most 30 seconds after the exchange. Reason: the exchange can run
  on another replica, and the notices of Milestone 10 can make it faster.
- A socket whose claim cannot be written closes with 1001. Reason: a working
  link that shows offline could get its sandbox treated as lost.
- On `SIGTERM`, the API waits at most 10 seconds for the closes, beside the
  build hand-off.
- Until the agents panel adds its sandbox record, the token lookup, the
  claim, the link's own check and the end step of the sweeper read the end
  of a sandbox from the stand-in of Milestone 7, through one SQL predicate
  in `mkc-store-pg`. No production code ends a sandbox yet. Reason: no other
  data records the end of a sandbox, and one predicate gives the record one
  place to replace.
- Serve and branch writes change the link row only under the claim of their
  socket. A write that finds the claim gone closes the socket with code 1001.
  The goodbye is written on the link alone, as its first goodbye.
  Reason: the command exits after its goodbye, so a goodbye from any socket
  of a link is true, and a fenced goodbye would be lost after a sweep. From
  review finding 261 of the branch.

Calls of the primary branch orchestrator of 2026-12-04, from the Milestone 7
work on decision 202 D: the upgrade refuses the token of a replaced link with
the same refusal as any token that the API does not accept, whose reason
is `connect-token-invalid` by decision 201 D. The heartbeat write of each replica is an
upsert, so it creates the row of a replica again after the prune step deleted
it. They replace my call of the same day under which a replaced link's token
still opened a socket that closed at once with 4409.

Evidence of the branch: `.context/mokly-connect/m8/checks.md` in its
workspace.

My calls of 2026-12-05, made while branch
`calummoore/mokly-connect-201-d-connect-routes-o7bs` gave the connect routes
the reasons of decision 201 D:

- One function, `reason_status` in `crates/mkc-api/src/response.rs`, gives
  the HTTP status of each reason. Reason: the derive of the pinned
  `rpc-error` takes no status, and a status in that library needs a release
  of another repository.
- The four sign-in credential reasons moved unchanged into a delegated
  `SignInError` catalogue. Reason: `error.rs` had 298 lines, and the Rust
  file cap of 300 lines has no override.
- The dispatcher answers the exchange before any session, Origin or CSRF
  step. Reason: the route then keeps the body limit, the JSON type check,
  the peer IP of the trusted proxies and `Cache-Control: no-store` of the
  router.
- One function, `connect::link::open`, answers the link upgrade for the
  router and for the listener tests. Reason: no test maps `UpgradeError`
  itself, so no test can pass with an answer that production does not give.
- A `HEAD` upgrade fails the first check of the upgrade table with 400
  `validation-failed`. Reason: that check already refuses a request that is
  not a WebSocket upgrade, so the table gains no row.
- An upgrade holds a shutdown-wait token from its start, and a stopping
  replica still admits it. Reason: decision 203 is open, so the branch adds
  no refusal. The wait can still miss an upgrade whose handler starts after
  the wait ends: `plans/follow-ups/connect-upgrade-after-shutdown-wait.md`.
- The exchange reads its clock after the lock of the code row, on each
  transaction attempt, and the peer window keeps its own clock read. Reason:
  no lock wait keeps an expired code valid, and the window counts each
  attempt when it arrives.
- The `Debug` output of `LinkGrant` shows no field. Reason: the reply type
  needs `Debug`, and the grant holds a bearer token.
- `failure()` writes the status that it answers into the log record of
  `rpc-error`. Reason: the library writes the status of the code before the
  reason's own status is set. The upstream fix is
  `plans/follow-ups/error-log-status-differs-from-answer.md`.
- The status line of the connected machines page links Milestones 9 to 12
  of the agents panel plan by their GitHub address. Reason: that plan is on
  another branch.

Evidence of the branch: `.context/mokly-connect/201-d/` and
`.context/reviews/calummoore/mokly-connect-201-d-connect-routes-o7bs/` in
its workspace.

## Milestone 9: Replicas and Kubernetes

Depends on: 8

- [x] Serve the internal screen route on a port that only pods reach, and
      send each screen request to the replica that holds its link. Needed by
      agents-panel Milestone 12.
      Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx`.
- [x] Add the connect Service, its `BackendConfig`, the NetworkPolicy, and
      the preview Ingress under `infra/`.
      Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx`.
- [x] Add the cap for each process of decision 19 E as a deployment setting.
      A replica at its cap refuses the upgrade with 503 `unavailable`. Set
      its default from a measurement of the memory of one busy link, an
      8 MiB runner message, the 1 MiB stream windows and the 16 MiB connection
      windows included, against the memory
      limit of the API container. Save the measurement under
      `.context/mokly-connect/`.
      Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx`.
- [x] Forward only an allow list of the request fields that serve reads,
      through a typed screen request that the internal route builds and that
      can hold only those fields. Derive the list from the reads of
      `crates/mokly-server`, and state the rule in the screen sentence of
      `docs/protocol/cloud/connected-machines.md`. My call of 2026-12-04,
      from item 274 of the Milestone 8 review (B with C).
      Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx`.
- [x] Build the cap as one admission step under the link registry lock that
      takes a shutdown-wait token before the 101, so that two upgrades at the
      cap cannot both get in. A stopping replica refuses in the same step, by
      decision 203 D.
      Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx` and
      `calummoore/mokly-connect-203-d-and-208-d-nk9e`.
  - [x] Build the admission step under the link registry lock: it counts the
        socket and takes its shutdown-wait token before the 101.
        Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx`.
  - [x] Decision 203 D: refuse an upgrade on a stopping replica in the same
        step with 503 `unavailable`, and run the step before the token
        lookup, as the upgrade table orders it. Close
        `plans/follow-ups/connect-upgrade-after-shutdown-wait.md` with it.
        Branch: `calummoore/mokly-connect-203-d-and-208-d-nk9e`.
- [x] Decision 208 D: stop the chart render in `mkc.validate` when
      `api.connectPort` equals `api.port`, or 9090 in Cloud SQL mode, with
      one rejection case for each in `infra/helm/tests`.
      Branch: `calummoore/mokly-connect-203-d-and-208-d-nk9e`.
- [x] Test a replica restart: the link comes back on another replica, its
      state goes offline and online, and screen requests reach it.
      Branch: `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx`.

My calls of 2026-12-04, made while Milestone 9 built the routing and the cap:

- Each replica writes the address of its internal route in its replica record
  with each heartbeat and each claim. A sender reads the replica that the
  link record names, and the address of that replica. Reason: only the
  database names the replica that holds a link, and a pod address changes at
  each restart. The column comes in a new migration, because the Milestone 7
  workspace owns the connect migration.
- The internal route is plain HTTP/1.1 on the pod IP at port 8090, on
  `/links/{linkId}/screen{path}`. It answers only for a socket that its own
  replica holds, and it never sends a request on to another replica. Its own
  failures carry the response field `mokly-screen-error`, which it removes
  from the answer of a machine. Reason: a request cannot loop, and a machine
  cannot fake a routing failure. The route uses HTTP/1.1 and not HTTP/2.
  Reason: each screen stream then has its own connection, so a stalled event
  stream holds no window of another stream.
- The hop between replicas carries a `CONNECT` request as `POST` with the
  private field `mokly-screen-method: CONNECT`, and the receiver restores the
  method. Reason: an HTTP/1.1 client sends `CONNECT` with only the replica
  address as its target, so the receiver cannot see the link or the path.
  The machine still answers 405, so the host adds no refusal. The plan
  orchestrator confirmed this call on 2026-12-04.
- The allow list holds `Accept-Encoding`, `Content-Length`, `Content-Type`,
  `If-None-Match`, `Origin` and `X-Mokly-Render-Token`, the reads of
  `crates/mokly-server`. Serve also reads `Host`, but the machine sets
  `Host`. The list leaves out `Accept`, `Range`, `If-Modified-Since`,
  `If-Range`, `Last-Event-ID` and the CORS preflight fields, because serve
  reads none of them today. The method passes unchanged, so the list adds no
  refusal.
- A socket counts toward the cap from its admission, before the 101, until
  its task ends. The task ends after the socket closes and after its cleanup:
  the release of its claim and the goodbye save. So while a new socket of a
  link replaces an earlier socket on the same replica, both count until the
  task of the earlier socket ends. Reason: one count under the registry lock,
  so that no path lets the count pass the cap.
- The default cap is 14. One busy link costs the API process 35.85 MiB, with
  one 8 MiB runner message held in each direction, the 16 MiB receive window
  full of unread screen data, and the 1 MiB stream windows. The links of a
  process may use half of the memory that the 1,536 MiB container limit
  leaves above the 512 MiB upload budget. That half is 512 MiB, so the
  default is floor(512 / 35.85), which is 14. Reason: the other half stays
  for the rest of the API. The API memory estimate of
  `docs/ops/environment.md` leaves less room than this rule assumes.
  Decision 209 E settled the default on 2026-12-05: the API memory request
  and limit became 2,048 MiB, so the request holds 14 busy links beside the
  peaks of uploads and index reads, and the cap stays 14. Its wider fix G, a
  refusal of a link upgrade by measured memory, waits in
  [link-admission-ignores-api-memory.md](./follow-ups/link-admission-ignores-api-memory.md).
- `MKC_CONNECT_INTERNAL_ADDRESS` defaults to `127.0.0.1:0`, and Helm sets
  `$(MKC_POD_IP):8090`. Reason: local servers and tests then need no setting.
- The two connect NetworkPolicies are plain chart resources in both modes,
  not Helm hooks. Reason: no hook pod uses the connect port, so no install
  order needs them first, and a namespace render forbids hooks. A policy that
  selects a pod isolates that pod. So `api-connect-ingress` isolates the
  ingress of the API pods, and `api-connect-egress` isolates the egress of
  the API and catalogue pods. These pods need the rules of the stable policy
  for every other flow, as the next call says. Review round 2 of Milestone 9
  corrected this call on 2026-12-04. Its first reason said that the two
  policies only add allowed flows.
- My call of 2026-12-04, from items 307 and 308 of review round 2 of
  Milestone 9 (307 G, 308 D), on the NetworkPolicies of the chart:
  - The public ingress rule of the stable policy names the port `http`, not
    the numbers of the public ports. Reason: the rule selects every pod, so
    each public port number was open on every pod. An app port of 8090 then
    admitted the Google load balancer ranges to the internal route of the
    API pods, which also listens on 8090. With the name, each pod admits
    those ranges only on its own `http` container port. In PR previews, the
    controller ingress rule of each workload also names `http`. Egress rules
    keep port numbers. A web search found no official GKE statement that
    standard NetworkPolicy ingress rules with named ports work on Dataplane
    V2, and upstream Cilium supports them. So the PR preview smoke check of
    this plan's pull request into `main` proves named ingress ports on the
    shared cluster before any stable rollout.
  - In Cloud SQL mode, one helper renders the spec of the stable policy, and
    the chart renders that spec twice: as the pre-install and pre-upgrade
    hook `mokly-cloud`, so that the migration Job of a first install runs
    under it, and as the ordinary NetworkPolicy `mokly-cloud-serving`, with
    no hook annotations. Reason: on each stable
    upgrade, Helm deletes the hook and creates it again
    (`before-hook-creation`). In that gap, the connect policies alone
    selected the API and catalogue pods. So the API pods lost public
    ingress, and the API and catalogue pods lost DNS, metadata, Cloud SQL
    and HTTPS, until the hook existed again, and for good if its create
    failed. The ordinary copy keeps the rules during the gap, and a
    `helm rollback` restores it, unlike the hook. The connect rules in the
    hook, in place of the ordinary copy, were rejected. Then no policy would
    isolate the API pods during a gap or after a failed create, so the
    unauthenticated internal route would be open to every pod of the shared
    cluster. A contract case checks each stable render with every hook
    document removed.
- `screen` never retries. It reports `Offline`, `NotHeld`, `Unreachable`,
  `Closed` or `Failed`, and the caller decides. Reason: only the caller, the
  session host of the agents panel, knows whether a request is safe to send
  again.
- A failed accept on the internal port logs the error and accepts again after
  one second, and the stop of the listener ends the wait. Reason: one
  transient accept error, such as a full file table, must not stop the API.

Evidence of the branch: `.context/mokly-connect/m9/` in its workspace, with
the measurement in `.context/mokly-connect/m9/link-memory/report.md`.

- [x] Decision 209 E: set the API memory request and limit to 2,048 MiB in
      the chart, keep the cap of 14, and update the memory table of
      `docs/ops/environment.md` and the "Limits" section of
      `docs/protocol/cloud/connected-machines.md`.
      Branch: `calummoore/mokly-connect-181-c-settlements-pqsm`.

My call of 2026-12-05 in the workspace of the 181 C settlements, for the TODO
above: the CPU request of the API container becomes 308m. Reason: GKE
Autopilot allows at most 6.5 GiB of memory for each vCPU and raises the
smaller resource of a pod outside that ratio. The PR preview API pod has no
Cloud SQL proxy sidecar, so 2,048 MiB needs at least 0.3077 vCPU, and 308m is
the smallest whole value. The branch deleted the follow-up item of decision
209, updated the items that quoted the old memory, and recorded the wider fix
G of the decision as its own follow-up item.

My calls of 2026-12-07, made while branch
`calummoore/mokly-connect-203-d-and-208-d-nk9e` built decisions 203 D and
208 D:

- One `UpgradeError::Unavailable` answers the stop and the cap. Reason: no
  caller branches on the cause, and both refusals are 503 `unavailable`.
- An upgrade that the admission step admitted before the stop keeps its slot
  through its token lookup. With a good token it answers 101, and its socket
  closes with 1001 at once, inside the shutdown wait. Reason: the decision
  names one step, and the shutdown wait already covers each admitted upgrade.
- The upgrade takes no shutdown-wait token before the admission step. Reason:
  no await runs before the step, and the token of the admission covers the
  token lookup.
- The rejection cases of 208 D run from `infra/helm/tests/connect_contract.py`,
  which `check.py` calls, and one more case renders `api.connectPort: 9090` in
  namespace mode. Reason: `build_contract.py` runs its own rejected renders in
  the same way, `check.py` already had 392 lines, and without the namespace
  case no test fails when the check ignores the database mode.
- The branch deleted `connect-upgrade-after-shutdown-wait.md` and
  `connect-port-can-stop-api-startup.md`, the follow-up items of finding 361
  and of decision 208, and updated the items that linked them. Decision 208
  rejected its wider fix E, so no item records it.

Evidence of the branch: `.context/mokly-connect/203-208/` in its workspace.

## Milestone 10: Link notices

Depends on: 7, and the merge of the live-channel foundation

- [x] Add the trigger that calls `mkc_live_notice` for each change of a link.
      Branch: `calummoore/mokly-connect-m10-link-notices-739d`.
- [x] Test the notices against Postgres, a rolled-back write included.
      Branch: `calummoore/mokly-connect-m10-link-notices-739d`.

The task message of the branch, of 2026-12-04, sent in Cal's name by the
orchestrator of this plan, set the writes that send a notice: "Which columns
are a change: the online flag, the replica, the serve state columns, the
checkout branch, the goodbye, the end, and the replacement. Insert also
notifies." So the creation of a link, a move to another replica and the
replacement send notices, beside the six changes that the connected machines
page named before. Review finding 280 of the branch asked for this record.

My calls of 2026-12-04: the link record keeps its notice sequence itself. An
insert sets 0, a change adds one, and every other write keeps the stored
value. Reason: no writer can move the sequence back, and a notice goes out
exactly when the sequence grows. A deleted link sends no notice, as a deleted
build sends none. Reason: the prune step deletes a link only after its
replacement or its end sent a notice, and a deleted project has no readers.

Evidence of the branch: `.context/mokly-connect/m10/checks.md` in its
workspace.

## Milestone 11: Machine logins

Depends on: none

No v1 work. Decision 15 D gives v1 the cloud gateway only, so the machine
logins moved to "Later work" on 2026-12-04 (decision 180). The number stays.

## Milestone 12: Live proof

Depends on: 5, 6, 8, 9, 14

- [x] Run `mokly connect` from the workspace build against the cloud dev
      stack of `npm run dev:cloud`. Create a code, see the link online, read
      a screen through the internal route, and see the runner `hello` at a
      test handler.
      Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.
- [x] Run the same proof against a preview environment from an E2B sandbox.
      Record the outward address of several sandboxes, for the risk of the
      exchange rate window. The part through the connect Service moved to
      the post-merge follow-up on 2026-12-07, because a PR preview runs the
      chart of `main`.
      Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.
  - [x] Record the outward address of several E2B sandboxes. 13 sandboxes
        had 13 different addresses, also five that started together.
        Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.
  - [x] Prepare the E2B side: a script that starts sandboxes, uploads the
        workspace binary with its viewer assets and a minimal checkout, and
        runs `mokly connect` with the codes that it is given. Check serve
        with a host origin in one sandbox.
        Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.
  - [x] Check the connect routes of the preview of pull request #750 from
        E2B sandboxes, which needs no access: an unknown code gets 400
        `connect-code-invalid`, and a bad link token gets 401
        `connect-token-invalid`.
        Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.
  - [x] Run the exchange, the online link, a screen request through the
        internal route, the replacement (4409) and a replica stop (1001)
        against that preview. Decision 214 A gave the access.
        Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.
- [x] Save the evidence under `.context/mokly-connect/`.
      Branch: `calummoore/mokly-connect-m12-live-proof-7zol`.

My calls of 2026-12-07 in the workspace of the live proof:

- A second replica process gives the runner channel a test handler. The
  proof tool builds the link listener as `mkc-api` does, with a test runner
  handler, and takes the API port after the API stops. Reason: the API
  registers no runner handler until agents-panel Milestone 10, and the move
  from one replica to the next also proves the reconnect.
- The store creates the stand-in project and each code, through
  `insert_organization`, `insert_project` and `ConnectService::create_code`,
  in a fresh database. A random sandbox ID stands in for the sandbox record,
  as Milestone 7 allows.
- Claude Code 2.1.318, the version that the runner checks, comes first on
  `PATH`. Reason: the `hello` then offers `claude`, as the session template
  of v1 will.
- After a stop of the API, only the API starts again, with
  `scripts/cloud/dev-api.sh`. Reason: the build of `npm run dev:cloud` fails
  with `Text file busy` while `connect` runs the workspace binary, as
  [the follow-up item](./follow-ups/dev-cloud-build-replaces-running-serve-binary.md)
  records.
- The E2B sandboxes use a minimal checkout whose `origin` is this repository
  and whose configuration is `mokly.config.json`, the path of the seeded
  preview project, on the template `mokly-build-v11`. Reason: the workspace
  build links the host glibc and needs 2.38 or newer, and the public `base`
  template has 2.36. A released CLI needs 2.28.
- The runner `hello` stays a local check. Reason: no preview has a runner
  handler until agents-panel Milestone 10.
- A rerun of the cancelled privileged Preview run deploys the preview of
  #750. Reason: two pushes cancelled both such runs before they had jobs, as
  [the follow-up item](./follow-ups/preview-runs-cancel-privileged-deploy.md)
  records.
- Under decision 214 A, each call that needs the cluster loads the service
  account into a memory-only folder that the call deletes, and each command
  names the namespace `mkc-preview-pr-750`. The proof tool creates the codes
  through `ConnectService::create_code` over a port-forward to the preview
  Postgres. Reason: the credential leaves no file behind, and no command can
  reach another namespace.
- The replica stop deletes the API pod, which sends `SIGTERM`. Reason:
  decision 214 A names that right, and a rollout restart changes the
  Deployment.
- A screen request goes from inside the pod of the holding replica. Reason:
  the NetworkPolicy admits only pods, and the preview binds the internal
  route on loopback, as the next call says.
- The proof through the connect Service moves to the post-merge follow-up.
  Reason: the credentialed preview release checks out trusted `main`, so a
  PR preview runs the PR's images with the chart of `main`. The preview of
  #750 had none of the connect objects of the chart, so the link went
  through the general API Ingress. The Service `api-connect` renders only in
  Cloud SQL mode, so `main-preview` is the first environment that has it,
  after the merge. The `plans` skill puts a smoke test that needs the merged
  change in the post-merge section.
  [The follow-up item](https://github.com/mokly-ai/mokly/blob/4273820ccdb729a8ad76265bbfece12ab6ea5ecc/plans/follow-ups/pr-preview-runs-main-chart.md) records
  the gap, and the wrong assumption of two earlier items.
- One more short run with a third code measured the exit status after
  `SIGTERM`. Reason: the wrapper of the E2B script recorded 143, the status
  of its own interrupted `wait`, and its correction then measured 0.

Evidence of the branch: `.context/mokly-connect/m12/` in its workspace, with
the local proof in `main/README.md`, the E2B runs in `e2b/SUMMARY.md`, the
preview proof in `step2/README.md`, and the access needs of the preview proof
in `step2-preview-runbook.md`.

## Milestone 13: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      Branch: `calummoore/mokly-connect-m13-final-main-merge-gate-ucqn`.
- [x] Commit with Conventional Commits and push the branch.
      Branch: `calummoore/mokly-connect-m13-final-main-merge-gate-ucqn`.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
      Branch: `calummoore/mokly-connect-m13-final-main-merge-gate-ucqn`.
- [x] Record the follow-up items of decisions 204 G, 205 and 219, settled
      under agents-panel decision 181 C. Item 219 went into the existing item
      `plans/follow-ups/follow-up-protocol-pointers-by-section.md`, which
      holds the same root question.
      Branch: `calummoore/mokly-connect-181-c-settlements-pqsm`.
- [x] Record each item of "Later work" as a follow-up item.
      Branch: `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`.
- [x] Build decision 217 D before the pull request into `main`: the two
      connect requests of the smoke check, the probe of port 8090 after the
      `main-preview` smoke, the ops pages and
      `docs/protocol/cloud/deployment-smoke-checks.md`, and delete
      `plans/follow-ups/pr-preview-runs-main-chart.md`.
      Branch: `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h`.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [x] Before the pull request into `main`, take the three High follow-up
      items of this plan that touch the security of `connect` or its
      release, and for each decide and fix, or record why not:
      `plans/follow-ups/connect-start-loads-work-tree-code.md`,
      `plans/follow-ups/connect-children-inherit-search-variables.md` and
      `plans/follow-ups/release-builds-can-link-system-libgit2.md`. Under
      agents-panel decision 181 C their decisions waited until someone takes
      them; this milestone takes them. The orchestrator of the agents panel
      plan asked for this TODO on 2026-12-06.
      Branch: `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`.
- [x] Fix the flaky test
      `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry`
      of `plans/follow-ups/flaky-vite-native-child-rebuild-macos.md`, which
      failed twice in a row in the macOS native job of a pull request into
      the primary branch. The orchestrator of the agents panel plan asked for
      this TODO on 2026-12-07.
      Branch: `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`.
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

My calls of 2026-12-07, under agents-panel decision 181 C, made when this
milestone took the three High items, the flaky test and "Later work":

- `connect-start-loads-work-tree-code.md`: nothing is built. An options
  check of 2026-12-07 changed its recommendation from D to G: D, and the v1
  sandbox template starts `connect` right after the clone, before any code of
  the branch runs. G adds rules for hosts, which 181 C keeps for Cal, so it
  waits as item 470. The item now records that the Linux binary no longer
  needs `libz.so.1`.
- `connect-children-inherit-search-variables.md`, item 471: its option H, as
  an extension of decision 206 E, and then its option K, both recorded under
  decision 206. The item is deleted, because K answers its root question with
  no new rule for hosts.
- `release-builds-can-link-system-libgit2.md`: its option A. `mokly-cli`
  declares `libgit2-sys` with `vendored` and `libz-sys` with `static` on
  Unix, and two regression tests check the build and the linked libraries.
  Reason: the manifest forces the bundled copies in each build, the test
  builds included, while a setting of the release build covers no test. Its
  wider fix, a release check of the shared libraries of each binary, adds a
  gate, so it waits for Cal as item 472, in
  [`release-allows-any-shared-library.md`](./follow-ups/release-allows-any-shared-library.md).
  An options check of 2026-12-07 changed its recommendation from C, a
  reviewed list of libraries for each target, to H, the platform's own set
  of libraries on Linux and macOS.
- The flaky test waits for the document text `>After</h1>`. Reason: after
  its first build, Serve runs one extra watched rebuild for the installed
  package manifests, which reuses the warm worker, and the old wait could
  take the revision of that rebuild. The extra rebuild is
  [`serve-extra-rebuild-after-start.md`](./follow-ups/serve-extra-rebuild-after-start.md).
- The ten bullets of "Later work" are these follow-up items under
  `plans/follow-ups/`. Each item that holds an open question needs a
  decision, as the `plans` skill says. Its decision waits until the later
  plan of members' own machines takes it.
  - The members' guide: `connect-members-guide.md`, a decision.
  - Connect a machine: `connect-a-machine.md`, a decision.
  - Machine states in the panel: `connect-machine-states-in-panel.md`, a
    decision.
  - The cap of 5 connected sessions: `connect-account-session-cap.md`, a
    decision.
  - Agent versions: `connect-agent-version-rule.md`, a decision.
  - Machine logins: the parent `connect-machine-logins.md`, with the decision
    items `connect-cannot-tell-member-machine.md` and
    `connect-shared-machine-subscription.md`.
  - The member's link: `connect-member-link.md`, which waits for item 470.
  - The banner: `connect-member-banner.md`, a post-merge task.
  - Platforms: `connect-refusal-names-no-wsl.md` and
    `connect-untested-on-wsl-and-mac.md`, two post-merge tasks.
  - Codex: `connect-codex-agent.md`, a post-merge task.
- The wider fix G of item 304 of Milestone 6, which the call of 2026-12-04
  sent to a follow-up item, had no item. It is now item 476 for Cal,
  [`program-lookups-search-relative-entries.md`](./follow-ups/program-lookups-search-relative-entries.md),
  because its option G changes how Mokly finds `git`, the browser opener and
  the fallback `node`, which no requirement states.
- The checks of this milestone found three more items that wait for Cal:
  item 473,
  [`branch-sandbox-turns-share-credentials.md`](./follow-ups/branch-sandbox-turns-share-credentials.md),
  item 474,
  [`turn-github-token-outlives-turn.md`](./follow-ups/turn-github-token-outlives-turn.md),
  and item 475,
  [`connect-exchange-checks-body-before-version.md`](./follow-ups/connect-exchange-checks-body-before-version.md).

Evidence of 2026-12-07: `.context/mokly-connect/flaky/` holds the
reproduction of the flaky test, and `.context/mokly-connect/part2/` holds the
counts before and after each fix and the `ldd` lists.

My calls of 2026-12-08, made when this milestone merged `main`, ran the
complete gate, and reviewed the whole plan diff against `origin/main`:

- The merge of `main` brought #754, #759 and then #769. In #754, as Cal asked
  on 2026-12-08, the API keeps the memory request and limit of 2,048 MiB of
  decision 209 E and takes every other request, the CPU request of 100m
  included. GKE Autopilot raises the CPU of the API pod to about 0.31 vCPU,
  because it allows at most 6.5 GiB for each vCPU. The chart README says so.
- The local complete gate passed each suite on the merged tree, except the
  workload image builds of the cloud infrastructure suite: this machine has no
  BuildKit daemon that its user can reach. The CI of the pull request runs
  them.
- The review numbered its findings 520 to 543. Round 1 ran six reviewers, one
  for each area, and round 2 ran because finding 520, a log flood by a link
  token, was High.
- Fixed: findings 520 to 525, 527 to 532, 535, 538, 539, 542, 543, and the
  record of 541. Deferred as follow-up items: findings 533, 534 and 540, and
  the remaining options of 521, 522 and 541. For Cal: finding 526, a Serve
  that outlives a killed `connect`, and the blocked class fixes 536, 537
  and 544. Item 544 changes the output of `build`, `publish` and `serve` on
  `origin/main`, which only the user approves.
- Finding 522: the choice of more pods, larger pods or scaling on links waits
  for the agents panel's count of branch sandboxes. Under decision 181 C the
  agent that takes `connect-link-capacity-does-not-grow.md` makes it, because
  no option adds a gate or a refusal, changes a format, reverses a decision of
  Cal, or adds a rule for hosts.
- Finding 539: fixed failure text holds no secret, so it prints unchanged, as
  on `origin/main`. Reason: a commit of this plan changed that output with no
  recorded decision, and 181 C settles this edge case of the secrets rule.

Evidence of 2026-12-08: `.context/mokly-connect/m13-final/` holds the gate
logs, the prompts and the fix notes, and
`.context/reviews/calummoore/mokly-connect-m13-final-main-merge-gate-ucqn/`
holds the review reports, the checks and the findings file.

My calls of 2026-12-08, under agents-panel decision 181 C, made when this
milestone built decision 217 D:

- The smoke adds `connect-exchange` and `connect-link-upgrade` after the
  billing checks. Every environment that runs the smoke runs them: PR
  previews, main-preview and production. Reason: one smoke runs after every
  rollout, and no production switch disables a check.
- The exchange body passes the grammar of the link, and the upgrade is an
  HTTP/1.1 WebSocket upgrade. The code and the link token have lengths that
  the API never issues. Reason: each request reaches the code check or the
  token check, and it creates no link and closes none.
- The upgrade goes through `http.client`. Reason: urllib replaces the
  `Connection` header with `close`, so the API would answer 400
  `validation-failed`.
- A 503 `unavailable` fails the attempt, and the smoke retries it within its
  budget. A 503 for the whole budget fails the smoke. Reason: only 401 proves
  the token check, and decision 203 D puts the admission step before it. The
  retry loop stays, because a run makes at most 12 exchanges a minute, under
  the window of 20.
- An error text names the API reason only when the reason has the reason
  grammar. Reason: the smoke report records no response body.
- The probe is `infra/scripts/connect-probe.py`, a new step of the job
  `release-main-preview` after the rollout and its smoke. It uses the deploy
  identity of that job. Reason: its `roles/container.developer` already holds
  `container.pods.exec`, so the probe needs no new credential or permission.
- The probe selects the cluster in a private kubeconfig, and each `kubectl`
  call names the context and the namespace. Reason: the probe needs no earlier
  step, and it can reach no other cluster or namespace.
- The probe counts only running, ready API, catalogue and app pods that are
  not being deleted. It reads the port named `connect` of each API pod.
  Reason: old pods still stop after a rollout, and the named port follows
  `api.connectPort`.
- The probe makes three attempts, 5 seconds apart, and lists the pods again
  for each. Reason: a pod can stop during an attempt, and a real defect fails
  every attempt.
- A failed probe fails the job and keeps the new main-preview release. Reason:
  the public smoke passed, only production waits for the internal route, and a
  rollback of the first release with the connect objects would restore a
  release without them.
- The probe also accepts `production`, for a run by hand. The workflow runs it
  for main-preview only, as decision 217 D says.
- The operator steps of both checks are on the new page
  `docs/ops/connect-checks.md`. Reason: `docs/ops/deploy.md` already has 926
  lines, so it gains only a few lines and a link.
- A PR preview whose API image has no connect routes fails its smoke until its
  branch merges `main`. Reason: the trusted smoke of `main` checks the images
  of the pull request, as for every other check.
- The follow-up items that named the closed item now carry its facts. Each
  item whose line pointer into a doc this branch moved points to the cited
  text again, with a section link beside each corrected pointer.
- Item 550: an HTTP parse error escapes the retry loop of the smoke. It is a
  follow-up item with "fix after merge", not an item for Cal:
  [`smoke-http-parse-errors-skip-retry.md`](./follow-ups/smoke-http-parse-errors-skip-retry.md).
  Reason: it is a Rare product bug of Medium severity that predates this
  branch, and its fix removes no check. Item 551, an early exit that the new
  ops page did not name, is fixed.
- The review numbered its findings 552 to 556. One round ran under decision
  184 D, because no finding was High. Fixed: 552, the running-API smoke now
  sends the smoke's connect requests to the real API; 553, a test runs the
  probe's own script; and the docs findings 554, 555 and 556. Deferred as
  follow-up items: the wider fix of 553, and each problem outside the scope
  that the review, its checks and the fix round found.
  Item 557, the wider fix of 555, waits in the open decision
  [`follow-up-protocol-pointers-by-section.md`](./follow-ups/follow-up-protocol-pointers-by-section.md).
  Under decision 181 C it is not a question for Cal now.

Evidence of 2026-12-08: `.context/mokly-connect/217-d/` holds the design, the
prompts and reports of the delegates, the failure of each new test before its
code, the 10-run counts, the actionlint output and the IAM role excerpt.
`.context/reviews/calummoore/mokly-connect-217-d-connect-smoke-checks-im9h/`
holds the review report, the checks and the findings file.

## Later work

Each item moved here on 2026-12-04, because decision 180 limits v1 to
Mokly's own E2B sandboxes with Claude. A later plan for own machines picks
them up.

- **The members' guide** `docs/guides/cli/connect.md`, which ships with the
  npm package and describes what a member runs.
- **Connect a machine.** The app gives a member a command with a one-use
  code (D11), through `POST /v1/projects/{projectId}/connect-codes` for
  owners, admins and members, with the rate window of decision 19 E on code
  creation. The mockups of Milestone 1: the command, waiting, connected, the
  code expired, the checkout of another project, and too many attempts.
- **Machine states in the panel.** Online with the machine label and branch,
  offline, and ended, and the place of each session: a Mokly sandbox or a
  named machine.
- **The cap of 5 connected sessions for each user account** of decision 19
  E, with its reason code. Members' own machines do not count toward the
  limit of sandboxes (D16).
- **Agent versions on a member's machine.** The version rule of decision 18
  D in agent-runner: an agent program at or above its pin, a newer version
  marked unchecked in the `hello`, and the panel's warning about it. It
  needs the rest of Cal's answer to decision 18.
- **Machine logins**, the former Milestone 11, under decision 15 D: the
  runner setting for the machine login on a member's machine, never in a
  Mokly sandbox, and a stop of such a turn after the 2-hour cap, because no
  turn token expires for it.
- **The member's link.** The link token tied to the member who ran
  `connect` (D9), the role check of that member every 30 seconds, and
  `npx @mokly/mokly@latest connect` as the member's command (D3).
- **The banner** of D10 and D18: the agent runs commands as this user with
  no approval prompts, a container is safer, project members can read the
  session, and Ctrl-C ends it.
- **Platforms.** A Windows refusal that names WSL, and a live proof from a
  Mac.
- **Codex** on the link, with its pinned version in the template.

## Post-merge follow-up (non-blocking)

- [ ] After the npm release with `connect`, the session template of
      agents-panel Milestone 9 pins that release (D5), and a branch sandbox
      in production shows its live screens.
- [ ] After the merge into `main`, run the preview proof of Milestone 12
      against `main-preview`, the first environment that runs the connect
      chart: from an E2B sandbox, an exchange with a code made through
      `ConnectService::create_code`, the link through the connect Service and
      its `/v1/connect/` path, the link online in `connect_links`, a screen
      request sent from one API pod to the replica that holds the link on
      port 8090, 4409 on a second exchange, and 1001 on a replica stop. It
      needs a cluster identity with access to `main-preview` and its Cloud
      SQL database.
- [ ] The first `main-preview` run of `.github/workflows/deploy.yml` after the
      merge into `main` passes the two connect smoke requests and the connect
      probe, before the production promotion. It is the first run of the
      connect objects of Cloud SQL mode, and the first `kubectl exec` of the
      deploy identity into the catalogue and app pods.

## Milestone 14: Serve admits a host origin

Depends on: 2. Decision 200 F moved local mode Milestone 4 here. Each TODO
follows that milestone as written in `plans/desktop-local-mode.md`.

- [x] Add `--host-origin` and the JSON reporter mode to the grammar in
      `crates/mokly-cli/src/parsing.rs`, with the help snapshot.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.
- [x] Add the CORS on every response, the `frame-ancestors` and the render
      authorization of the host origin in `crates/mokly-server`, next to
      `security.rs`.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.
- [x] Inject the frame probe into served documents when a host origin is set.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.
- [x] Write the JSON report lines for the listening, ready, failed and stopped
      states.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.
- [x] Add HTTP tests under `crates/mokly-server/tests/http` for each admitted
      and each refused origin.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.
- [x] Update `crates/mokly-cli/README.md`, `docs/guides/cli/serve.md`, and
      the status line of `docs/protocol/mokly-serve-host.md`.
      Branch: `calummoore/mokly-connect-m14-serve-host-origin-5ban`.

My calls of 2026-12-04, made when `docs/protocol/mokly-serve-host.md` stated
the contract: documents carry `frame-ancestors 'self' {origin}`, so that
Serve's own Browse shell keeps framing them while a host origin is set. A
render call from the host origin still needs the render token, because
decision 200 rejected option C for removing Serve's render check. This
milestone names the option that selects the JSON reporter and the fields of
its lines, and it updates `docs/protocol/mokly-terminal-help.md` with the
new help text.

My calls of 2026-12-05, made when the milestone was built:

- `MOKLY_OUTPUT=json` selects the JSON reporter for Serve only, as the fourth
  [output mode rule](../docs/protocol/mokly-terminal-output.md#output-mode),
  because it follows the existing selection model.
  Not chosen: a `--json` Serve flag, because `--debug-timings` always selects
  plain mode, so the flag needs a new precedence rule or a refusal of the
  pair. Not chosen: a `--reporter` option, because plain and rich have no
  option. So the first TODO adds only `--host-origin` to the grammar.
- In the [JSON reporter](../docs/protocol/mokly-serve-host.md#json-reporter),
  stdout carries only the four JSON lines, and stderr carries the plain
  output. `failed` carries no code or message, because the plain errors on
  stderr already give them, and each failure path formats its own
  diagnostics. Hosts ignore unknown states and fields, so that later versions
  can add them.
- A `cli-invalid` failure writes no JSON line, also when it comes from an
  environment value that Mokly checks after parsing, such as `MOKLY_SIDECARS`.
  Reason: Serve refuses its options before it starts, so no Serve state
  exists, and every `cli-invalid` exit then looks the same to a host. Not
  chosen: a `failed` line for the checks after parsing only, because a host
  could not tell which `cli-invalid` exit writes one.
- Render-route preview documents get the frame probe too, because a host that
  edits props mounts the preview frame through the cross-origin adapter, which
  waits for the probe. Serve's own shell keeps its preview frames
  script-disabled, so the script stays inert there.
- Serve sends no `Access-Control-Allow-Credentials`, because Serve uses no
  cookie or HTTP authentication, a desktop host reads Serve without
  credentials, and a session host in front of Serve answers credentialed CORS
  itself. The preflight answer has no `Access-Control-Max-Age`.
- Serve reuses `inject` of `mokly-static` through a new dependency of
  `mokly-server` on `mokly-static`, so a reserved attribute fails a served
  document as it fails the static build. Not chosen: a move of the injection
  into `mokly-html`, because it moves the code and the tests of two more
  crates.
- The validity of `--host-origin` is the syntax rule of
  [the option](../docs/protocol/mokly-serve-host.md#the-option). That rule
  accepts every `hostOrigin` that the link accepts, except a `file:` origin. A
  stricter rule waits for the user, because it adds a refusal: item 340, in
  [`serve-host-origin-names-one-origin.md`](https://github.com/mokly-ai/mokly/blob/36248744fc96a25a895dd53f3e6894d093556408/plans/follow-ups/serve-host-origin-names-one-origin.md).
  It would refuse a `*` in the host, which CSP reads as a wildcard, and the
  forms that a browser never sends, such as upper case and default ports.
- `connect` reports serve as ready after the `ready` line of serve, with the
  address of its `listening` line. `PlainReport` goes, because every CLI that
  `connect` runs has `--host-origin`.

Evidence of 2026-12-05: `.context/mokly-connect/m14/` holds the failure of each
new test before its code, the 10-run counts, the gate logs, and the browser
smoke test of a host page on another origin.

- [x] Decision 210 D: Serve replaces the `--host-origin` value with its
      serialized origin, and it refuses a `*` host with `cli-invalid`. Close
      `plans/follow-ups/serve-host-origin-names-one-origin.md` with it.
      Branch: `calummoore/mokly-connect-210-d-and-211-d-df5z`.
- [x] Decision 211 D: `connect` warns when it drops a serve report line over
      1,024 bytes. Close `plans/follow-ups/serve-json-report-line-limit.md`
      with it.
      Branch: `calummoore/mokly-connect-210-d-and-211-d-df5z`.
- [x] Decisions 215 C and 216 B: move the host origin rule of
      `crates/mokly-server/src/host_origin.rs` into a crate that both
      `mokly-link` and `mokly-server` use, add the refusal of a host that
      holds `;` or `,`, and make the link check of the exchange answer
      (`crates/mokly-link/src/wire/exchange/answer.rs`) use the same rule.
      Close `plans/follow-ups/connect-link-accepts-host-origins-that-serve-refuses.md`
      and `plans/follow-ups/serve-host-origin-can-split-the-framing-policy.md`
      with it.
      Branch: `calummoore/mokly-connect-215-c-and-216-b-host-a7sa`.

      My calls of 2026-12-08:

      - The rule lives in `mokly-model`, because `mokly-link` and
        `mokly-server` already depend on it. It has no internal or cloud
        dependency, so it makes no cycle. It has `url`, and it already holds
        the field grammars of the exchange request. Not chosen: a new
        `mokly-*` crate, because it adds a manifest, a README, and gate
        entries for one type.
      - `HostOrigin` holds only a valid, serialized host origin, and `FromStr`
        is its only constructor. So the answer that a host writes and the
        answer that a machine accepts can hold only a value that Serve admits.
      - The rule checks `*` before `;` and `,`, so a host with both gets the
        `*` detail.
      - Serve keeps no parser. `HostHeaders` builds its two header values
        once from `HostOrigin`. The CLI maps the header failure, which cannot
        happen in practice, to the existing invalid detail. So each failure
        stays a `cli-invalid` before Serve listens.
      - `connect` carries the host origin as a `HostOrigin` down to the
        argument list of Serve, so no code in `connect` passes an unchecked
        value. Serve serializes the value again, so it admits the same
        origin.
      - The new `cli-invalid` detail is
        `host origin must not have ; or , in its host`. The two existing
        details stay as they were.
