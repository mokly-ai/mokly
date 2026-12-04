# Agents panel

Status: Active. On branch `calummoore/adding-agents-panel-plan-brrd`, no pull
request yet. Cal changed the direction on 2026-12-04 (decision 180). The
design and the milestones below predate it until Milestone 30 rewrites them. The pull request that completes the work deletes this plan, as
the `plans` skill says. Cal approved the plan on 2026-12-02 ("impl the
plan"). Decisions 15 and 17 are open. Decision 15 also governs the plan
`mokly-connect` and the later desktop plan. The sandbox milestones wait for
the separate plan `mokly-connect` (decision 12), which Cal approved on
2026-12-04 and which now runs in its own workspace.

Mokly Cloud has no way to change a screen from the viewer. This change adds
phase 3, "Edit", of the [product direction](../docs/product-direction.md): an
agents panel beside the cloud viewer. A member opens a session on a branch,
clicks an element on the screen, and asks an agent for a change. The agent
edits the mockup source in a session sandbox, the member sees the screens of
the session, and Publish sends the change to the branch.

One runner runs the agent in every place: a Mokly sandbox, a team's own
server, and the member's computer through desktop local mode. It is the
`agent-runner` of the public repository
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner). This plan
uses its runner, its backend library `runner-receiver`, and its gateway
library `runner-sidecar` for the cloud sessions in Mokly sandboxes. It adds
the few changes that Mokly needs to that repository. Desktop agent sessions
and own servers are later plans, listed under "Later work". The runner
already supports a stdio transport and macOS. Every runner turn needs a turn
token today, so the use of a machine's own login is decision 15.

This change does not cover comments, approvals, presence, or desktop local
mode itself. The brainstorm notes are in `.context/agents-panel/`.

Contract owners:

- The docs of `Firna-AI/agent-runner` own the runner protocol, the turn
  token, the gateway routes, and the output filter. Mokly docs link them and
  do not repeat them.
- New: `docs/protocol/cloud/agent-sessions.md`,
  `docs/protocol/cloud/agent-logins.md` and
  `docs/protocol/cloud/model-gateway.md`.
- [GitHub App](../docs/protocol/cloud/github-app.md) for the new Contents
  write permission.
- [Viewer chrome](../docs/protocol/cloud/viewer-chrome.md) for the
  Agent tab of the right panel (decision 30 C), the
  [embeddable viewer API](../docs/protocol/mokly-viewer-api.md) and
  [embeddable viewer](../docs/protocol/mokly-viewer.md) for the host tab
  that the viewer gains, and [Settings dialog](../docs/protocol/cloud/settings-dialog.md)
  for the login panes.
- [Catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md) for the
  session host of decision 2 F.
- [Billing plan gates](../docs/protocol/cloud/billing-plan-gates.md),
  [Billing](../docs/protocol/cloud/billing.md) and
  [Site pricing](../docs/protocol/cloud/site-pricing.md) for decisions 11,
  13 and 16, and a new `docs/protocol/cloud/agent-usage.md` for the pools
  and the meter.
- The separate plan `mokly-connect` owns the public link protocol, the
  `mokly connect` command, and the link listener in `mkc-api`
  (decision 12).
- [REST API](../docs/protocol/cloud/rest-api.md), the
  [architecture doc](../docs/architecture/cloud.md), and the READMEs of
  `crates/mkc-api`, `crates/mkc-db` and `packages/app`.

## Decisions

Cal answered decisions 1, 3, 4 in part, 6, 7 and 8 on 2026-11-26,
decisions 2, 5, 9 and 10 on 2026-12-02, and decisions 7 again, 11, 12, 13,
14 and 16 on 2026-12-02 in a later round, and decisions 20, 21 and 22 on
2026-12-02 after the usage sink merged. The numbers
are those of the brainstorm, so a gap in the numbers is not a missing item.

### 1. How the agent runs in every place: G

Decided 2026-11-26, Cal: **G**. One runner in a new public repository. Mokly
builds it first, from copies of the generic parts of Conductive's runner:
the agent start and the SDK helper, the event model, the saved outbox with
numbered events and resend, the output filter, and the turn credential. In a
sandbox and on an own server, the runner dials out to `mkc-api`. On the
desktop, the shell runs it as a child process. Conductive moves to it later,
as a Conductive follow-up item, so its production code takes no risk now.

Alternatives:

- **A.** Mokly's own agent loop in `mkc-api`. Not chosen: it rebuilds what
  the vendor agents do, and a desktop session would need the cloud.
- **B.** A worker in `mkc-api` drives the agent in the sandbox. Not chosen:
  cloud only, and it must add its own way to survive a deploy.
- **C.** Rivet actors. Left out: Cal chose Rust, Postgres and Kubernetes on
  2026-11-24.
- **D.** Anthropic Managed Agents. Not chosen: Claude only, beta, and the
  chat records stay at Anthropic.
- **E.** B, plus the member's own agent tool on the desktop. Not chosen: the
  desktop panel would not be the same.
- **F.** One session interface in the app, with a different host in each
  place. Not chosen: the turn rules would exist twice.
- **H.** Extract Conductive's runner first. Not chosen: Conductive pays
  first and takes the risk, and each later change needs two pull requests.

Update of 2026-12-01: the runner exists. Cal asked on 2026-12-01 to use
`Firna-AI/agent-runner`. That repository was extracted from Conductive's
runner at commit `e3a55a956` and merged on 2026-12-01. Its drivers start
`claude` and `codex` directly, with no Node helper. Conductive adopts it in
a separate change. So this plan builds no runner of its own.

### 2. How the member first sees the change as screens: F

Decided 2026-12-02, Cal: **F**. The record below keeps the options as they
were asked.

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design.
- **Category:** Code structure.
- **Location:** Milestones 3 to 5 of `plans/desktop-local-mode.md` on branch
  `calummoore/local-mode-desktop-support-3cij`.
- **Terms:**
  - **Turn publication:** a draft catalogue that the session uploads after a
    turn. It moves no branch and posts no check.
  - **Session host:** a Mokly origin that forwards a member's reads to the
    `mokly serve` of a session sandbox, after an access check.
- **Background:**
  - The cloud viewer shows only publications today.
  - Desktop local mode adds `mokly serve --host-origin`, the frame probe in
    served pages, and a `live` prop for the embeddable viewer.
  - The viewer's live reads and comparison reads send no cookie to another
    origin (`packages/viewer/src/standalone/live_source.ts:56`,
    `packages/viewer/src/shell/comparison_request.ts:58`). The cloud must
    not patch the package or replace `fetch` (`docs/protocol/cloud/viewer.md`).
    So a session host behind the private-catalogue cookie cannot serve them.
  - `mokly publish` refuses uncommitted changes (`git-uncommitted`). So a
    turn publication needs a commit and a full build after each turn.
- **Problem:** The member must see the change as screens before Publish, and
  only the members who may read the session may see them.
- **Impact if no action:** Milestone 12 has no design.
- **Root question:** How does the cloud viewer show a session's unpublished
  screens to the members who may read the session? The options check of
  2026-11-26 rewrote this question.
- **Options:**
  - **A.** A turn publication after each turn, member-only also for a public
    project. It works with older CLI versions. It is slow, works in the
    cloud only, and is thrown away later. Effort: Large.
  - **B.** Live serve through a session host with the private-catalogue
    cookie. Every place then shows screens in the same way. As written, it
    fails: the viewer's own live reads send no cookie. Effort: Large.
  - **C.** A static session catalogue. After each turn, the runner runs
    `mokly build`, and the session host serves the output. The app reads it
    like a publication. No upload and no local mode release. Each turn waits
    for a full build, and the viewer remounts on each new index. Added by
    the options check. Effort: Large.
  - **D.** A session branch. Each turn commits to a `mokly/session-…` branch,
    and the normal cloud build publishes it. No session host. Each turn
    waits minutes for a build, and each session adds a branch. Added by the
    options check. Effort: Large.
  - **E.** B, with a secret host name of 256 random bits for each reader in
    place of a cookie. `serveLiveSource` then works unchanged in every
    browser. The name is a bearer address that DNS resolvers see, and it
    changes the private access rule of `catalogue-hosting.md`. Added by the
    options check. Effort: Large.
  - **F.** B, with a credentialed transport. `@mokly/viewer` gets a
    documented credential option for its live, comparison and preview
    reads. The session host sets a partitioned cookie and answers
    credentialed CORS. The same transport also unblocks private Changes for
    publications. It needs a browser proof, and Safari before 26.2 stays
    blocked. Added by the options check. Effort: Large.
  - **G.** Serve behind the session host, read by the app at each turn end,
    which then replaces `index`. No viewer transport. The viewer remounts at
    each turn end, and props editing and Changes are unavailable. Added by
    the options check. Effort: Large.
- **Left out:**
  - Showing the result only after the commit, because it fails the goal.
  - Screens as images in the panel, because the member picks elements on the
    stage.
  - Framing the E2B port address with no Mokly hop, because a removed member
    keeps access while the sandbox lives.
- **Wider fix:** E. No read needs a credential, so every later viewer read
  works in every browser. F must route each package read through its
  transport.
- **Previous examples:** Local mode decision 1 C, which makes cloud and local
  work in the same way. `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`
  has the same cookie problem for private publications.
- **Related:** Decision 1 G gives one runner in every place, and B, E and F
  give one way to show screens in every place.
- **Recommendation:** F. It keeps live serve, which phase 3 and Cal's
  same-way rule ask for, and it adds the read path that B lacks. The plan
  first recommended B. The options check changed it to F, because B cannot
  serve the viewer's own reads behind a cookie.
- **Action:** ask the user, because A ships sooner for teams on an older CLI.

### 3. How the change reaches the branch: A

Decided 2026-11-26, Cal: **A**. The GitHub App gets Contents write.
`mkc-api` commits through the GitHub API and never forces. No write token
enters a sandbox. Not chosen: **B**, a pull request from the App for every
change. **C**, a patch download. **D**, a desktop commit by the runner,
because desktop sessions are a later plan.

### 4. On which plans a member can start a cloud session: answered by decisions 11, 13, 14 and 16

Update of 2026-12-02: Cal answered: "similar to amp, we give users so many
minutes and so much AI credits to use, but the user can provide their own
ai credentials (see conductive for the options we offer there)". So Mokly
now pays for some model use, and his earlier words "Mokly never pays for
model use" no longer hold. Every Conductive login kind stays allowed. The
pool sizes, the limit, the login order and the Free gate are open questions
of the brainstorm round of 2026-12-02, in `.context/agents-panel/`. They
come into this plan as decisions when Cal answers them. They are
decisions 11, 13, 14 and 16, and the amounts are decision 17.

Cal answered the login part on 2026-11-26: every login kind of Conductive is
allowed. A member can use a personal login, and a workspace can have a
workspace login. On a machine that the user controls, the desktop or an own
server, the runner uses the credentials configured on that machine. Mokly
never pays for model use. Cal's answer named both A, every plan, and B, Team
only, so the plan gate is still open.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/billing-plan-gates.md`
- **Background:** The plans are Free and Team. Cloud builds run on every
  plan. Mokly pays for the sandbox time of each session, as for builds.
- **Problem:** No rule says whether Free workspaces can start sessions.
  Builds and uploads also check the project capability `publishingAllowed`,
  which is false for a private project on Free.
- **Impact if no action:** Milestone 4 cannot write the session create check.
- **Root question:** Which workspaces and projects can run a session in a
  sandbox that Mokly pays for? The options check of 2026-11-26 rewrote this
  question.
- **Options:**
  - **A.** Every plan. Mokly pays the sandbox time of Free workspaces too. A
    downgraded workspace can still run sessions on private projects that
    cannot publish. Effort: Small.
  - **B.** Team only. It adds a new plan gate, a new project capability, and
    a new `plan-required` feature value. Free workspaces can still use the
    desktop or an own server in the later plans. Effort: Small.
  - **C.** Every plan, gated by `publishingAllowed`, as builds are. Public
    projects get sessions on every plan, private projects only on Team. A
    refused start uses the existing `plan-required` answer. Added by the
    options check. Effort: Small.
  - **D.** Every plan, with a monthly sandbox-time allowance for each
    workspace, larger on Team. It adds the first usage limit to billing,
    with metering, a reset rule and an exhausted state. Added by the options
    check. Effort: Large.
- **Left out:** Mokly pays for model use, because Cal ruled it out on
  2026-11-26. A metered price for sandbox time, because billing keeps one
  licensed usage type (`docs/protocol/cloud/billing.md`).
- **Wider fix:** None.
- **Previous examples:** Cloud builds run on every plan while
  `publishingAllowed` holds (`docs/protocol/cloud/cloud-builds.md:31`).
- **Recommendation:** C. It is the builds precedent: no workspace runs
  sessions where it cannot publish. The plan first recommended A. The
  options check changed it to C.
- **Action:** ask the user, because Cal's answer named both options.

### 5. Where a default-branch change goes: D

Decided 2026-12-02, Cal: **D**. The record below keeps the options as they
were asked.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/site.md:126`
- **Background:** A direct commit to the default branch skips review. Many
  teams protect that branch, and GitHub then refuses the commit. The site
  says "every change is a pull request".
- **Problem:** No rule says what Publish does on the default branch.
- **Impact if no action:** Publish fails on protected branches, or unreviewed
  changes land on the default branch.
- **Root question:** Where does Publish send a change when the session's
  branch must not take a direct commit, such as the default branch or a
  protected branch? The options check of 2026-11-26 rewrote this question.
- **Options:**
  - **A.** On the default branch, Publish opens a pull request from a new
    branch. On other branches, it commits. A protected feature branch shows
    a refusal. Effort: Medium.
  - **B.** Commit on every branch, and show the refusal of branch protection.
    Effort: Small.
  - **C.** No sessions on the default branch. Effort: Small.
  - **D.** Open a pull request on the default branch and on each branch that
    GitHub reports as protected. Commit on the other branches. Publish reads
    the branch rules first. Added by the options check. Effort: Medium.
  - **E.** On every branch, the member chooses a commit or a pull request.
    The default branch preselects the pull request. Added by the options
    check. Effort: Medium.
- **Left out:** A pull request for every change, because it is decision 3 B,
  which Cal did not choose.
- **Wider fix:** D. It still works when the protected branch has another
  name or another rule.
- **Previous examples:** None found.
- **Related:** Decision 3 A gives the App the write access for each option.
- **Recommendation:** D. It keeps the pull request on the default branch
  that the site promises, and it also handles protected feature branches.
  The plan first recommended A. The options check changed it to D.
- **Action:** ask the user, because it adds GitHub behaviour that no
  requirement covers.

### 6. Model credentials in the cloud sandbox: A

Decided 2026-11-26: **A**, as Conductive does it. Cal asked to follow
Conductive. Conductive keeps every login out of its sandboxes (its decision
120). A gateway adds the login to each model request. The sandbox holds only
a turn token, which works only on the gateway routes and only while its
turn runs. Conductive rejected a token for each session, because it also
works in later turns, and Boat's credentials proxy, because its key belongs
to a sandbox start. Not chosen: **B**, the key in the sandbox for the whole
session.

### 7. Records of desktop sessions: B

Decided 2026-11-26, Cal: **A**. The desktop shell runs the runner as a child
process. The record stays on the computer, and no sign-in is needed.

Reopened and decided 2026-12-02, Cal: **B**. The desktop shell runs the
runner as a child process over stdio, and the record stays on the computer,
with no sign-in. After a sign-in, the shell also copies the record to
Postgres. The question was reopened because decision 12 E lets every other
place use `mokly connect`. Not chosen: **A**, local records only. **C**, the
desktop runs `mokly connect` and the panel reads Postgres. This decision
governs the later desktop plan.

### 8. License of the shared runner repository: A

Decided 2026-11-26, Cal: **A**, MIT, like `futex-ai/sandbox`. Not chosen:
**B**, Apache-2.0. **C**, AGPL-3.0-only, because Conductive could use it only
with a separate grant.

### 9. A lint against untracked tasks in the sidecar: A

Decided 2026-12-02, Cal: **A**. `runner-sidecar` forbids a bare
`tokio::spawn` through Clippy. Merged in `Firna-AI/agent-runner` PR #17 as
`e26c691`. Not chosen: **B**, the rule for every crate. **C**, no lint.

### 10. A test kit for backend stores: B

Decided 2026-12-02, Cal: **B**, no conformance suite. Mokly tests its own
Postgres stores. Not chosen: **A**, a published suite. **C**, a suite and
reference stores.

### 11. How Mokly bounds the agent work that it pays for: C

Decided 2026-12-02, Cal: **C**. Each plan has a monthly pool of sandbox
minutes and Mokly credits. At zero, a Free workspace stops: no new turns on
Mokly credits and no new sandbox time until the next month. A Team workspace
goes on into paid overage at list price, up to a monthly limit that an owner
sets, billed on the next invoice through a metered Stripe price. Own logins
and own machines keep working. Not chosen: **A**, a hard stop on every plan.
**B**, a hard stop and credit packs. Left out: a count of turns, because the
cost of a turn varies about 100 times between models. Unlimited use with
fair-use rules, because nothing then bounds the cost.

### 12. Sessions on a member's own machine: E

Decided 2026-12-02, Cal: **E**. One link in every place, in its own plan,
`mokly-connect`, that comes first. `mokly connect` in the MIT CLI holds one
outbound link that carries the runner protocol and the screen requests.
Mokly's sandboxes, members' laptops and members' own cloud machines all run
it. This plan's sandbox milestones wait for that plan. Not chosen: **A**,
connect for own machines only. **B**, the same link inside this plan. **C**,
screens inside the runner's own connection. **D**, a separate plan after
this one, with Mokly's sandboxes on their own path. Left out: a third-party
tunnel, because anyone with its URL reaches serve. Mokly connecting into the
machine, because it fails behind NAT.

### 13. What each plan includes: C

Decided 2026-12-02, Cal: **C**. Free includes sandbox minutes but no Mokly
credits each month, and each new account gets one trial credit. Team
includes minutes and credits for each Editor seat, shared by the workspace.
Not chosen: **A**, credits on both plans. **B**, C without the trial credit.
**D**, Team only. The amounts are decision 17.

### 14. Own login or Mokly credits: A

Decided 2026-12-02, Cal: **A**. Each turn picks its login when it starts:
the starter's personal login, then the workspace login, then Mokly credits.
A turn keeps its login until it ends. A session goes on after the member
adds a login. Not chosen: **B**, one login for the whole session. **C**,
credits first. **D**, a login menu for each session.

### 15. Which logins a session uses: D

Decided 2026-12-04, Cal: **D**, for v1, where only Mokly sandboxes run.
Mokly's gateway carries Mokly credits, API keys and stored subscriptions.
The machine logins of members' own machines wait for the later plan. Not
chosen: **E**, no stored subscription until Anthropic confirms Mokly in
writing. The item as asked follows.

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design.
- **Category:** Security.
- **Location:** Decision 4, the "Logins" design section, and Milestones 6
  and 16 of this plan. `agent-runner` `docs/credential-sidecar.md`.
- **Terms:**
  - **Local sidecar:** `agent-runner-sidecar` on a member's own machine. It
    holds that machine's logins, and Mokly never sees them.
  - **Cloud gateway:** the `runner-sidecar` routes in `mkc-api`. It holds
    the logins that members store in Mokly, and Mokly's own API keys.
  - **Machine login:** the login that `claude` or `codex` already holds on a
    member's own machine.
- **Background:**
  - The gateway can carry a member's own Claude subscription token or
    ChatGPT sign-in, not only API keys. Conductive does this today.
  - Anthropic's terms forbid a third-party product to offer claude.ai login
    without approval. Conductive records Anthropic's permission for "the
    operator" to carry `claude setup-token` tokens through its gateway,
    confirmed on 9 November 2026 (Conductive
    `docs/protocol/tokens-and-secrets.md`). Mokly's provider is Calum Moore
    Consulting Limited (`docs/protocol/cloud/site-legal.md`). No record says
    whether the permission covers Mokly.
  - `runner-sidecar` refreshes a Claude grant with Claude Code's OAuth
    client ID and needs a refresh token. A `claude setup-token` token has no
    refresh token.
  - OpenAI confirmed API keys through Conductive's gateway, not ChatGPT
    sign-ins.
  - A local sidecar must run as another user, in another container, or on
    another host. On a laptop it would run as the member's own user, so it
    adds no protection. Its copied grant also competes with the member's own
    agent program for refresh, which Conductive rejected.
  - A workspace login can never be a subscription. Mokly credits always go
    through the cloud gateway, because Mokly's keys never leave Mokly.
- **Problem:** Decision 4 said that a machine that the user controls uses
  its own credentials. Decision 12 E puts Mokly's sandboxes and members'
  machines on one link, and no rule says which logins each one uses.
- **Impact if no action:** `mokly connect` cannot start a turn on a member's
  machine, and a personal subscription may ship without its vendor's
  permission.
- **Root question:** How does each kind of machine get a model login, with
  no login passing through a party that its vendor or its owner did not
  allow? The options check of 2026-12-02 rewrote this question.
- **Options:**
  - **A.** Mokly sandboxes use the cloud gateway. Members' machines use only
    a local sidecar with that machine's logins, so Mokly credits never reach
    them. Effort: Medium.
  - **B.** The cloud gateway everywhere. Mokly credits and every stored
    login, a personal subscription included, work on every machine. A
    member's subscription then passes through Mokly also on the member's
    own machine. Effort: Small.
  - **C.** The cloud gateway everywhere, plus a local sidecar on a member's
    machine as a choice. `mokly connect` then signs the turn token for a
    local login. Effort: Medium.
  - **D.** The cloud gateway carries stored logins and Mokly credits on
    every machine. A member's own machine can also use its machine login,
    with no sidecar and no turn token. `agent-runner` gains an opt-in turn
    with no turn token, behind a runner setting that a Mokly sandbox never
    sets. On that machine, the machine login comes before the order of
    decision 14. It changes agent-runner's security boundary for both
    agents. On a machine that several members share, the machine login must
    not be a subscription. Added by the options check. Effort: Large.
  - **E.** D, but the cloud gateway carries a subscription only after its
    vendor confirms Mokly in writing. `agent-logins.md` lists each login
    kind that the cloud gateway accepts, with the vendor's recorded
    permission. Until then, Mokly's sandboxes accept API keys, own endpoints
    and Mokly credits, and a subscription works only as a machine login. It
    narrows decision 4 for cloud sessions, and Milestones 6 and 16 lose the
    Claude subscription and the ChatGPT sign-in until a vendor confirms.
    Added by the options check. Effort: Large, of which this plan's part is
    Small.
- **Left out:**
  - A login menu for each session, because decision 14 did not choose one.
  - Mokly credits through a local sidecar or a machine login, because
    Mokly's keys never leave Mokly.
- **Wider fix:** E. A login kind reaches the cloud gateway only with its
  vendor's recorded permission, so a changed term changes one row.
- **Previous examples:** Conductive's personal logins and its gateway. The
  first version of this plan named the machine's own credentials as a
  runner mode, before commit `57d2959b2` replaced it with a local sidecar.
- **Related:** Decision 14 sets the order of the logins. Decision 12 E sets
  the link. The desktop of decision 7 B follows the laptop rule. Under D and
  E, the machine's own programs of `mokly-connect` decision 18 D read the
  machine login.
- **Recommendation:** D, or E if Anthropic's permission does not cover
  Mokly. D uses the login that the agent program already holds on a
  member's machine, with no copied grant and no signing key. The plan first
  recommended C. The options check changed it to D, and named E as the wider
  fix.
- **Action:** ask the user, because it decides where members' subscriptions
  live, and only the owner can say whether Anthropic's permission covers
  Mokly.

### 20. Price inputs beyond token counts: E

Decided 2026-12-02, Cal: **E**. A usage record also carries the provider's
raw `usage` object, capped, merged across the Claude events, plus typed
reads of the Codex service tier and the Codex web search count. So web
searches, fast mode, US-only inference, extra model calls and the split
Codex cache writes can be priced. Not chosen: **A**, token counts only.
**B**, two typed fields. **C**, the raw object only. **D**, a typed field
for each input known today. Built in Milestone 21.

### 21. Usage of an answer that the agent cuts short: C

Decided 2026-12-02, Cal: **C**. When a usage sink is set, the gateway reads
a cut answer to its end after the agent leaves, drops the bytes, and reports
the final usage. A Claude Stop then costs the rest of the answer. This
changes the cancel rule of agent-runner's `docs/credential-sidecar.md`, for
a gateway with a sink only. Not chosen: **A**, accept the undercount. **B**,
read on for a short time. **D**, the request size as a basis for an
estimate. **E**, a gateway task for each metered request. Built in
Milestone 21.

### 22. Login details in the gateway's logs: A

Decided 2026-12-02, Cal: **A**. One log helper with fixed text and no
values, and a Clippy ban on the raw `tracing` macros in `runner-sidecar`.
Not chosen: **B**, a capture test for each warning. **C**, a check in every
gateway test. Built in Milestone 21.

### 30. Where the panel sits on desktop: C

Decided 2026-12-02, Cal: **C**, in his words "can we just make the agent a
tab in the normal inspect window?". The agents panel becomes a tab of the
viewer's right panel, beside Inspect and Changes, in place of the
`sidePanel` slot. The canvas then keeps its room, and Inspect and the agent
never show at once. Not chosen: **A**, keep the 360px side panel and zoom in
to pick. **B**, the viewer closes its right panel while a host side panel
is open. **D**, a host side panel collapses the catalogue.

### 70. A click on a frame while the Agent tab shows: B

Decided 2026-12-03, Cal: **B**. While a host tab is current, a click on a
frame selects the element, as in Inspect, and the host tab stays current.
Inspect shows the selection when the reader opens it. Not chosen: **A**,
select nothing, as in Changes. **C**, select and switch to Inspect. **D**,
the host tab option chooses the rule.

### 71. Click-to-reference in the first plan: removed for now

Decided 2026-12-03, Cal, in his words: "don't worry about the picking for
now with the agent, as we probably need to wait for [frame html elements]
for that - so just remove that functionality for now". The agents panel
has no Pick control, no element chip, and no picked element in a message in
this plan. Click-to-reference comes later, after the element inspection work
of the workspace "frame html elements" (branch
`calummoore/json-data-views-mm0d`), and is listed under "Later work". The
question that item 71 asked, how the frame marks a picked element, goes with
it. Its options were: **A**, a highlight through `highlightInstance`. **B**,
no mark. **C**, a pick ends as a real selection.

### 72. The Agent control while its tab shows: B

Decided 2026-12-03, Cal, in his words: "right panel should always be
visible". The Agent control only opens: it selects the Agent tab and never
hides the right panel. On a phone it opens the right panel's sheet on the
Agent tab, and the sheet keeps its own close control. Not chosen: **A**, a
toggle that goes back to the earlier tab. **C**, a toggle on a phone only.
My call of 2026-12-03: the control reports `aria-pressed` true while the
Agent tab shows, in place of `aria-expanded`, because it no longer expands
or collapses anything.

### 74. A flow from Agent to the reply: B

Decided 2026-12-03, Cal: **B**. The catalogue gains the flow
`flows/product-agent`, which goes from the ready viewer through the Agent
control to a finished turn. Since decision 71, it has no pick step. Not
chosen: **A**, no flow.

### 16. Private projects on Free: B

Decided 2026-12-02, Cal: **B**. A private project of a Free workspace cannot
start a session. The start answers `plan-required`, as builds are refused.
Not chosen: **A**, sessions from the Free pool.

### 17. The amounts of each pool: A

Decided 2026-12-03, Cal: **A**, in his words "you set them based on amp". My
amounts of 2026-12-03, from Amp's pricing pages (read on 2026-12-03) and
E2B's prices:

| Pool                       | Free workspace                   | Team workspace                                                               |
| -------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| Session minutes each month | 300 for the workspace            | 1,200 for each Editor seat, shared                                           |
| Mokly credits each month   | None                             | 8 US dollars for each Editor seat, shared                                    |
| Trial credit               | 5 US dollars, once for each user | None                                                                         |
| Overage                    | None                             | Credits at list price, minutes at 0.3 US cents each, up to the owner's limit |

Reasons:

- Amp's $20 paid tier includes agent credits and machine minutes. Paid
  credits cost the provider's list price with no markup, included usage
  does not roll over, and machines bill by the minute while they run. Amp's
  free tier includes no credits. Mokly copies each of these rules.
- A session sandbox of 2 vCPUs and 4 GiB costs about 17 US cents an hour on
  E2B, so a minute costs about 0.3 US cents. Amp's matching machine size,
  `a1.small`, costs the same, 0.17 US dollars an hour. The overage price is
  that cost.
- A Team seat costs 20 US dollars. Its pool costs Mokly at most about 11.40
  US dollars: 8 dollars of credits and about 3.40 dollars of minutes.
- The Free pool costs Mokly at most about 0.85 US dollars a month, and the
  trial credit 5 dollars once for each user.

Not chosen: **B**, amounts from Milestone 17's measurement. **C**, a budget
from unit costs that Cal sets. **D**, a measurement now. Milestone 17 still
checks how many typical sessions each pool buys.

### 31. When a session ends: C

Decided 2026-12-03, Cal: **C**, with an end after 30 minutes of inactivity.
The starter can end a session from the panel, and an owner or admin can end
any session. A session also ends after 30 minutes with no turn and no member
in its panel. Only running sessions count toward the limit of two. Not
chosen: **A**, ends by hand only. **B**, ends by time only. My call of
2026-12-03: an ended session keeps its stored change, so Publish still works
from the stored file reports (decision 33 A). Reason: an end must not lose
the member's work.

### 32. Updating a session onto a moved branch: A

Decided 2026-12-03, Cal: **A**. Update session runs as a turn: the agent
moves the change onto the new head and resolves each overlap. Not chosen:
**B**, refuse on an overlap and offer a pull request. **C**, never update.

### 33. Publish after a Free pool's minutes run out: A

Decided 2026-12-03, Cal: **A**. Publish needs no sandbox. `mkc-api` commits
from the stored file reports, so the reports hold whole files. Not chosen:
**B**, resume the sandbox for the commit. **C**, wait for the reset.

### 41. The Stripe objects of the overage: A

Decided 2026-12-03, Cal: **A**. One metered price on the Team product, priced
per US cent, with one Stripe meter that the catalogue sync owns. The API
reports the overage in cents. When the price fails its startup check,
overage stops, and Team workspaces stop at their pool. Not chosen: **B**, two
prices. **C**, a meter made by hand.

### 42. A cap on the length of a turn: B, 2 hours

Decided 2026-12-03, Cal: **B**, with 2 hours in place of 60 minutes. Mokly
stops a turn after 2 hours, and the panel says why. The turn token expires a
little after the cap. Not chosen: **A**, no cap.

### 44. When credits count as low: A

Decided 2026-12-03, Cal: **A**. The panel warns when a tenth or less of the
month's Mokly credits is left. Not chosen: **B**, 5 US dollars. **C**, three
typical turns.

### 45. A downgrade in mid-month: A

Decided 2026-12-03, Cal: **A**, because a downgrade already takes effect at
the end of the paid period: a cancelled Team subscription stays live until
its period ends (`docs/protocol/cloud/billing-plan-gates.md:44`). So the
workspace keeps its Team pool for the time that it paid for. From the end of
the period, the Free pool applies, the minutes already used in that calendar
month count against it, and overage stops. Not chosen: **B**, the Team pool
until the calendar month ends.

### 49. The reasons for decisions 13 and 14

Cal chose **A** on 2026-12-03, asked for my reasons on 2026-12-04, and
confirmed them the same day (**A**). The reasons:

- 13 C: a new user can try the agent at once, with no key and no payment.
  Free has no monthly credits, so accounts made only to collect credits get
  one trial credit. Team seats pay for the monthly credits, so the cost
  grows with revenue, as Amp's plans do.
- 14 A: Mokly pays for model use only when nobody has a login, which keeps
  its cost low, as Amp does. A member who already pays for Claude uses that
  login first. Each turn picks again, so a session goes on after an empty
  pool once a login is added.

### 50. Which answers the gateway reads to the end: B

Decided 2026-12-03, Cal: **B**. The usage sink names the logins that it
meters, and the gateway reads a cut answer to its end only for those:
Mokly's own keys. Other logins cancel at once. Not chosen: **A**, read to the
end on every login. **C**, two gateways.

### 61. An owner's way from a spent limit: B

Decided 2026-12-03, Cal: **B**. When the pool and the overage limit are
spent, owners also get Open billing, which opens Billing at the pool.
Everyone else keeps Connect Claude. Not chosen: **A**, Connect Claude only.
**C**, B and a line for everyone else.

### 90. The site's click-to-reference: A

Decided 2026-12-03, Cal: **A**. The site keeps its drawings of
click-to-reference under its ahead mark. Not chosen: **B**, remove them.

### 100. The Agent tab's state on a screen change: A

Decided 2026-12-03, Cal: **A**. The viewer keeps its behaviour, and the host
keeps the tab's state, such as a draft and the log's position, in its own
app. Not chosen: **B**, the viewer keeps the content mounted.

### 150. The reason code of a full limit: D

Asked 2026-12-03 for three refusals. Decision 180 and 175 C left only the
limit: no fork branch can occur, and no session ends. Decided 2026-12-04,
Cal: **D**. A start past the limit gets `agent-sandbox-limit`,
`failed-precondition` 400. Each row of its data is the branch's session
summary that the read routes give, only for the branches that the caller
can read, taken in the transaction that counted them. Not chosen: **A**,
names only. **C**, one `agent-refused` code with a cause.

### 151. A lost branch sandbox: A

Decided 2026-12-04, Cal: **A**. A lost sandbox frees its place at once. The
next message starts a new sandbox from the branch as pushed, and the log
says that unpushed edits were lost. Not chosen: **B**, a Restart control.
**C**, an automatic restart.

### 152. A project that Mokly cannot push to: A

Decided 2026-12-04, Cal: **A**. A project with no linked repository, or no
Mokly app on it, shows no + beside the branch selector and no Agent tab, as
for a member without GitHub. Not chosen: **B**, the dialog names what is
missing. **C**, a refusal with a new code.

### 153. A start on a closed pull request: closed

Closed 2026-12-04 by decision 180: a session no longer starts on the
publication on screen. A new branch starts from any branch in the New
branch dialog.

### 154. Freeing a place at the limit: B

Decided 2026-12-04, Cal: **B**. The limit of two counts unpaused branch
sandboxes. A start past the limit pauses the sandbox that has been idle
longest. Only when both run a turn does the start get the refusal of 150 D.
Not chosen: **A**, paused sandboxes count, with Stop sandbox in the notice.
**C**, no limit in v1.

### 158. The rule for a message's text: B

Decided 2026-12-04, Cal: **B**. The send route refuses blank text, and the
shared 16 KiB body limit is its only size rule. `agent-sessions.md` states
both. Not chosen: **A**, accept blank text. **C**, keep the 16,000-character
limit too. **D**, a larger body limit for the route.

### 180. The v1 direction: Conductive's model

Decided 2026-12-04, Cal, in his words, shortened:

- "the connect should be able to provide the serve, so its a live updating
  as changes are made by the agent (i.e. it doesn't need a specific
  publish)". The session's sandbox runs `mokly connect`, which serves the
  live screens over the link. No Publish button.
- "that agent in the sandbox needs an mcp (like conductive)".
- "user should be able to click a + button somewhere, and they can create a
  new branch off main (very similar to how conductive does it) - or they can
  pick another github branch from the selector and start a new branch from
  that".
- "for v1, lets only support using our own cloud sandboxes (which will use
  connect - which will function like serve over the remote) later we will
  enable support for running locally, and running connect yourself".
- "we can just support claude for now if it will be quicker (but openai will
  be available shortly)".
- "take more cues from conductive ... sandbox - it loads in the repo, has gh,
  has the mcp, has the runner, has the coding agent".
- "lets use the top bar to show the different sessions with tabs and
  closeable (like conductive)".
- "when you start a new branch, it will first not load the sandbox, only when
  you send the first message will it switch to live mode".

What it changes:

- Each session has its own new branch, made from the branch that the member
  picks, main by default. A session no longer starts on the branch of the
  publication on screen.
- The agent commits and pushes with `git` and `gh`, as in Conductive. This
  replaces decision 3 A, Publish through the App, and with it decisions 32 A
  and 33 A, the Publish states, and Milestones 14 and 15.
- Only Mokly sandboxes in v1. Desktop sessions, own machines and own
  `mokly connect` runs move to "Later work", and with them the machine part
  of decision 15 and item 172.
- Claude only in v1. Milestone 16, Codex, moves to "Later work".
- Sessions show as closeable tabs inside the Agent tab, with + and the
  session history at the row's end, as Conductive's tab row does. Cal
  corrected a top-bar draft on 2026-12-04: "I meant inside the agent tab".
- Cal, 2026-12-04, later: a + joined to the branch selector in the bar
  opens a New branch dialog, as Conductive's New workspace dialog does, in
  dialog form only. It starts from the shown branch or from main. Without
  a connected GitHub account there is no + and no Agent tab. The bar loses
  its Agent control. The screens keep Mokly's own colours, fonts and
  capitalisation, and take Conductive's layout, positions and icons.
- The first message of the New branch dialog makes the branch and starts
  its sandbox. The stage keeps the screens of the start branch until serve
  is ready, then shows the live screens.

My design calls of 2026-12-04, from Conductive (`Firna-AI/conductive`,
`docs/protocol/start-from-a-branch.md`, `tab-row.md` and the New workspace
mockups):

- A branch that Mokly made works as a Conductive workspace: one sandbox for
  the branch, and any number of sessions on it as tabs. The + of the tab row
  starts another session on the same branch and sandbox. The limit of two
  counts running branch sandboxes.
- The branch selector switches the shown branch. A branch with a running
  sandbox shows its live screens, and any other branch its newest
  publication. The Agent tab shows the sessions of the shown branch. So
  "Start from" exists only in the New branch dialog.
- The new branch is named with the member's GitHub login and a city with a
  random suffix, such as `calummoore/lisbon-7k2q`, as Conductive's decision
  53 does. A small model names each session tab from its first message.
- The dialog's top row holds the branch control, "→ new branch {name}", and
  the project. Its Start from list puts the shown branch first, then the
  default branch, then the rest by their last change.
- A line above the conversation gives the start branch and the commit count.
- The right panel grows from 312px to 440px while the Agent tab shows.

Drafts of these screens are in `.context/agents-panel/walkthrough/v3/`.
Items 174 to 177 ask what the direction leaves open.

### 176. The agent's MCP server: A

Decided 2026-12-04, Cal: **A**. The sandbox's Mokly MCP server lists the
catalogue's entries, renders a screen to a picture, and reads serve's build
errors, so that Claude checks its work before it ends a turn. Not chosen:
**B**, A with session calls. **C**, no MCP server in v1.

### 177. A branch's pull request: B

Decided 2026-12-04, Cal: **B**. The branch line of the Agent tab has **Open
pull request**, as Conductive's GitHub banner has, and then links to the
pull request. Not chosen: **A**, Claude opens it when asked. **C**, a draft
pull request after the first push.

### 174. When commits reach GitHub: C

Decided 2026-12-04, Cal, in his words: "lets not tell claude when to push or
not, so it uses its default". The base prompt says nothing about commits or
pushes, so Claude commits and pushes when the member asks, or by its own
default. The live screens never wait for a push, because `mokly connect`
serves the sandbox's files. Accepted cost: under 151 A a lost sandbox loses
the work since the last push, and Open pull request (177 B) carries only the
pushed commits. Not chosen: **A**, push at the end of each turn. **B**,
commit each turn and push on Open pull request.

### 175. Closing a session tab: C

Decided 2026-12-04, Cal: **C**. The × of a session tab only hides the tab.
The session keeps its log and its place on the branch, and the session
history of the tab row shows it again. The branch's sandbox is not touched,
and it pauses when idle. Not chosen: **A**, move the session to the history
as Conductive does, with a question while a turn runs. **B**, end the session
for good.

### Decisions in Firna-AI/agent-runner

Cal answered these items of the agent-runner reviews on 2026-12-03. Milestone
27 builds them.

- **23 C:** carry the Codex `response.tool_usage` object as a second raw
  object of the usage record, with the cap and merge rules of decision 20 E.
- **24 B:** ban `Handle::spawn` and `Handle::spawn_blocking` in the
  `runner-sidecar` Clippy file, beside the spawn ban of decision 9 A.
- **25 A:** `docs/model-usage.md` says that an answer whose body fails after
  its final usage is partial, as the code does.
- **26 B:** a test-only way to build the gateway with the file stores and a
  recording sink, so that the metering tests run real store code.
- **50 B:** as above.

## Design

Each item is my call of 2026-11-26 unless it names a decision.

**The shared runner**

The facts below come from the docs of `Firna-AI/agent-runner` at commit
`3f59cd0`. The calls are mine, of 2026-12-01.

- Mokly pins `runner-receiver` and `runner-sidecar` as Git dependencies at
  one commit, as it pins `futex-ai/sandbox`. Mokly's CI fetches only public
  dependencies, and the repository is public.
- The interface is the runner protocol, version 1. A backend uses
  `runner-receiver`, which needs only the protocol and the transport.
  `mkc-api` implements its `Acceptance` policy and its `RunnerStore` trait
  over Postgres, with one transaction for each receipt.
- The runner dials out (decision 1). Since decision 12 E, it runs inside
  `mokly connect`, and the link carries its protocol. The link token of
  `mokly-connect` proves the machine, so the `Acceptance` policy is bound to
  the link and takes no runner bearer token. The desktop uses the stdio transport of the same protocol
  (decision 7 B).
- The runner saves each event before it sends it, and sends it again until
  the receiver confirms it. So a deploy of `mkc-api` loses no event, and
  each turn gets exactly one end.
- `mkc-api` reaches every runner through the link listener of the plan
  `mokly-connect` (decision 12 E). That listener hands the runner stream to
  `runner-receiver`. This plan builds no listener of its own.
- Each turn command carries a turn credential: the gateway URL and a turn
  token that `mkc-api` signs with an Ed25519 key through
  `runner_sidecar::token::sign`. The runner revokes the token at turn end
  (decision 6).
- `mkc-api` serves the gateway by embedding the `runner-sidecar` router,
  on its own Kubernetes Service with a long timeout. Reason: decision 6
  puts the gateway in `mkc-api`, and the sidecar docs allow a backend to
  serve the same gateway and also check that the turn still runs.
- The sidecar library loads its logins and its revocation list from files.
  Mokly keeps many logins in Postgres and runs several replicas. So
  `runner-sidecar` gains a login store trait and a revocation store trait,
  and `mkc-api` implements both over Postgres. The stock file stores stay
  the default. Reason: one gateway implementation serves every place.
- The cloud turn credential sets no `gitCredentialUrl`, so no GitHub token
  reaches the sandbox (decision 3). `mkc-api` clones the branch with a
  Contents-read token before the runner starts, as builds do.
- The session template pins the Mokly CLI that runs `mokly connect`, and
  the `claude` and `codex` versions. The runner inside `mokly connect` has
  `update.enabled = false`. Reason: a template rebuild then changes every
  version at once, as the build template does. Changed on 2026-12-02 by
  decision 12 E. Before, the template built `agent-runner` itself.
- Secret runs, backend tools, org skills and `skills.enabled` stay off in
  the first plan. Reason: a source edit needs none of them.
- `mokly connect` starts serve itself and knows its port, so the runner's
  port report stays off. Changed on 2026-12-02 by decision 12 E.
- The panel shows the runner's file reports: the Git changes and a diff for
  each changed file. Mokly stores no diff of its own.
- A subagent shows as a read-only child thread under its session, as the
  runner reports it.

**Cloud sessions**

- A session belongs to one project, one branch, and the member who starts
  it. It starts at the commit of the publication on screen, so that the
  screens and the source match.
- Only the starter sends messages and publishes. Other members with access
  can read the session.
- Owners, admins and members start sessions. Reviewers cannot, because they
  are read-only.
- A session is one runner thread in one sandbox. A message during a turn
  steers the running turn, and Stop interrupts it, as the runner supports.
  A workspace runs at most two running sessions, so sandbox cost stays
  bounded (decision 31 C).
- Each session has one E2B sandbox with an interactive lifetime, because E2B
  caps a running sandbox at 3,600 seconds. It stays running while a turn
  runs or a member has the session open, because the session screens need
  it. It pauses after 10 minutes with neither, and resumes on the next open
  or message. It ends after 30 minutes with neither (decision 31 C).
- A turn stops after 2 hours (decision 42 B).
- A deployment setting caps the running session sandboxes of each `mkc-api`
  process, as `MKC_BUILDS_PER_PROCESS` does for builds.
- A session cannot start on the branch of a fork pull request, because the
  App cannot write there. The panel says why.
- The link token of `mokly-connect` proves the machine. It is not a model
  credential. Each turn brings its own turn token (decision 6).
- A member's exchange in `mokly connect` starts a session for that link.
  Sessions on a member's own machine have no Publish at first, because the
  checkout has its own Git (`mokly-connect` design call D15).
- `mkc-api` stores sessions and messages in Postgres, and the receiver's
  receipts, cursor and state through its `RunnerStore`. A trigger sends
  `agent-session` and `agent-event` notices through
  `mkc_live_notice`, and the panel reads the rows through REST. This follows
  Cal's decision of 2026-11-24.
- The runner owns the running turn. Any `mkc-api` replica can take its link,
  so no replica holds a lease on a turn.
- A reconciler in `mkc-api` destroys each session sandbox that has no live
  session, like the build sandbox reconciliation.
- Claude comes first. Codex follows in this plan. The runner and the
  gateway already support both.
- The agent's web tools stay off, because the task is a source edit.

My calls of 2026-12-03, for Milestone 4:

- `mkc-db` gains `agent_sessions`, `agent_session_messages` and
  `agent_session_events`. A session row holds the project, the branch, the
  start commit, the start publication, the agent, the starter, the end time,
  the end cause, the member who ended it, and a nullable unique runner ID
  that Milestone 10 binds. Reason: these are the facts that the routes and
  the panel's notices read.
- `agent_session_events` is the panel's log, numbered from 1 for each session
  with no gap. This milestone writes the `message`, `stop` and `end` events.
  Milestone 11 adds the runner's events. Reason: one sequence lets the panel
  read the whole log in order after any notice, as `agent-sessions.md`
  requires.
- The receiver's records are `agent_runner_states`, the JSON `RunnerState`
  of each runner, and `agent_runner_receipts`, one row for each receipt by
  runner, stream and event number. Each store call locks the runner's state
  row in one transaction. Reason: `runner-receiver` scopes every call to a
  runner and ships `RunnerState` for this use. The map from receipts to
  session events is Milestone 11's work, because the receipts are the durable
  source for that processing.
- Send a message stores the message and its `message` event. It reaches no
  runner before Milestone 11. Stop adds a `stop` event when the session has
  not ended and a message came after the last stop, and else changes
  nothing. Milestone 11 sends the
  runner's commands from these events. Reason: the events are a durable
  record that any replica can act on, and the log can then say "You stopped
  this turn".
- End session sets the end time, the cause `member` and the member, and adds
  an `end` event. An End of an ended session answers the session unchanged.
  Reason: a second press must not fail or add a second end.
- The 30-minute end waits for a worker in Milestone 9, because it needs the
  turn ends of Milestone 11 and the panel presence of Milestone 13. The cause
  `inactive` exists in the schema from Milestone 4.
- A start names a ready publication of the project with a head commit. An
  absent publication, or one of another project, gets `not-found`, as every
  other body ID does. A publication that is not ready, or has no branch or
  head commit, gets `validation-failed`. Changed on 2026-12-03 by review
  finding 155. The branch is the publication's
  stored branch, as `agent-sessions.md` requires, also when its pull request
  now names another head branch. Changed on 2026-12-03 by review finding 164.
  The start accepts `claude`
  and `codex`, because `agent-sessions.md` lets the start choose. Milestone 16
  adds the Codex logins and the panel's choice.
- The start reads the plan and counts the running sessions in one
  transaction that locks the workspace row. Reason: two starts at once must
  not both pass the limit, and a plan change must not race the start, as
  `billing-plan-gates.md` requires.
- The start checks, in order: sign-in, CSRF, the body, member access, the
  role, the publication, the Free rule, the fork, and last the limit.
  Reason: an end of a session cures only the limit, so the reader first
  hears each refusal that an end does not cure.
- The list of a branch returns every session of that branch, newest first,
  with its end fields. Reason: the answer to item 120 then changes only the
  panel.

**Logins (decision 4)**

- A personal login is a Claude subscription token, a ChatGPT sign-in through
  device code, an API key, or an own endpoint. It lives in the You section of
  settings.
- A workspace login is an API key or an own endpoint. An admin sets it in the
  Workspace section. A subscription cannot be a workspace login, because the
  vendors' consumer terms forbid sharing an account. Conductive has the same
  rule.
- Each turn picks its login when it starts: the starter's personal login,
  then the workspace login, then Mokly credits (decision 14). A turn keeps
  its login until it ends.
- Mokly's own API keys are hidden logins of the gateway. They are API keys,
  never subscriptions.
- Logins are stored encrypted and never reach a sandbox.
- My calls of 2026-12-02, from the mockups: two panes hold the logins, both
  titled Agents, one in the You section and one in the Workspace section.
  Each lists Claude and Codex with the kind of its login and a row menu with
  Replace and Remove, or with Connect. Connect opens a modal with a switch of
  the kinds that the pane offers, as Conductive's Connect form does. The
  settings rail names each group by its section, so that assistive
  technology tells the two Agents links apart.

**Usage (decisions 11, 13 and 17)**

My calls of 2026-12-02, from the brainstorm of that day:

- A Mokly credit is US dollars at the provider's list price, with no markup.
- The gateway meters each answer on Mokly credits from the provider's usage
  numbers in that answer. It keeps nothing else. `runner-sidecar` gains a
  usage sink for this, on the gateway's task tracker, because its settings
  have no hook for answers today (Milestone 18).
- The runner reports no usage, because the agent's code can reach the
  runner.
- When a pool and its overage limit are spent, the revocation store refuses
  the next request, and `mkc-api` stops the turn with its own reason.
- Every model and fast mode costs its list price. A model with no known
  price costs the highest price of its agent.
- Minutes come from `mkc-api`'s records of running Mokly sandboxes, per
  second. Paused time, builds, and members' own machines use no minutes.
- A Team pool resets at the start of each billing period, and a Free pool
  on the first of each calendar month at midnight UTC. Neither rolls over.
  A Team pool grows when an Editor seat is added and does not shrink within
  the period. A trialing workspace gets the Team pool. My call of
  2026-12-03, which replaces the calendar month for Team: a Team workspace
  gets the pool of each period that it paid for, as Amp's paid tiers do,
  and decision 45 A then needs no split month.
- The overage limit of a Team workspace starts at zero until an owner sets
  it. Reason: no workspace pays overage that nobody chose.
- The trial credit of decision 13 belongs to the user, not to a workspace.
  It pays for that user's turns in any Free workspace, and it is spent
  once. Reason: every Free workspace would otherwise grant it again.
- Mokly counts no use of own logins.
- Owners and admins see the pool and the overage in Billing. The panel shows
  a notice when credits are in use, low, or spent. Mokly sends no usage
  email.
- A monthly runbook compares the usage ledger with the providers' reports,
  because a stream that ends early can lose its last usage numbers.

My calls of 2026-12-02, from the mockups of Milestone 1:

- The screens call the sandbox minutes of a pool "session minutes".
  Reason: "sandbox" is an internal noun, which stays out of primary copy.
- While a turn runs on Mokly credits, one line over the composer says what
  is left this month. Low credits and overage take the warning ink, and on
  Free the line names the member's own trial credit. A notice takes the
  composer's place when no login can run the next turn, or when a Free
  workspace's minutes are spent.
- Billing shows the pool under the plan in every Billing drawing: the
  session minutes, the Mokly credits and the overage of the month, the reset
  day, and the owner's overage limit field. An admin reads the limit as a
  fact. The pool comes with the billing read, so the pane's waits draw it
  as bars.
- Save limit's write follows the other settings saves. While it runs, the
  control reads Saving…, screen readers hear "Saving the overage limit…", and
  the field keeps the typed limit and waits disabled. A refusal while Mokly
  is busy draws the registered write-failure fragment, with Try again.
- The pricing page states the pools in an Agents group of its comparison
  table, and its plan frames stay as they are.
- `docs/mockups/src/fixtures/agent-usage.ts` holds the placeholder amounts
  of decision 17 in one object, `poolAmounts`. The pricing page's test copy
  repeats them as literals.

My calls of 2026-12-02, from the mockups of Milestone 23:

- When a Team workspace's Mokly credits and overage limit are both spent,
  and no login of the member's own or of the workspace's can run the next
  turn, the panel shows the no-login notice of Agent logins. Its line says
  "This workspace reached its overage limit for {month}.". Reason: the line
  names the spent Mokly credits, as "Your trial credit is used." does on
  Free. The session keeps its sandbox and its change, so Publish stays.
- At the limit, Billing's Overage fact reads "{spent} of your {limit}
  limit", the words of the panel's overage line, and the owner's limit field
  stays the way to raise it.
- When a Free workspace's minutes are spent, a starter who is not an owner
  gets the same notice with no Upgrade to Team. Its line adds "Ask an owner
  to upgrade to Team.", as Billing's plan-gated states tell everyone who is
  not an owner. `credits/spent` is a screen with this variant, as `plan` and
  `plan/reader` are.
- A member or a reviewer reads the workspace Agents pane with the same rows
  and no row menu or Connect, as the GitHub accounts pane is drawn for a
  member. The drawing keeps the full settings rail, as every member drawing
  does.

**Connected machines (decision 12)**

- The plan `mokly-connect` builds the link. Mokly's sandboxes run
  `mokly connect` like any other machine, so this plan builds no separate
  runner listener and no sandbox port path.
- The session host reaches each session's serve through the link. The link
  forwards only to the serve that `mokly connect` started, on loopback.
- The session host runs on the catalogue domain, because the screens are
  user content. It reaches serve through the internal screen route of
  `mokly-connect` Milestone 9. My call of 2026-12-02, from that plan.
- Commands reach the replica that holds a link through a Postgres notice.
  My call of 2026-12-02, from the recommendation of `mokly-connect`.

**Panel and publish**

- The panel is a tab of the viewer's right panel, after Inspect and
  Changes (decision 30 C). An agent control in the bar opens the right panel
  on that tab. Its parts live in `@mokly/ui` and take props and callbacks.
- My calls of 2026-12-02 for decision 30 C: `@mokly/viewer` gains one host
  tab option for its right panel: a host gives an ID, a label, an icon and
  the content, and the compact dock lists the tab beside Inspect and
  Changes. The host can select the tab and hears when the reader changes
  tabs, so that the Agent control opens it. The option names no cloud, so
  Mokly still never depends on the cloud. The `sidePanel` slot stays for
  other hosts.
- No click-to-reference in this plan (decision 71). It comes later, as
  "Later work" says.
- Publish commits as the App's bot and names the member in the commit. When
  the branch moved, Publish refuses, and the panel offers to update the
  session to the new head first.
- When Publish opens a pull request, the session moves to the pull request's
  branch. A later Publish then commits there, and opens no second pull
  request.
- The copy keeps "Publish to {branch}", as the product direction and the
  site use it.

My calls of 2026-12-02, from the mockups of Milestone 1:

- The panel took 360px of the `sidePanel` slot on desktop, before
  decision 30 C replaced it with a tab. On a phone it
  opens as the package's `FloatingPanel` bottom sheet at its compact height,
  so that a strip of the stage stays visible while the session changes the
  screens. It opens at its expanded height where a notice or a refusal stands
  under the log.
- The Agent control leads the end slot of the ready viewer's bar in every
  drawing. The compact bar draws its glyph alone before More. Reason: the
  panel is a control of its own, not a row of the menu. The cloud's own bar
  before the package mounts draws no Agent control, because the Agent tab
  needs the package's right panel.
- The full bar draws Agent's label from 84.25rem, and else its glyph alone.
  At that width the drawings' pill stays whole beside the labels of Agent
  and History, with the Mac window's buttons at one side. Reason: the bar
  gives up Agent's label before the pill's SHA, History's label and the
  state's phrase, so the prototype's bar at 1180px stays as it is. Agent's
  label at History's width hid the phrase there. The rule is in
  `docs/mockups/styles/product/viewer-agent.css`, which only the drawings
  load, until the app's bar draws the control.
- While the panel shows a session, the pill says Session in place of the
  publication's state, and the stage shows the session's screens. Reason:
  the pill says what the stage shows.
- A pick ended as a selection, before decision 71 removed the pick from
  this plan.
- The log shows a turn as the runner reports it: the message, the steps, a
  diff for each changed file, and the reply. The newest entries stay at the
  log's foot.
- Publish shows only while the session holds unpublished changes, and Send
  keeps the secondary tone. Reason: Publish is the panel's one filled
  action.
- Where Publish opens a pull request, a line under Publish says so before
  the press. When GitHub refuses a commit that the rule read allowed, the
  panel offers Open pull request. Reason: it is the way of decision 5 D for
  a protected branch.
- After Publish opens a pull request, the bar keeps the branch of the route.
  The log names the pull request and the session's new branch.
- With no session open, the panel lists the sessions on the branch, and a
  row opens one to follow. Only its starter sends messages and publishes. A
  reviewer's panel lists the sessions and offers no start.
- The drawings of Free sessions use a public project, because decision 16
  refuses sessions on a private project on Free.

My calls of 2026-12-03, from the mockups of Milestone 24:

- Every ready viewer drawing lists the Agent tab last in the right panel's
  strip, after Inspect and Changes. The tab is current only while the agents
  panel is open. Reason: the tab belongs to every reader with member access,
  as the Agent control does.
- The tab's head names the agent, or Agent with no session, and the
  session's state. It has no close control. Reason: the strip leaves the
  tab, as it leaves Inspect, and on a phone the sheet's own close control
  closes the sheet.
- On a phone the tab opens in the right panel's sheet, at the heights that
  the Milestone 1 calls give the panel's sheet. While the sheet is closed,
  the dock names the Agent tab, as it names the package's shown tab.
  `product/viewer/standalone/agent/ready/closed` draws it.
- A pick from the Agent tab kept the tab current, before decision 71
  removed the pick from this plan.
- The host tab's body holds the host's content in a host slot of the right
  panel, as the Changes tab's `changesStart` slot holds the cloud's check.
  The drawings name the slot `hostTab`. Reason: content in a host slot keeps
  the host's own focus marks, as in every host slot.
- Until Milestone 25 gives `@mokly/ui` the host tab, the drawings depict the
  strip, the dock and the tab's body in
  `docs/mockups/src/screens/product/viewer/host-tab.tsx`, with the package's
  classes. Reason: the package's `PanelTab` and `CanvasDockTab` types know
  only Inspect and Changes, and a cast would hide that.
- `docs/mockups/styles/product/agents.css` passed 300 lines with the tab's
  rules, so `agents-composer.css` takes what stays under the log and the
  login panes' one-time code.

My calls of 2026-12-03, from the mockups of Milestone 26:

- The composer's field has no placeholder. Its label, "Ask {agent}", names
  it. Reason: the placeholder was the pick's hint, and the copy contract
  leaves out an instruction that the label already gives.
- The drawn message names its element in words: "Make the hero’s Get started
  button primary, and a little wider". Reason: with no chip, the message
  says which element it means.
- On a phone with the sheet closed, Agent is not pressed, because the Agent
  tab does not show. A press opens the sheet on the tab.
- Agent keeps its quiet look while it is pressed, and the strip's current
  Agent tab shows the state. Reason: the registered Button draws no pressed
  look, and the drawings do not restyle a registered control.
- The site home's Edit frame keeps the chip in its agent chat. Reason: that
  frame shows the product direction with the `ahead` mark, `apps/site`
  matches it, and click-to-reference stays later work.
- The flow `flows/product-agent` passes through two state entries, the tab
  with no session and the working turn. `product-mockups.md` now lets a
  journey use a state entry as a step when that state is part of its
  scenario. Reason: decision 74 B names those two states as steps.

My calls of 2026-12-03, from Milestone 25:

- `@mokly/ui` keeps `PanelTab` and `CanvasDockTab` as Inspect and Changes.
  The strip's items take `PanelStripTab`, which adds `host`, and the dock
  takes `CanvasDockHostTab`, the host's icon and label. Reason: the cloud
  drawings type `host-tab.tsx` against the two types, and a wider type would
  break them before Milestone 13 replaces them. The package names the tab
  `host` in `data-panel-tab` and `data-dock-control`, so the drawings of
  Milestone 13 read `host` where `agent-tab.test.ts` reads `agent` today.
- The host tab's body and its `hostTab` slot fill the panel's body, and the
  slot scrolls content taller than the panel. Reason: the drawings fill the
  panel with the Agent tab, whose log scrolls between its head and the
  composer.
- `panelTab` values `inspect` and `changes` always name the panel's own tabs,
  also when the host tab's `id` repeats one. Reason: the API's type names
  them before the host tab's `id`.
- While a host controls the tab, a shell rule proposes nothing: an entry
  without Changes shows Inspect for the host's value. Without `panelTab`,
  the viewer also reports the tab that a shell rule selects. Reason: the API
  lets a controlling host hear the reader's choices, and an uncontrolled
  viewer reports each change.
- While the host tab is current, the compact layout's pill names a selected
  instance and opens the sheet on the host tab. Reason: a click selects as in
  Inspect, the pill shows while an instance is selected, and the host tab
  stays current (decision 70 B).

My calls of 2026-12-03, from the mockups of Milestone 28:

- End session is a quiet control at the end of the Agent tab's head. It
  shows on every live session, also while it starts, to its starter and to
  an owner or admin, and on no ended or lost session. It acts at once, with
  no confirmation. Reason: the session keeps its change, so an end loses no
  work (decision 31 C).
- An ended session's stage shows the publication again, and the pill the
  publication's state. Reason: the session's screens went with its sandbox.
  The log keeps the change, and Publish still commits it (decision 33 A).
- In the composer's place, an ended session's notice says who ended it, "You
  ended this session" or "{owner} ended this session", or "This session
  ended after 30 minutes with no activity". It offers Start a new session in
  the secondary tone. Reason: Publish stays the panel's one filled action.
- The start that the limit of two running sessions refuses reads "Two
  sessions are running in this workspace" and "End one to start a new
  session.", and lists the running sessions with their branches. Each row
  opens its session, where its starter, an owner or an admin can end it.
- Update session's turn starts in the log with the member's request "Update
  session to {commit}". The agent's steps read "Moved the change onto
  {commit}" and "Resolved an overlap in {file}", with the diff of that file.
  While the turn runs, Stop takes Send's place and Publish waits.
- A turn that reached the 2-hour limit ends with the note "This turn stopped
  at the 2-hour limit.", in place of "You stopped this turn.", and the
  composer is ready again.
- An owner's Open billing stands beside Connect Claude in the secondary tone,
  and opens Billing at the pool, at its limit (decision 61 B).
- The drawn low line shows at exactly a tenth of the month's credits: $2.40
  of the drawn Team pool of $24 (decision 44 A).
- The overage minute shows as "$0.003 a minute".
- Billing's Resets fact reads the day the billing period renews on Team, and
  the first of the next calendar month on Free.
- The refused starts and the credit notices moved to
  `docs/mockups/src/_tests_/situations/agent-limits.ts`, because the agents
  panel's situations passed 300 lines.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw the agents panel and the login panes in the cloud mockups under
`docs/mockups/src/screens/product/`, with the shared design components of
`examples/basic/specs/design` where the viewer draws something new.

- [ ] Import the connect screens that `mokly-connect` Milestone 1 draws:
      "Connect a machine" and the machine states. This TODO waits for the
      approval and the mockups of the plan `mokly-connect`.
- [x] Draw the agent control in the viewer bar, and the panel in `sidePanel`
      on desktop and as a sheet on mobile.
- [x] Draw each panel state: no session, starting, installing, ready,
      working with a streamed reply and tool steps, a picked element chip, a
      diff for each file, turn failed, sandbox lost, no login, and stopped.
- [x] Draw the session screens on the stage while a session is open.
- [x] Draw Publish and its results: published, pull request opened, branch
      moved, refused by branch protection, and the App permission missing.
- [x] Draw the refused start: a private project on Free (decision 16), and
      a fork pull request.
- [x] Draw the credit notices in the panel: on Mokly credits, low, spent on
      Free, and in overage on Team.
- [x] Draw the pool, the overage and its limit in the Billing pane, and the
      plan rows of the pricing page, with the amounts of decision 17.
- [x] Draw the recommended option of each open decision.
- [x] Draw the personal logins in the You section and the workspace login
      in the Workspace section of settings.
- [x] Draw a reviewer's panel, which follows sessions and starts none, and a
      turn on the member's own trial credit on Free.
- [x] Draw the Agent control in the bar of every ready viewer drawing, and
      the agent pool in every Billing drawing, with parity allowances that
      Milestones 13 and 20 remove.
- [x] Draw Save limit's write while it runs and after Mokly refused it, as
      the other settings writes are drawn.
- [x] Run the mockup checks named in `AGENTS.md` and
      `docs/mockups/README.md`. Smoke-test the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

The check logs and the smoke-test screenshots are in
`.context/agents-panel/mockups/`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [ ] Add to `docs/protocol/cloud/agent-sessions.md`, which holds the rest
      of its TODO: when a session ends, who can end it, its route, and which
      sessions count as active for the limit of two (decision 31), what
      Update session does with commits that overlap the session's change
      (decision 32), and whether Publish works after a Free pool runs out
      (decision 33).
- [ ] Add to `docs/protocol/cloud/agent-logins.md`, which holds the rest of
      its TODO with `model-gateway.md`: the kinds of a personal login, and
      the logins that each kind of machine uses (decision 15). Add the same
      kinds to the member's Agents pane in `settings-dialog.md`.
- [x] Add Contents write and the commit rules to `github-app.md`.
- [x] Add decisions 70 B and 72 B to `viewer-chrome.md`,
      `viewer-chrome-agent.md`, `mokly-viewer-api.md` and
      `mokly-viewer-selection-canvas.md`, and remove the pick from them and
      from `agent-sessions.md` (decision 71). The rest of this TODO is done:
      both pages use the Agent tab of decision 30 C, and the viewer pages
      hold the host tab option with a status line.
- [ ] List the Connect drawings of the member's Agents pane in
      `product-mockups-settings.md`, with the kinds of login that decision 15
      keeps. The rest of this TODO is done.
- [x] Add the session routes to `rest-api.md`, and the sessions to
      `docs/architecture/cloud.md`.
- [x] Write `docs/protocol/cloud/agent-usage.md` with a status line: the
      pools, the meter, the overage, and the login order.
- [ ] Add the Stripe identity, the reconciliation and the runtime check of
      the metered overage price to `billing-catalogue.md`. They wait for a
      decision on that price's Stripe objects. The pools, the metered price
      and the Free gate of decision 16 are in `billing.md`,
      `billing-plan-gates.md`, `billing-catalogue.md` and `site-pricing.md`,
      without the amounts of decision 17, which Milestone 19 writes.
- [x] Update `docs/product-direction.md` phase 3 to name
      `Firna-AI/agent-runner`.

## Milestone 3: Changes to the agent-runner repository

Depends on: none

Cal said on 2026-12-01 that Mokly is the first consumer of
`Firna-AI/agent-runner`, and that it must work for Mokly's needs. A
sub-workspace on that repository makes each change and merges it into its
`main` without a further question. This plan then pins the merged commit.
My call of 2026-12-01: the milestone depends on no other milestone,
because these library changes need no Mokly doc.

- [x] Add the MIT `LICENSE` file. `Cargo.toml` says MIT (decision 8), but
      the repository has no license file. Branch: `calummoore/agents-panel-agent-runner-sidecar-stores-ut3e`.
- [x] Let a backend build the `runner-sidecar` gateway from typed settings
      and its own stores, not only from a settings file, and mount its
      router in its own server. Branch: `calummoore/agents-panel-agent-runner-sidecar-stores-ut3e`.
- [x] Add a login store trait to `runner-sidecar`, so that a backend can
      read logins from its own store and save each rotated OAuth token
      there. Keep the file store as the default. Branch: `calummoore/agents-panel-agent-runner-sidecar-stores-ut3e`.
- [x] Add a revocation store trait to `runner-sidecar`, so that several
      gateway replicas share one deny list. Its check gets the token's
      claims, the turn ID included, so that a backend can also refuse the
      token of a turn that its records show as ended. Keep the file store
      as the default. Branch: `calummoore/agents-panel-agent-runner-sidecar-stores-ut3e`.
- [x] Record the merged commit for Mokly to pin: `41c458d`, the merge of
      [PR #16](https://github.com/Firna-AI/agent-runner/pull/16) on
      2026-12-01. The first milestone that uses a crate of the repository
      adds it to the workspace `Cargo.toml` at that commit. Reason: an
      unused dependency adds nothing before then.

## Milestone 4: Session records and REST API

Depends on: 2, 29

- [x] Add the session and message tables, and the tables of the receiver's
      receipts, cursor and state, in `mkc-db`. Branch: `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.
- [x] Implement `runner-receiver`'s `RunnerStore` in `mkc-store-pg`, with
      one transaction for each receipt. Branch: `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.
- [x] Add the REST routes to start, list and read a session, read its events
      by sequence, send a message, stop a turn, and end a session. Branch: `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.
- [ ] Check the roles, the limits, and the Free rule of decision 16 on
      start. The roles and the Free rule are checked. The limit waits for
      decision 150. Branch: `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.
- [ ] Start a session for a link when a member's `mokly connect` exchange
      succeeds.
- [ ] Propose the reason codes of the start refusals (a fork pull request
      and the session limit) and of a message to an ended session as one
      decision, decision 150. Then add them to the code, the reason catalogue
      and `agent-sessions.md` in one change (item 40 A of the docs report).
      Branch: `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.

## Milestone 5: Session live notices

Depends on: 4, and the merge of the live-channel foundation

- [ ] Add the triggers that call `mkc_live_notice` for sessions and events.
- [ ] Test the notices against Postgres, a rolled-back write included.

## Milestone 6: Agent logins

Depends on: 2

- [ ] Store personal and workspace logins encrypted, with their REST routes.
- [ ] Define how a member's Claude subscription comes into Mokly, if
      decision 15 keeps it in the cloud gateway: `runner-sidecar` needs a
      refresh token, and a `claude setup-token` token has none.
      An edit of a login, such as a rename, never writes back tokens that
      it read earlier, as the store guarantees of the agent-runner page
      `docs/sidecar-stores.md` require.
- [ ] Add the ChatGPT device code sign-in and the login order of
      decision 14.

## Milestone 7: Login panes

Tags: ui

Depends on: 1, 6, 23

- [ ] Add the personal login pane and the workspace login pane in
      `packages/app`, from `@mokly/ui` parts.
- [ ] Name each group of the settings rail by its section, as the drawings
      do, so that assistive technology tells the two Agents panes apart.
- [ ] Give the Agents drawings in
      `docs/mockups/src/_tests_/owners/agent-logins.ts` the app's files in
      place of their pending owners.

## Milestone 8: Model gateway

Depends on: 3, 4, 6

- [ ] Sign one turn token for each turn with `runner_sidecar::token::sign`,
      with an expiry that covers the longest turn, and rotate the signing
      key with two `kid` values.
- [ ] Add `runner-sidecar` at commit `08d8587`, the merge of
      [PR #20](https://github.com/Firna-AI/agent-runner/pull/20) on
      2026-12-03. It holds the store traits of PR #16, the spawn lint of
      PR #17, the usage sink of PR #18, decisions 20 E, 21 C and 22 A of
      PR #19, and the answers of Milestone 27, among them
      `UsageSink::meters`.
      Implement its
      `LoginStore`, `TokenLock` and `RevocationStore` over Postgres, with
      each guarantee of the agent-runner page `docs/sidecar-stores.md`:
      one rotation lock for each login across replicas, a durable
      compare-and-write save, coherent reads while a lock is held, and a
      revocation that every replica sees before it returns.
- [ ] Build the gateway with `Gateway::new`, serve `Gateway::router()` from
      `mkc-api` on its own Kubernetes Service with a long timeout, run
      `Gateway::renew_logins()`, and call `Gateway::finish()` at shutdown.
- [ ] Refuse a request whose turn no longer runs in Postgres.
- [ ] Plug in the usage sink of Milestone 18, and refuse a request when the
      pool and its overage limit are spent.

## Milestone 9: Session sandbox

Depends on: 2, 3, the merge of `mokly-connect`, and the npm release that
contains `mokly connect`

- [ ] Add a session template with pinned Mokly CLI, `claude`, `codex` and
      Node versions, and the sandbox's interactive lifetime, pause and
      resume.
- [ ] Clone the branch with a Contents-read token and start
      `mokly connect` with a one-use connect code in `MOKLY_CONNECT_CODE`.
      The template pins the npm release of `@mokly/mokly` that contains
      `connect`. The template still installs the pinned versions of
      `claude` and `codex`.
- [ ] Record the running time of each sandbox for the pools.
- [ ] Add the reconciler that destroys orphaned session sandboxes.
- [ ] End a session after 30 minutes with no turn and no member in its
      panel, with the cause `inactive`, and destroy its sandbox. It needs
      the turn ends of Milestone 11 and the panel presence of Milestone 13.

## Milestone 10: Sessions on the link

Depends on: 4, 9

- [ ] Bind each session to its link, and route its commands to the replica
      that holds the link through a Postgres notice.
- [ ] Test a replica restart during a turn: no event is lost, and the turn
      ends once.
- [ ] Propose the reason code of a refused sixth connected session of one
      member (`mokly-connect` decision 19 E) with `mokly-connect` Milestone
      7, as one decision.

## Milestone 11: Turns

Depends on: 8, 10, 19

- [ ] Send a turn, steer it with a later message, and stop it.
- [ ] Pick the login of each turn by decision 14, and stop a turn when the
      pool and its overage limit are spent.
- [ ] Store the runner's file reports, so that the panel shows the changed
      files and their diffs.
- [ ] Stop a turn after 2 hours, and say why in the log (decision 42 B). A
      turn that passes the cap while its machine is offline counts as
      ended. When a session ends, store each turn with no end as ended, with
      the session's end cause.
- [ ] Propose the reason code of a message that no login can run as one
      decision, then add it to the code, the reason catalogue and
      `agent-sessions.md` in one change (a finding of the Milestone 4
      review, 2026-12-03).

## Milestone 12: Session screens

Depends on: 10, and the release of local mode milestones 3 to 5

- [ ] Reach each session's serve through the internal screen route of
      `mokly-connect` Milestone 9, with the session host on the catalogue
      domain.
- [ ] Add the credentialed transport for the viewer's live, comparison and
      preview reads to `@mokly/viewer`, with its protocol doc.
- [ ] Add the session host with a partitioned cookie from a grant exchange
      and credentialed CORS, and pass the live source to the viewer.

## Milestone 13: Agents panel

Tags: ui

Depends on: 1, 11, 12, 23, 24, 25

- [ ] Add the panel parts to `@mokly/ui`, and build the connect screens
      that `mokly-connect` Milestone 1 draws.
- [ ] Add the app container that reads the session and the notices, and
      fills the Agent tab of Milestone 25. It polls
      every 3 seconds until Milestone 5 lands.
- [ ] Add the credit notices.
- [ ] Add the warning for an unchecked agent version (`mokly-connect`
      decision 18 D), as `mokly-connect` Milestone 1 draws it.
- [ ] Add the Agent control to the app's bar, as the drawings draw it.
  - [ ] Move Agent's label rule from
        `docs/mockups/styles/product/viewer-agent.css` into `viewer-bar.css`,
        with the app's rooms and a probe of the rule in `bar-width.tsx`.
        Delete `viewer-agent.css`.
  - [ ] Grow the switch width and the phrase's width in `viewer-bar.css` by
        the control's room, as
        `plans/follow-ups/agent-control-drawn-before-the-app.md` says. Keep
        the label rule and the SHA's width, so that the full bar keeps the
        prototype's History label and SHA at 1180px and its narrowing order.
  - [ ] Remove the four "Agent" allowances from
        `docs/mockups/src/_tests_/app-parity-allowances.ts`, and delete
        `plans/follow-ups/agent-control-drawn-before-the-app.md`.
- [ ] Give the agents panel drawings in
      `docs/mockups/src/_tests_/owners/agent-panel.ts` the app's files in
      place of their pending owners.
- [ ] Draw the Agent tab's strip, dock and body in the drawings with the
      host tab parts of `@mokly/ui` from Milestone 25, and delete
      `docs/mockups/src/screens/product/viewer/host-tab.tsx`.

## Milestone 14: Publish to the branch

Depends on: 11, decision 5

- [ ] Request Contents write, and commit through the GitHub API without
      force, as decision 3 says.
- [ ] Refuse when the branch moved, and update the session to the new head.
- [ ] Add the path of decision 5 D: a pull request on the default branch
      and on each branch that GitHub reports as protected, and a commit on
      every other branch.
- [ ] Propose the reason codes of the Publish refusals (a moved branch,
      branch protection, and no Contents write) as one decision. Then add
      them to the code, the reason catalogue, `agent-sessions.md` and
      `github-app-requests.md` in one change (item 40 A).
- [ ] Change the registration table of `docs/ops/github-app-smoke.md` to
      Contents write (item 47 A).

## Milestone 15: Publish in the panel

Tags: ui

Depends on: 13, 14

- [ ] Add Publish and its results to the panel.

## Milestone 16: Codex

Depends on: 8, 11

- [ ] Add the Codex choice to sessions, with API key and ChatGPT sign-in
      logins. The runner and the gateway already serve both.

## Milestone 17: Live proof

Depends on: 13, 15, 16, 20

The live proof also needs the first live cloud build of
`plans/follow-ups/cloud-builds-never-ran-live.md`. It also closes the
agent-runner follow-up `live-sidecar-turns-unverified`, because no turn has
gone through the gateway with a real login yet.

- [ ] Run a session on a preview with E2B: ask, see the screens, and
      publish to a test branch, with Claude and with Codex.
- [ ] Prove that a turn on Mokly credits charges the pool, and that a turn on
      an own login does not.
- [ ] Measure the cost of a typical session for decision 17, and save the
      numbers under `.context/agents-panel/`.

## Milestone 18: Usage sink in the agent-runner repository

Depends on: none

Cal's go-ahead of 2026-12-01 covers this change. The sub-workspace on
`Firna-AI/agent-runner` makes it and merges it.

- [x] Add a usage sink to `runner-sidecar`: after each upstream answer, the
      gateway passes the turn ID, the login ID, the model and the provider's
      usage numbers to the sink, on its task tracker. Merged as
      [PR #18](https://github.com/Firna-AI/agent-runner/pull/18), `3c9502b`,
      on 2026-12-02: `runner_sidecar::usage::UsageSink`, `ModelUsage`,
      `TokenUsage`, and `GatewaySettings::usage`. Branch: `calummoore/agents-panel-agent-runner-usage-sink-n7bg`.
- [x] Move Milestone 8's pin to the merged commit. Branch: `calummoore/agents-panel-agent-runner-usage-sink-n7bg`.

## Milestone 19: Usage pools and overage

Depends on: 2, 4, decision 17 for the amounts

- [ ] Add the usage ledger, the pools in `Entitlements`, the price table, and
      the minute counts.
- [ ] Add the metered overage price, the owner's monthly limit, and the
      monthly reset.
- [ ] Write the amounts of decision 17 into `CATALOGUE`, `billing.md`,
      `site-pricing.md`, the site's plan facts and the mockups: `poolAmounts`
      in `docs/mockups/src/fixtures/agent-usage.ts` and the expected copy in
      `docs/mockups/src/_tests_/design-site-pricing-copy.ts`. Change them
      again only if Milestone 17's check needs it.
- [ ] Propose the reason code of a start or a turn that a spent Free pool
      refuses as one decision, then add it to the code, the reason catalogue
      and `agent-usage.md` in one change (a finding of the Milestone 4
      review, 2026-12-03).

## Milestone 20: Usage screens

Tags: ui

Depends on: 1, 19

- [ ] Add the pool, the overage and its limit to the Billing pane.
- [ ] Once the app's Billing pane draws the pool, remove the agent pool's
      allowances from `docs/mockups/src/_tests_/app-parity-allowances.ts`:
      "Save limit" on eight Billing drawings, and "Saving…" and "Saving the
      overage limit" on `product/settings/billing/limit-saving`. Delete
      `plans/follow-ups/agent-pool-drawn-before-the-app.md`.

## Milestone 21: Usage sink follow-ups in the agent-runner repository

Depends on: none

Cal's go-ahead of 2026-12-01 covers this change. A sub-workspace on
`Firna-AI/agent-runner` makes it and merges it.

- [x] Add the raw `usage` object and the typed Codex service tier and web
      search count to `ModelUsage`, as decision 20 E says. Close the
      follow-up `usage-records-miss-price-inputs`.
- [x] Read a cut answer to its end when a sink is set, and change the
      cancel rule in `docs/credential-sidecar.md`, as decision 21 C says.
      Close the follow-up `cut-model-answers-undercount-usage`.
- [x] Add the log helper and the Clippy ban on the raw `tracing` macros in
      `runner-sidecar`, as decision 22 A says. Close the follow-up
      `gateway-logs-lack-a-secret-check`.
- [x] Move Milestone 8's pin to the merged commit:
      [PR #19](https://github.com/Firna-AI/agent-runner/pull/19), `b9bd2d6`,
      merged on 2026-12-02. CI on agent-runner `main` passed. Branch: `calummoore/agents-panel-agent-runner-usage-follow-xr2r`.
- [x] Move the agent-runner links of `model-gateway.md`,
      `agent-sessions.md` and `agent-usage.md` from `3c9502b` to `b9bd2d6`
      (item 47 A of the docs report).

## Milestone 23: Mockups of three agent states

Tags: mockup

Depends on: 1

The docs of Milestone 2 require three states that no drawing shows (item 43
A of the docs report, 2026-12-02). This mockup milestone comes before the UI
milestones 7 and 13.

- [x] Draw a Team workspace whose credits and overage limit are both spent.
- [x] Draw a Free workspace whose minutes are spent, as a member who is not
      an owner sees it.
- [x] Draw the workspace Agents pane as a member or a reviewer sees it, with
      no actions.
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test
      the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

The check logs and the smoke-test screenshots are in
`.context/agents-panel/mockups/m23/`.

## Milestone 24: Mockups of the Agent tab

Tags: mockup

Depends on: 1, 23

Decision 30 C moves the panel from the `sidePanel` slot into a tab of the
viewer's right panel. Redraw every panel drawing for it.

- [x] Redraw the agents panel as an Agent tab after Inspect and Changes, on
      desktop, and in the compact dock and its sheet on a phone.
- [x] Draw the pick: the reader clicks Pick in the Agent tab, picks an
      element on the frame, and the element chip shows in the composer.
- [x] Draw how the Agent control of the bar opens the right panel on the
      Agent tab.
- [x] Update the panel inventory in `product-mockups-viewer-agent.md`.
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test
      the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

The check logs and the smoke-test screenshots are in
`.context/agents-panel/mockups/m24/`.

## Milestone 25: A host tab in the viewer's right panel

Tags: ui

Depends on: 2, 24, 26

The MIT `@mokly/viewer` and `@mokly/ui` packages gain the host tab option of
decision 30 C. No cloud code changes in this milestone.

- [x] Add the host tab to the right panel's tabs and to the compact dock in
      `@mokly/ui`, with props and callbacks only.
- [x] Add the host tab option, the selected tab, and the tab change
      callback to `@mokly/viewer`, with tests. A click on a frame selects the
      element while a host tab is current, and the host tab stays current
      (decision 70 B).
- [x] Add the option to the example catalogue's design mockups under
      `examples/basic/specs/design` if the viewer draws something new. Not
      needed: those mockups draw the standalone Browse shell, which has no
      host slot, and the cloud drawings already draw the Agent tab.

The check logs and the break checks of the new tests are in
`.context/agents-panel/m25/`.

## Milestone 26: Mockups without the pick, and the agent flow

Tags: mockup

Depends on: 24

Decision 71 removes the pick from this plan, decision 72 B makes the Agent
control open only, and decision 74 B adds a flow.

- [x] Remove the Pick control, the element chip, the picked and picking
      drawings, and the pick hint of the composer from every agents panel
      drawing, and from their tests and allowances.
- [x] Draw the Agent control as a control that only opens the Agent tab,
      with `aria-pressed` while the tab shows.
- [x] Add the flow `flows/product-agent`: the ready viewer, the Agent tab
      with no session, a ready session, a working turn, and the finished
      turn. List it in `product-mockups.md`.
- [x] Update `product-mockups-viewer-agent.md` and the catalogue README.
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test
      the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

The check logs and the smoke-test screenshots are in
`.context/agents-panel/mockups/m26/`.

## Milestone 27: Agent-runner changes of 2026-12-03

Depends on: none

Cal's go-ahead of 2026-12-01 covers these changes. A sub-workspace on
`Firna-AI/agent-runner` makes them and merges them.

- [x] Carry the Codex `tool_usage` object (decision 23 C).
- [x] Ban `Handle::spawn` and `Handle::spawn_blocking` in `runner-sidecar`
      (decision 24 B).
- [x] State that a body failure after the final usage gives a partial record
      (decision 25 A).
- [x] Add a test-only gateway build with the file stores and a recording
      sink, and move the metering tests to it (decision 26 B).
- [x] Let the usage sink name the logins that it meters, and read a cut
      answer to its end only for those (decision 50 B).
- [x] Move Milestone 8's pin and the agent-runner doc links to the merged
      commit: [PR #20](https://github.com/Firna-AI/agent-runner/pull/20), `08d8587`, merged on 2026-12-03. CI on
      agent-runner `main` passed. Branch:
      `calummoore/agents-panel-agent-runner-answers-of-c5f4`.

## Milestone 28: Mockups of the answers of 2026-12-03

Tags: mockup

Depends on: 26

- [x] Draw End session for the starter, and for an owner or admin, and the
      ended session with its change still ready to publish (decision 31 C).
- [x] Draw the refused start at the limit of two running sessions.
- [x] Draw Update session as a turn, and its overlap resolved by the agent
      (decision 32 A).
- [x] Draw the turn that stopped at the 2-hour cap (decision 42 B).
- [x] Draw Open billing for owners at a spent limit (decision 61 B).
- [x] Set `poolAmounts` to the amounts of decision 17 A, and draw the
      low-credit line at a tenth of the credits (decision 44 A).
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test
      the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

The check logs and the smoke-test screenshots are in
`.context/agents-panel/mockups/m28/`.

## Milestone 29: Docs of the answers of 2026-12-03

Depends on: 28

- [ ] State the two rules that wait for Cal: whether the branch's session
      list shows an ended session that holds an unpublished change (item
      120), in `agent-sessions.md`, and how the Team limit line names the
      end of the period (item 121), in `agent-logins.md`. The rest of this
      TODO is done: decisions 31 C, 32 A, 33 A, 42 B, 44 A, 45 A, 50 B, 61 B
      and 100 A, and the amounts of 17 A, are in the pages that own them.
- [x] State the Stripe price and meter of decision 41 A in
      `billing-catalogue.md`.
- [ ] Record the reasons of decisions 13 and 14 when Cal gives them
      (decision 49).

## Milestone 30: Rewrite the plan for the v1 direction

Depends on: Cal's answers to items 174 to 177

- [ ] Rewrite the summary, the design and the milestones for decision 180.
      Mark each decision that it replaces, with the date.
- [ ] Narrow `mokly-connect` to what a Mokly sandbox needs in v1, and record
      the parts that wait for local and own-machine sessions.
- [ ] Rework the session routes of Milestone 4 for a session that makes its
      own branch, and for a draft with no branch.
- [ ] Redraw the agents panel mockups in Conductive's look: the session tab
      row in the Agent tab, +, the draft, the branch picker, the start, live
      screens, and a closed tab. Remove the Publish drawings.
- [ ] Update the protocol docs that decision 180 changes:
      `agent-sessions.md`, `github-app-requests.md`, `viewer-chrome-agent.md`
      and the product mockups pages.

## Milestone 31: Answers of 2026-12-04 outside the rewrite

Depends on: none

- [ ] Item 121 A: the Team limit line gives the reset date, "This workspace
      is at its overage limit until {date}", in `agent-logins.md` and the
      drawings.
- [ ] Item 142 A: the Team credit lines and Billing's overage line name the
      period by the same rule as 121 A.
- [ ] Item 143 A: `billing-catalogue.md` states that Mokly reports each whole
      cent when a workspace's exact overage reaches it, and drops the rest
      below one cent at the end of the period.
- [ ] Item 158 B: the send route refuses blank text and drops the
      16,000-character limit. State both rules in `agent-sessions.md`, and
      close `plans/follow-ups/agent-session-message-text-rule.md`.
- [x] Item 171 A: the `testing` skill change ran in its own workspace on
      `Firna-AI/skills`:
      [pull request #116](https://github.com/Firna-AI/skills/pull/116),
      merged on 2026-12-04 as `6aca0f9`. Its follow-up item is deleted.

## Milestone 22: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete `plans/follow-ups/agent-session-runtime.md` if it is on
      `main`, because decision 1 answers it.
- [ ] Record each item of "Later work" as a follow-up item.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Later work

- **Click-to-reference.** The member clicks an element on a frame and it
  enters the message, with its instance and its source location. It waits
  for the element inspection work of the workspace "frame html elements"
  (decision 71), and it needs the decision that item 71 asked: how the frame
  marks a picked element.
- **Desktop agent sessions.** The desktop shell starts `agent-runner` over
  the stdio transport, on macOS or Linux, keeps the record on the computer,
  and copies it to Postgres after a sign-in (decision 7 B). The shell needs
  a receiver: `runner-receiver` is Rust, and the desktop shell is Electron,
  so that plan chooses a small Rust helper or a TypeScript receiver. It
  reuses the panel and waits for desktop local mode.
- **Own machines and own servers.** The plan `mokly-connect` lets a member's
  laptop, own cloud machine, or server run `mokly connect` (decision 12).
- **Extra credits.** Credit packs, option B of decision 11, can follow on
  the same pools.
- **Presence.** A running agent joins presence with the `agent` participant
  kind of `plans/live-presence-cursors.md`.
- **Conductive.** Conductive adopts `Firna-AI/agent-runner` in its own
  change. It is not work of this plan.

## Post-merge follow-up (non-blocking)

- [ ] Run a session in production with Claude and with Codex.
