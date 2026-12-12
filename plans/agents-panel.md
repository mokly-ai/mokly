# Agents panel

Status: Active. [PR #855](https://github.com/mokly-ai/mokly/pull/855)
merged on 2026-12-12 as `51f6b6d9b`, the first of the two pull requests into
`main` that end the work (decision 3400 A). The first, Milestone 22, merged the code with every agent switch off
and kept this plan. The last, Milestone 67, comes after the live proof of
Milestone 17 and deletes this plan, as the `plans` skill says. Cal approved the plan on 2026-12-02 ("impl the
plan"), and set the v1 direction on 2026-12-04 (decision 180). Milestone 30
rewrote the summary, the design and the milestones for that direction on
2026-12-04. The sandbox milestones wait for the separate plan `mokly-connect`
(decision 12), which Cal approved on 2026-12-04 and which runs in its own
workspace.

Mokly Cloud has no way to change a screen from the viewer. This change adds
phase 3, "Edit", of the [product direction](../docs/product-direction.md): an
agents panel in the cloud viewer. A member presses the + beside the branch
selector, picks the branch to start from, and writes a message. That message
makes a new branch, starts a Mokly sandbox for it, and starts a Claude session
in the Agent tab of the viewer's right panel. The stage shows the branch's live
screens as the agent edits them, and the agent commits and pushes with `git`
and `gh`. **Open pull request** in the Agent tab opens the branch's pull
request.

A branch that Mokly makes works as a Conductive workspace: one sandbox, and any
number of sessions on it as tabs. The sandbox holds the repository, `git`, `gh`
with the GitHub token of each turn, the Mokly MCP server, the runner and Claude. Its
`mokly connect` serves the live screens. v1 runs only in Mokly sandboxes and
only with Claude (decision 180).

One runner runs the agent: the `agent-runner` of the public repository
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner). This plan
uses its runner, its backend library `runner-receiver`, and its gateway
library `runner-sidecar`. It adds the few changes that Mokly needs to that
repository. Sessions on a member's own machine, desktop sessions and Codex are
later work.

This change does not cover comments, approvals, presence, attachments of
files to a message (decision 190), or desktop local mode itself. The brainstorm notes are in `.context/agents-panel/`.

Contract owners:

- The docs of `Firna-AI/agent-runner` own the runner protocol, the turn
  token, the gateway routes, the Git credential helper and the output filter.
  Mokly docs link them and do not repeat them.
- `docs/protocol/cloud/agent-sessions.md` for the branches, the sessions and
  the limits. `docs/protocol/cloud/agent-sessions-routes.md` for the routes,
  `docs/protocol/cloud/agent-sessions-notices.md` for the notices and the
  panel's reads, and `docs/protocol/cloud/agent-sessions-sandbox.md` for the
  sandboxes.
  `docs/protocol/cloud/agent-logins.md` and
  `docs/protocol/cloud/model-gateway.md` for the logins and the gateway.
- [GitHub App](../docs/protocol/cloud/github-app.md) and
  [GitHub App requests](../docs/protocol/cloud/github-app-requests.md) for
  the GitHub token of each turn, the pull request of a branch, and
  the branch reads of the New branch dialog.
- [Viewer chrome](../docs/protocol/cloud/viewer-chrome.md) and
  [Viewer chrome: agents panel](../docs/protocol/cloud/viewer-chrome-agent.md)
  for the + beside the branch selector, the New branch dialog, the Agent tab
  (decision 30 C) and the live stage. The
  [embeddable viewer API](../docs/protocol/mokly-viewer-api.md) and
  [embeddable viewer](../docs/protocol/mokly-viewer.md) for the host tab, and
  [Settings dialog](../docs/protocol/cloud/settings-dialog.md) for the login
  panes.
- [Catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md) for the
  session host of decision 2 F.
- [Billing plan gates](../docs/protocol/cloud/billing-plan-gates.md),
  [Billing](../docs/protocol/cloud/billing.md),
  [Billing catalogue](../docs/protocol/cloud/billing-catalogue.md),
  [Site pricing](../docs/protocol/cloud/site-pricing.md) and
  `docs/protocol/cloud/agent-usage.md` for the pools and the meter
  (decisions 11, 13, 16 and 17).
- The separate plan `mokly-connect` owns the public link protocol, the
  `mokly connect` command, and the link listener in `mkc-api`
  (decision 12).
- [REST API](../docs/protocol/cloud/rest-api.md), the
  [architecture doc](../docs/architecture/cloud.md) with its
  [agent sessions page](../docs/architecture/cloud-agents.md), and the
  READMEs of `crates/mkc-api`, `crates/mkc-db` and `packages/app`.

## Decisions

Cal answered decisions 1, 3, 4 in part, 6, 7 and 8 on 2026-11-26,
decisions 2, 5, 9 and 10 on 2026-12-02, and decisions 7 again, 11, 12, 13,
14 and 16 on 2026-12-02 in a later round, and decisions 20, 21 and 22 on
2026-12-02 after the usage sink merged. He answered decisions 30 to 100
on 2026-12-03, and decisions 150 to 180, 190, 400 to 403, 500 and 501 on
2026-12-04.
The numbers are those of the brainstorm, so a gap in the numbers is not a
missing item. Decision 180 replaced decisions 3 A, 5 D, 31 C, 32 A, 33 A and
72 B on 2026-12-04, and each of them says so.
Decision 502 is my design call of 2026-12-05 under decision 181 C, which Cal
can reverse.
Cal answered decisions 400 to 403 of Milestone 6 on 2026-12-04, and decision
1200 of Milestone 32 and decision 1300 of Milestone 35 on 2026-12-08.
Cal answered decision 1100 of Milestone 8 on 2026-12-08. Decision 1500 F of
Milestone 34 is a design call of 2026-12-08 under rule 185, which Cal can
reverse. Milestone 33 asked decision 2200 on 2026-12-09, and Cal answered it
and decision 2290 of the serve build state route on 2026-12-09. Cal answered
decision 2141 of Milestone 9 on 2026-12-09. Decisions 3402 and 3403 of the
preparation of Milestone 17 are design calls of 2026-12-11 under rule 185,
which Cal can reverse. Cal answered decisions 3400 and 3401 of the
preparation of Milestone 17, and decision 3404 of the plan's orchestrator, on
2026-12-11. The review findings 3404 to 3411 of the branch
`calummoore/agents-panel-m17-live-proof-preparation-9apm` are numbered apart
from the decisions of this plan, so decision 3404 is not review finding 3404.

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

Replaced on 2026-12-04 by decision 180: the agent commits and pushes with
`git` and `gh` in the sandbox, with the GitHub token of the turn's starter.
No Publish exists. The record follows.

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

Replaced on 2026-12-04 by decision 180: each change goes to an agent branch
of its own, and Open pull request opens its pull request into the start
branch (decision 177 B). The record follows.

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

Moved to "Later work" on 2026-12-04 by decision 180, because v1 runs only in
Mokly sandboxes. The record follows.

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

Narrowed on 2026-12-04 by decision 180: in v1 only Mokly sandboxes run
`mokly connect`. Members' own machines are later work. The record follows.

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

Replaced on 2026-12-04 by decision 180: the bar has no Agent control. The
record follows.

Decided 2026-12-03, Cal, in his words: "right panel should always be
visible". The Agent control only opens: it selects the Agent tab and never
hides the right panel. On a phone it opens the right panel's sheet on the
Agent tab, and the sheet keeps its own close control. Not chosen: **A**, a
toggle that goes back to the earlier tab. **C**, a toggle on a phone only.
My call of 2026-12-03: the control reports `aria-pressed` true while the
Agent tab shows, in place of `aria-expanded`, because it no longer expands
or collapses anything.

### 74. A flow from Agent to the reply: B

My call of 2026-12-04: the flow stays, and decision 180 changes its path. It
goes from the ready viewer through the + and the New branch dialog, the start
and a working turn to the finished turn. The record follows.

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

Replaced on 2026-12-04 by decisions 175 C and 180: no session ends. A
branch sandbox pauses when idle, and the × of a tab only hides it. The record
follows.

Decided 2026-12-03, Cal: **C**, with an end after 30 minutes of inactivity.
The starter can end a session from the panel, and an owner or admin can end
any session. A session also ends after 30 minutes with no turn and no member
in its panel. Only running sessions count toward the limit of two. Not
chosen: **A**, ends by hand only. **B**, ends by time only. My call of
2026-12-03: an ended session keeps its stored change, so Publish still works
from the stored file reports (decision 33 A). Reason: an end must not lose
the member's work.

### 32. Updating a session onto a moved branch: A

Replaced on 2026-12-04 by decision 180: each session works on its own agent
branch, so no Publish meets a moved branch. The record follows.

Decided 2026-12-03, Cal: **A**. Update session runs as a turn: the agent
moves the change onto the new head and resolves each overlap. Not chosen:
**B**, refuse on an overlap and offer a pull request. **C**, never update.

### 33. Publish after a Free pool's minutes run out: A

Replaced on 2026-12-04 by decision 180: no Publish exists. The record
follows.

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
shared 16 KiB body limit is its only size rule.
`agent-sessions-routes.md` states both. Not chosen: **A**, accept blank text. **C**, keep the 16,000-character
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

### 190. Files attached to a message: A, with the clip kept

Decided 2026-12-04, Cal, in his words: "leave the icon, but add a little
popup saying coming soon". No attachments in v1, as option A says, and
attachments go to "Later work". The composer keeps its clip. A press on the
clip opens a small popover that says "Coming soon", and the clip uploads
nothing. Not chosen: **B**, images only. **C**, any file. The item as asked
follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** The composer of the New branch dialog and of the Agent tab,
  in the drafts of 2026-12-04 and the drawings of Milestone 30.
- **Background:** The drafts that Cal approved on 2026-12-04 show a paper
  clip in the composer, as Conductive's composer has. No decision, doc or
  route of this plan adds attachments. The runner's `turn` and `message`
  commands can name files that `attachment.put` first writes into the
  sandbox. The runner offers this only when its settings give a folder for
  the files. The plan `mokly-connect` gives none, and keeps the context
  folder off.
- **Problem:** The drawings show a control that no requirement covers.
- **Impact if no action:** Milestone 13 builds a clip that does nothing, or
  adds an upload route that nobody chose.
- **Root question:** Can a member give the agent a file, such as a
  screenshot, with a message in v1?
- **Options:**
  - **A.** No attachments in v1. The composer has no clip, and attachments
    go to "Later work". A member cannot give the agent a picture from
    outside the catalogue. Effort: Small.
  - **B.** Images only. The clip and a paste take PNG, JPEG and WebP images
    up to a size limit. A new upload route takes each image, because
    decision 158 B keeps the 16 KiB body limit of the send route. The API
    stores each image with its message, and every reader sees it in the
    log. When the turn starts, the API writes each image into the sandbox
    with `attachment.put`. The runner in `mokly connect` then needs a folder
    for the files, outside the agent's commits. That changes the plan
    `mokly-connect`. A stored image is new user data, so the retention
    rules of `site-legal.md` and the legal pages change too. Effort: Large.
  - **C.** Any file. It adds to B every type, larger files sent in parts,
    and a long paste as a text file. A long paste then carries a text over
    16 KiB, such as a log. The log shows each file that is not an image by
    its name and size. A file such as HTML or SVG must not render on the
    app's origin. Conductive's attachments are the model, but Conductive
    takes no paste of an image, and C keeps B's paste. Effort: Large.
- **Left out:**
  - A link to a file in place of an upload, because a screenshot on the
    member's computer has no link. A member can still paste a link into the
    text.
  - An upload straight into the sandbox with no copy in the API, because
    the first message comes before the sandbox exists. Also, only a message
    resumes a paused sandbox.
  - The drawn clip with no rule, because Milestone 13 then builds a control
    that does nothing.
- **Wider fix:** None, because the wider fix is in force. The `plans` skill
  ends each mockup milestone with a plan update for each problem that the
  drawings show.
- **Previous examples:** The composer's placeholder: the approved drafts
  showed it, and the design took it on 2026-12-04 in place of the call of
  Milestone 26. Conductive's `docs/protocol/message-attachments.md` is the
  model of B and C, not an earlier case.
- **Related:** Decision 158 B, options that conflict: the send route keeps
  its 16 KiB body limit and refuses blank text. So B and C need their own
  upload route, and a message with files still needs text.
- **Recommendation:** A. The MCP server of decision 176 A already shows the
  agent each screen, and B is Large, with work in the plan `mokly-connect`.
  B is the next step.
- **Action:** ask the user, because A removes the clip from the drafts that
  Cal approved on 2026-12-04, and no decision of his covers that change.

### 400. How a member's Claude subscription comes into Mokly: A

Decided 2026-12-04, Cal: **A**, in his words "the same methods that
conductive use". The member pastes a `claude setup-token` token. The gateway
in agent-runner gains a fixed-token login kind that it never refreshes, and
Mokly pins the change. When the token stops working, the member pastes a new
one. Not chosen: **B**, a fake refresh token. **C**, Claude Code's sign-in
on Mokly's servers. **D**, no subscription in v1. **E**, a second sign-in
pasted as three values. **F**, A with a refusal report, which decision 403 C
covers for every login kind. The record as asked follows.

Raised on 2026-12-04 by Milestone 6. The options check of that day added
options E and F and corrected the background. Its report is in
`.context/agents-panel/m6/options-check-400-402.md`.

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Security.
- **Location:** Milestone 6; `docs/protocol/cloud/agent-logins.md`;
  agent-runner `crates/runner-sidecar/src/logins.rs` and
  `docs/sidecar-stores.md`, "First sign-in".
- **Terms:**
  - **Setup token:** the long-lived Claude subscription token,
    `sk-ant-oat01-…`, that `claude setup-token` prints. It has no refresh
    token.
  - **OAuth grant:** an access token, a refresh token and an expiry, as
    Claude Code's own sign-in keeps them.
- **Background:**
  - Decision 15 D: the gateway carries a member's stored Claude
    subscription.
  - `runner-sidecar` knows a subscription only as an OAuth grant. Its check
    refuses a login with an empty refresh token. It refreshes the grant with
    Claude Code's OAuth client ID one minute before expiry and after an
    upstream 401.
  - Conductive asks for a setup token, and its own gateway sends it as a
    static Bearer token that it never refreshes. Conductive records
    Anthropic's permission to use setup tokens (its decision 37), and to
    carry subscription tokens through its gateway (9 November 2026). Both
    name Conductive's operator, not Mokly.
- **Problem:** A setup token has no refresh token, so the pinned gateway
  cannot carry it. No rule says what a member pastes or signs in with.
- **Impact if no action:** The `agents` pane cannot offer a subscription, and
  Milestones 7 and 8 cannot build the subscription row.
- **Root question:** How does a member bring a Claude subscription into
  Mokly, so that the gateway can use it for the member's turns for as long as
  the member wants, within Anthropic's recorded permission?
- **Options:**
  - **A.** The member pastes a setup token. `runner-sidecar` gains a static
    subscription token as its own credential kind, which the gateway never
    refreshes or renews. After an upstream 401 or its expiry, the gateway
    answers `login_unavailable`, and the member pastes a new token. The
    setup token needs its own rule for an upstream 401, because it cannot
    refresh. It needs
    a change in `Firna-AI/agent-runner` and the pin of Milestone 8 at that
    change. Effort: Medium.
  - **B.** The member pastes a setup token. Mokly's login store shows it to
    the unchanged gateway as an OAuth grant with a placeholder refresh token
    and a far expiry, and never names it for renewal. It misuses the meaning
    of a refresh token and the "First sign-in" rule of a backend store. After
    one upstream 401, each later request sends the placeholder to Anthropic's
    token endpoint again. Effort: Small.
  - **C.** Mokly runs Claude Code's OAuth sign-in: the member opens
    Anthropic's authorize page, then pastes the code back, and Mokly keeps the
    grant. The gateway refreshes it as now. It uses Claude Code's OAuth client
    from a third-party server, which no recorded permission names. Effort:
    Medium.
  - **D.** No subscription in v1. The `agents` pane offers an API key and an
    own endpoint until the gateway can carry a setup token. It changes
    decision 15 D. Effort: Small.
  - **E.** The member signs in to Claude Code once, only for Mokly, and pastes
    the access token, the refresh token and the expiry. The unchanged gateway
    refreshes the grant. The member must sign in a second time and copy three
    values, and a paste of the everyday sign-in signs one side out at the
    next refresh. It changes the approved Connect drawings. Effort: Medium.
  - **F.** A, plus a new `LoginStore` method in the same agent-runner change
    that tells Mokly when Anthropic refuses a setup token. Mokly marks the
    login, the login order counts it as none, and the Agents pane asks for a
    new token. Effort: Large.
- **Left out:** A paste of the member's everyday Claude Code sign-in, because
  its refresh competes with the member's own Claude Code, and agent-runner
  asks for one owner of each grant's refresh.
- **Wider fix:** None, because each option sets the one way in.
- **Previous examples:** Conductive carries setup tokens through its own
  gateway.
- **Related:** Item 403, option C, covers every login kind where F covers the
  subscription only. One agent-runner change can carry A and that option.
- **Recommendation:** A. It carries the token kind that the recorded
  permission names, keeps the approved Connect drawings, and never fakes or
  refreshes a grant that cannot refresh.
- **Action:** ask the user, because the options trade vendor terms against
  an agent-runner change, and only the owner can say what Anthropic allows
  Mokly.

### 401. A replaced or removed login in a running turn: D

Decided 2026-12-04, Cal: **D**. Each replace gives the login a new ID, and a
running turn whose turn token names a replaced or removed login ends at its
next model request. Not chosen: **A**, the next request uses the new key.
**B**, the turn keeps its old key. **C**, stop the turns at once. **E**, a
replace keeps the old login until its turns end. The record as asked
follows.

Raised on 2026-12-04 by Milestone 6. The options check of that day rewrote
the root question, added options D and E, and changed the recommendation
from A to D.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/agent-logins.md`, "Login Order";
  Milestones 6 and 8.
- **Background:**
  - Decision 14: each turn picks its login when it starts, and a turn keeps
    its login until it ends.
  - A turn token names one login ID for the whole turn. The gateway reads
    that login at each model request. A login that is gone, or that changed
    its kind, fails the turn token check.
  - Milestone 6 keeps one login for each owner and agent. Its routes let a
    member or an admin replace or remove a login while a turn on it runs. A
    replace keeps the login ID, and a remove deletes the login.
  - Conductive ends a running turn at its next request after any change of
    its login. It rejected the newest login at each request, because the
    turn could then move to another key in its middle.
- **Problem:** No rule says what a running turn does when its login is
  replaced or removed.
- **Impact if no action:** The code keeps option A by default: a turn moves to
  the new key in its middle.
- **Root question:** What happens to a running turn when the login that it
  started with is replaced or removed?
- **Options:**
  - **A.** The change reaches the running turn at its next model request. A
    replace of the same kind serves with the new credential. A replace with
    another kind, or a remove, refuses the next request. The code of
    Milestone 6 does this today. Effort: Small.
  - **B.** The running turn keeps the credential that it started with. Each
    replace keeps the old version under its own login ID until its turns
    end, and a remove hides the login from new turns only. A removed key can
    still pay for up to two hours. Effort: Medium.
  - **C.** A replace or a remove also stops each running turn on that login
    at once, with a notice in the panel. The turn loses the rest of its
    work. Effort: Medium.
  - **D.** Any replace or remove ends each running turn on that login at its
    next model request. A replace writes the new credential under a new
    login ID and deletes the old login in the same transaction, so the
    gateway refuses the old ID. The next message starts a turn on the new
    login. A replace with a key of the same kind also ends the running
    turns, and a new workspace login ends the running turns of every member
    on it. Effort: Small.
  - **E.** A replace writes a new login ID and keeps the old login until the
    turns on it end. A remove deletes every version at once. A leaked key
    that a member replaces, and does not remove, can still pay for up to two
    hours. Effort: Medium.
- **Left out:** A refusal of a replace or a remove while a turn runs, because
  a remove must stop a leaked key at once. A new turn token in the middle of
  a turn, because the runner keeps one token for the whole turn.
- **Wider fix:** D. A turn token then never names a changed credential, for
  any later route that changes a login.
- **Previous examples:** Conductive's gateway rule for a changed login.
- **Recommendation:** D. It costs as little as A, gives one rule for every
  change, and a turn never moves to another credential in its middle. The
  draft recommended A, and the options check changed it to D.
- **Action:** ask the user, because it adds behaviour at a boundary that no
  requirement covers.

### 402. The production key that encrypts the logins: A

Decided 2026-12-04, Cal: **A**. A new Secret Manager secret holds
`MKC_SECRET_KEYS`, behind a Helm value that is off by default. Cal adds one
value in production and one in `main-preview`, and then the value turns on.
Not chosen: **B**, a key derived from the catalogue signing key. **C**,
Cloud KMS. **D**, a key made in the cluster. The record as asked follows.

Raised on 2026-12-04 by Milestone 6. The options check of that day corrected
option A, which no longer needs an owner to create the secret, and added
option D.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Security.
- **Location:** `crates/mkc-config`; `infra/terraform/modules/secrets`;
  `infra/helm`; `infra/docker/entrypoint.sh`; `docs/ops/environment.md`.
- **Background:**
  - Milestone 6 adds the first encryption in the application. It seals each
    login with AES-256-GCM. The key comes from the new optional setting
    `MKC_SECRET_KEYS`, a list of key IDs and keys. Without it, the API starts,
    and the login routes answer `operation-unavailable`.
  - The stable API secrets come from Secret Manager through CSI. Terraform in
    this repository creates each secret ID and its reader grant, and an
    operator adds each secret version. Pull request previews generate their
    own secrets.
  - Milestone 32 will seal GitHub user tokens with the same key list.
- **Problem:** Production and `main-preview` have no such key.
- **Impact if no action:** The login routes answer `operation-unavailable` in
  production, so no member can connect Claude.
- **Root question:** Where does the deployed API get the key that seals
  stored logins?
- **Options:**
  - **A.** A new Secret Manager secret, mounted through CSI as the other
    secrets are, behind a Helm value that is off by default. A branch adds the
    secret ID and the reader grant in Terraform, the chart value, and the
    preview key. Cal adds one key version in production and one in
    `main-preview`, and then the value turns on. Effort: Medium.
  - **B.** Derive the key from the catalogue signing key with HKDF. No new
    secret. A rotation of the signing key makes every stored login
    unreadable, one leak exposes both, and the catalogue server can derive
    the login key. Effort: Small.
  - **C.** Cloud KMS envelope encryption. The master key never leaves KMS. It
    adds a Google Cloud dependency, IAM roles, and a KMS call or a cache on
    each read, and it still needs A's local key for previews and local work.
    Effort: Large.
  - **D.** The deploy workflow makes a random key in each stable namespace
    when none exists, and never replaces it. No Terraform change and no
    operator step. Each workflow with the deploy identity can read the key,
    and a lost namespace loses every stored login. Effort: Medium.
- **Left out:** A key in the database, because a database dump then holds the
  key with the data. Cloud SQL encryption at rest alone, because a dump then
  shows each login.
- **Wider fix:** None, because one key source serves every sealed value.
- **Previous examples:** `MKC_CATALOGUE_SIGNING_KEY` and the Stripe secrets.
- **Recommendation:** A. It keeps the key outside the cluster and the
  database, like every other stable API secret, and a rotation keeps old
  rows readable through the key list.
- **Action:** ask the user, because the option needs a secret version that
  only an operator with Google Cloud access can add.

### 403. A stored login that stops working: C

Decided 2026-12-04, Cal: **C**. The gateway reports a provider's refusal of
a login to Mokly through agent-runner, Mokly marks the login, and the login
order skips a marked login. The panel and the Agents pane show the mark, and
a replace clears it. One agent-runner change carries this and decision 400
A. Not chosen: **A**, change nothing. **B**, name the login only in the
failed turn. **D**, the mark without the skip. The record as asked follows.

Raised on 2026-12-04 by the options check of decisions 400 to 402. Its own
options check of that day rewrote the root question, added option D, and
corrected options A to C. Its report is in
`.context/agents-panel/m6/options-check-403.md`.

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/agent-logins.md`, "Login Order";
  Milestones 6, 7, 8 and 11.
- **Background:**
  - Each turn picks the starter's personal login, then the workspace login,
    then Mokly credits (decision 14). A turn keeps its login until it ends.
  - A stored login can stop working: Anthropic revokes an API key, or an own
    endpoint refuses its key. A subscription can also be refused.
  - The pinned `runner-sidecar` has no way to tell Mokly that a provider
    refused a login. An API key's 401 reaches Claude in the sandbox. A
    refused subscription reaches Claude as the gateway's 502 or 403, the same
    403 as a store failure. The runner reports each as a general agent
    failure.
  - Conductive counts a personal login that it can no longer use as none, but
    it marks only a ChatGPT sign-in after a refused renewal.
- **Problem:** No rule says how Mokly learns that a stored login stopped
  working, who sees it, or whether the next turn skips it.
- **Impact if no action:** Each turn of that member picks the dead login and
  fails. The workspace login and Mokly credits never serve the member until
  the member replaces or removes it. For a dead workspace login, the admins
  who can fix it do not see the failures.
- **Root question:** When a stored login stops working, how do the sender and
  the owner learn it, and does the next turn wait for a fix?
- **Options:**
  - **A.** Change nothing. The turn fails. For an API key or an own endpoint,
    the provider's error shows in the conversation. For a subscription, the
    gateway's error shows. The owner replaces or removes the login. Effort:
    Small.
  - **B.** The turn's end names a refused login as its cause, and the panel's
    notice offers **Replace** in the Agents pane. The order does not change.
    It needs C's agent-runner report, or it covers API keys only. Effort:
    Large.
  - **C.** The gateway reports a refused login to Mokly through a new
    `LoginStore` method in agent-runner, with the class of the refusal. Mokly
    marks the login only for a refusal that lasts until the owner acts. The
    login order counts a marked login as none, and the panel shows a line
    when a turn skips it. The Agents pane shows the mark, and the owner clears
    it with a new connect or without a new key. Effort: Large.
  - **D.** C's report and mark, but the login order does not change. Before
    the next message, a notice takes the composer's place and says that the
    login stopped working. For a personal login it offers **Replace** and
    **Remove**. For the workspace login, admins get **Replace**, and other
    members get **Connect Claude**. No turn moves to a payer or an endpoint
    that nobody chose, but work stops until a person acts. Effort: Large.
- **Left out:** A live check of each key at connect, because it does not
  catch a later revocation. A layer around the gateway that reads each
  answer, because a refused subscription and a store failure get the same
  answer. A test of the stored key after a failed turn, because for a
  subscription no permission covers a request that Claude did not make.
- **Wider fix:** C, when its report carries the class of each refusal and
  Mokly's rule decides which classes mark.
- **Previous examples:** Conductive's refused ChatGPT renewal.
- **Related:** Item 400, option F, is C for the subscription only. One
  agent-runner change can carry item 400 A and this C. Item 401, option D,
  gives each new credential a new login ID, so a late report never marks a
  newer key.
- **Recommendation:** C. A dead login then never blocks the workspace login
  or Mokly credits, and the member's work goes on. Choose D when no turn may
  move to another payer or endpoint without a person's action.
- **Action:** ask the user, because it adds behaviour at a boundary that no
  requirement covers.

### 500. The refusal when Free minutes are spent: E

Decided 2026-12-04, Cal: **E**. While a workspace gets no new sandbox time,
the start of an agent branch, the start of a session and a message get the
new reason `agent-minutes-spent`, `failed-precondition` 400. Its data is
`{plan, resetsAt, minutes}`, with the plan of decision 501 E. The project
read gives a reader who can start the same fact while the pool is spent, or
null, from a pool read that neither locks nor writes. So each starter sees
the notice before a send, and the refusal stays the guard. Not chosen:
**A**, the refusal only. **B**, `plan-required` with a new feature. **C**, a
429 with `Retry-After`. **D**, no refusal, with the pool state on the branch
read. **F**, a project read of every pool fact. **G**, one code for every
pool refusal. The record as asked follows.

Asked 2026-12-04 by Milestone 19, after the options check of that day. The
options check added options E, F and G and changed the recommendation from
A to E. Its report is in `.context/agents-panel/m19/reports/`.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/rest-api.md` (reason catalogue),
  `docs/protocol/cloud/agent-usage.md` ("Spent Pools"), the start and send
  routes under `crates/mkc-api/src/agent_sessions/`.
- **Background:** At zero minutes, a Free workspace gets no new sandbox
  time until the next calendar month. The panel shows the spent notice in
  place of the composer, before any send. Members and reviewers cannot read
  the billing read, which carries the pool.
- **Problem:** No reason code exists for a start or a message that a spent
  Free pool refuses (a finding of the Milestone 4 review).
- **Impact if no action:** A spent Free workspace keeps starting sandboxes
  that Mokly pays for, or the panel cannot show the notice to a member.
- **Root question:** How does a spent Free pool stop new sandbox time, and
  how does each starter see the spent notice before a send?
- **Options:**
  - **A.** A new reason `agent-minutes-spent`, `failed-precondition` 400,
    with `data: {resetsAt, minutes}`, from the start and send routes. The
    notice shows only after a refused send. Effort: Small.
  - **B.** `plan-required` with a new feature value. The app shows "Private
    projects are on Team." for each `plan-required`, and the data has no
    reset date. Effort: Small.
  - **C.** A new reason with `resource-exhausted` 429 and `Retry-After`. The
    app shows "Try again in {n} seconds." for 429. Effort: Small.
  - **D.** No refusal: the branch starts, its sandbox does not, and the
    branch read carries the pool state. Effort: Medium.
  - **E.** A, plus a spent fact on the project read for a reader who can
    start: the reset time and the minutes, or null. It needs a pool read
    that neither locks nor writes. Effort: Medium.
  - **F.** A, plus one project read of each pool fact that the panel shows.
    It first needs a choice of what a member may read, where `billing.md`
    and `agent-usage.md` disagree. Effort: Large.
  - **G.** One code for every pool refusal, such as `agent-pool-spent`, with
    a cause. Decision 150 D chose a code of its own over a shared code with
    a cause. Effort: Medium.
- **Left out:** A refusal in the model gateway only, because a sandbox
  spends minutes with no model request. A gate in the panel only, because
  another client or an old panel still starts sandbox time.
- **Wider fix:** F.
- **Previous examples:** `agent-sandbox-limit` (decision 150 D).
  `plan-required` for a private project on Free (decision 16 B).
- **Recommendation:** E. It keeps A's code as the guard and lets each
  starter see the notice before a send. The first recommendation was A.
- **Action:** ask the user, because it adds a new refusal and a new reason
  code.

### 501. Team sandbox minutes with no overage room: E

Decided 2026-12-04, Cal: **E**. A Team workspace whose session minutes are
spent and that has no overage room gets no new sandbox time until its
billing period renews or the room comes back. This holds at a spent limit,
at the default limit of
zero, and when the overage price failed its startup check. Each running
sandbox of the workspace pauses. Team gets its own spent notice, with the
day on which the period renews and **Open billing** for owners. The minutes
refusal of decision 500 comes before the no-login refusal, and its data
carries the plan. Not chosen: **A**, change nothing. **B**, stop new turns
only, with the refusal of decision 500. **C**, a fixed allowance that Mokly
absorbs. **D**, two caps. The record as asked follows.

Asked 2026-12-04 by Milestone 19. The options check added options D and E
and changed the recommendation from B to E.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/agent-usage.md` ("Spent Pools"),
  `crates/mkc-billing/src/agent_usage/charge.rs`.
- **Background:** A turn on a member's own Claude login runs in a sandbox
  that Mokly pays for. The ledger records the minutes past the pool and the
  overage room as cost that Mokly absorbs.
- **Problem:** No rule says what happens to sandbox time when a Team
  workspace has spent its minutes and has no overage room: a spent limit,
  the default zero limit, or an overage price that failed its startup check.
- **Impact if no action:** Mokly pays for sandbox time with no bound, up to
  about 245 US dollars a month for each workspace.
- **Root question:** What happens to the sandbox time of a Team workspace
  whose minutes are spent and that has no overage room?
- **Options:**
  - **A.** Change nothing. Mokly absorbs the minutes. Effort: Small.
  - **B.** Stop new turns at the limit with the refusal of decision 500. A
    sandbox that a reader keeps open goes on. Effort: Small.
  - **C.** Absorb a fixed allowance, such as 60 minutes, then stop as in B.
    Effort: Medium.
  - **D.** Two caps: the owner's limit covers credits, and a second owner
    cap covers minutes. It drops the single limit of decision 41 A.
    Effort: Large.
  - **E.** B, complete: stop in all three cases, pause each running sandbox
    of the workspace, give Team its own spent notice with the renewal day
    and Open billing for owners, and check the minutes refusal before the
    no-login refusal. Effort: Medium.
- **Left out:** Billing the minutes past the limit, because the limit bounds
  the bill. A default limit above zero, because no workspace pays overage
  that nobody chose.
- **Wider fix:** E.
- **Previous examples:** Decision 41 A: a failed overage price stops Team
  at its pool.
- **Related:** Decision 500: E uses its refusal, whose data then carries
  the plan.
- **Recommendation:** E. It bounds Mokly's cost with the limit that the
  owner controls.
- **Action:** ask the user, because it adds behaviour and a refusal at a
  boundary that no requirement covers.

### 502. The recovery of a stopped overage report: F, a design call

Decided 2026-12-05 as a design call under decision 181 C; Cal can reverse
it. Cal has not answered this item. The call: **F**. The report worker retries a timeout, a 5xx reply or a rate
limit, with a backoff of at most about 30 minutes, until 24 hours after the
first attempt whose outcome is unknown. Each attempt sends its own request
key, and the report's ID stays the meter identifier, so Stripe counts the
event once. A definite refusal stops a report at once, with a failure of its
own. The database-only command `mkc-api requeue-overage-reports` makes each
safe stopped report due again: a report with no attempt of unknown outcome,
or one whose deadline is still open, within Stripe's 35-day limit. A log
alert fires on each stop, and `docs/ops/check-recovery.md` gives the steps.
Reason: it bills each cent that Stripe never got, after an outage or a fix,
and it never sends again a cent that Stripe may hold.

Not chosen: **A**, change nothing. **B**, a status command that lists the
stopped reports. **C**, B and a resend while Stripe's identifier window is
open. **D**, an alert on each stop and a runbook query. **E**, D and retries
across the window, with a request key for each attempt. **G**, a resend under
a new report ID after a check with the Stripe CLI. **H**, period totals with
the meter formula `last`.

Asked 2026-12-04 by Milestone 19. The options check of that day added
options D to H and changed the recommendation from B to F. Review 554 E of
2026-12-05 adds one more stop: a report that misses its invoice ends as a
typed failure.

### 552. Stripe terms that change what Stripe charges: B

Decided 2026-12-06, Cal: **B**. A review finding of Milestone 19. One shared
definition of compatible meter and price terms serves the creation, the
catalogue sync, the startup check and the sending of meter events. It covers
the meter's aggregation formula and its window, the payload keys that Mokly
sends, and the price's amount, recurring interval and interval count, usage
type, meter, and quantity transform. The sync replaces an overage price with
wrong fixed terms, and it reports an incompatible meter to the operator,
because Stripe fixes a meter's terms when it creates the meter. A startup
check that finds wrong terms keeps overage off, as decision 41 A says. Not
chosen: **A**, the missing checks in two places. **C**, objects created once
and pinned by ID in each environment. **D**, a check of every Stripe field
against an allow-list. **E**, a comparison of each final invoice with the
cents that Mokly sent. Milestone 19 builds it.

### 200. Showing the sandbox serve in the app: F

Decided 2026-12-04, Cal: **F**. The goal, in his words: "get the sandbox
serve to show up in cloud browser and desktop". The work splits by owner:

- The plan `mokly-connect` builds the `mokly serve` change: the public
  `--host-origin` flag, which admits the Mokly app's origin, frames its pages
  and adds the frame probe, and the JSON report of serve's states. `connect`
  starts serve, so that plan owns it.
- Milestone 12 of this plan builds the viewer change: the `live` prop of
  `@mokly/viewer` and `serveLiveSource`, which follow a serve on another
  origin and take each new revision. Milestone 12 already changes those
  viewer files.
- Both reuse the design of Milestones 4 and 5 of `plans/desktop-local-mode.md`
  on branch `calummoore/local-mode-desktop-support-3cij`, so desktop local
  mode later uses the same contract.

Not chosen: **A**, wait for desktop local mode. **B**, the serve change only.
**C**, `connect` adds the headers and the probe. **D**, the connect plan
builds both. **E**, serve inside the `connect` process with no public flag.
**G**, Milestone 12 builds both. The item was asked in the plan `mokly-connect`
as its decision 200.

### 303. The shared branch rule follows Git: B

Decided 2026-12-04, Cal: **B**. `mkc_domain::validation::branch` refuses
`HEAD`, and accepts `@` and names such as `a./b`, as `git check-ref-format
--branch` does. This also removes the failed builds of item 307. The
follow-up items `branch-rule-differs-from-git.md` and
`invalid-build-branch-ends-as-infrastructure-failure.md` close with the fix.
Not chosen: **A**, refuse `HEAD` only. **C**, keep the rule. **D**, the
`gix-validate` crate.

### 181. Fewer questions, and a scope freeze: C

Decided 2026-12-05, Cal: **C**, the process rule of the viewer plan's item
143, "Too many questions slow the plan", applied to this plan, the plan
`mokly-connect`, and every sub-workspace of both.

- **Design calls.** An orchestrator settles an edge case inside a recorded
  decision as a design call. It shows each call to Cal in one line, and Cal
  can reverse it. It asks Cal only for a new gate or rejection, a change of
  a stored format or a frame message, a reversal of one of his decisions,
  or a new rule for hosts.
- **Scope freeze.** A review finding that is not a defect in the
  milestone's own changes goes to the after-merge list, the items under
  `plans/follow-ups/` that "After the merge" below names. A decision that
  such an item needs waits until someone takes the item.
- **Review rounds.** A docs or mockup milestone gets one review round. A
  code milestone keeps two. Decision 184 D changed this on 2026-12-06: a
  code milestone also gets one round, and a second round runs only after a
  fix of a High finding.

Not chosen: **A**, keep the process. **B**, design calls without the scope
freeze.

### 182. Work while Codex refuses: A, replaced on 2026-12-08

Replaced on 2026-12-08: Cal moved every action to Claude, in the shared
`models` skill (`Firna-AI/skills` `435da4b`). On 2026-12-09 Cal moved the
`non-ui implementor` and the `first-pass review agent` actions back to Codex
`gpt-6.2-sol` at `max`, with Claude Opus as their backup model
(`Firna-AI/skills` `11bfdef`). The skill now sends a blocked request to the
backup model, so this decision stays replaced. The `models` skill sets the
model of each action.

Decided 2026-12-06, Cal: **A**. When Codex refuses a step with a rate limit
or "The endpoint of this login does not serve gpt-6.2-sol", the step waits.
Each orchestrator keeps the partial work and retries the step once each
time Codex answers again. No orchestrator moves a Codex action to another
model. Not chosen: **B**, every Codex action on Claude Opus. **C**, only the
implementor and the merge resolver on Claude Opus. **D**, B with the reviews
on Claude Fable. **E**, accept the `gpt-6.1-sol` review of pull request #740.

### 183. The stale skills on the workspace machines: B

Decided 2026-12-06, Cal: **B**. The machines link `~/.claude/skills` to a
stale clone, `~/.futex/skills`. Each brief tells its orchestrator to
fast-forward the `Firna-AI/skills` checkout to `origin/main`, read each
shared skill from it, and give that path in each delegate prompt. Not
chosen: **A**, a fix of the machine setup. **C**, a pull in
`~/.futex/skills` on each machine.

### 184. A faster plan: D

Decided 2026-12-06, Cal: **D**.

- Milestone 8 starts now, beside Milestone 19. Its pool refusal waits for
  Milestone 19.
- The plan `mokly-connect` runs its Milestones 12 and 13 now, so that the
  sandbox milestones can start sooner.
- A code milestone gets one review round. A second round runs only after a
  fix of a High finding. This changes the review rounds of decision 181 C.
- Cal answered the open items in one pass on 2026-12-06.

Not chosen: **A**, keep the process. **B**, only the parallel start. **C**,
B and one review round, with no answers in one pass.

### 185. What needs Cal's answer: the plan and unshipped work

Decided 2026-12-08, Cal, as a standing rule beside decision 181 C:

- The plan is the agents' tool to track their work. An agent changes it
  freely as it learns, and a change of the plan needs no approval.
- An item that only changes work that is not on `origin/main` yet, such as
  a protocol page, a route or a rule that only an unmerged branch holds, is
  a normal fix or a design call, not a question. Before an agent asks Cal,
  it checks each "ask the user" line against `origin/main`.
- Cal still answers a new gate or rejection of shipped behaviour, a change
  of a stored format on `origin/main`, a change of the shared skills, a
  reversal of one of his decisions, and a change of output that
  `origin/main` ships.

Under this rule, the orchestrator settled these items on 2026-12-08 as
design calls, which Cal can reverse: 1500 F (Milestone 34); option B of the
`mokly-connect` follow-up item `host-origin-serialization-can-stop-round-tripping.md`
(the host origin rule checks its own written form again); option G of
`connect-start-loads-work-tree-code.md` (item 470); and item 218 B (no list
of host origins until a host needs one). The orchestrator's messages number
the first follow-up item 501, and the `mokly-connect` workspaces number it 500. Cal answered the other one, `cloud-app-origin-can-widen-the-framing-policy.md`,
with option D.

### 1100. No operator alert when Mokly keys fail: A

Decided 2026-12-08, Cal: **A**. The login store logs an error with a fixed text for each refusal report of a Mokly key, and a log-based alert policy in Terraform notifies the operators, as for a stopped overage report. A billing failure needs no alert of Mokly, because Anthropic's billing emails reach Cal, and the runbook of the Mokly keys says so. Not chosen: B to I, as below, and two options added on 2026-12-08 after the item was asked: J, a job that reads Anthropic's API key list with an Admin API key and alerts on a key that is not active or expires soon, and K, J plus a check of Anthropic's usage report against the turns on Mokly credits. The item as it was asked follows.

Asked 2026-12-06 by Milestone 8, whose TODO asks for this choice as a
decision. The options check of that day rewrote the root question, added
options F to I, and changed the recommendation from A to F. Its report is in
`.context/agents-panel/m8/reports/options-check-1100.md`.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** Milestone 8; `docs/protocol/cloud/model-gateway.md`, "Refused
  Logins"; `infra/terraform/environment/alerts.tf`.
- **Terms:**
  - **Mokly key:** one of Mokly's own Anthropic API keys. It pays for each
    turn on Mokly credits. The gateway holds it as a hidden login, and no
    pane shows it.
  - **Refusal report:** the gateway's call to Mokly's login store when a
    provider refuses a login until its owner acts. For an API key, only an
    HTTP 401 gives a report.
- **Background:**
  - Decision 403 C: Mokly marks a member's or a workspace's refused login,
    the Agents panes show the mark, and the login order skips it.
  - Every turn that no personal or workspace login serves runs on a Mokly
    key: each trial credit on Free and each Team pool (decisions 11, 13 and
    14).
  - The gateway reports a refused Mokly key as it reports any login. No
    member owns the key, so no pane shows a mark and nobody replaces it.
  - Other failures of Mokly's provider account stop the same turns with no
    refusal report: a billing failure (HTTP 402), a spend limit, a
    permission error, or a rate limit.
  - Log-based alert policies in Terraform already notify the operators of
    dead letters, and the Milestone 19 branch adds one when an overage
    report stops (decision 502 F).
- **Problem:** No rule says how an operator learns that Anthropic refused a
  Mokly key, or that Mokly's provider account stopped serving.
- **Impact if no action:** Each turn on Mokly credits fails, in every
  workspace, until a member's complaint reaches an operator.
- **Root question:** How does an operator learn at once that turns on Mokly
  credits fail at the provider, for a cause that only Mokly can fix? The
  options check of 2026-12-06 rewrote this question from the refusal of a
  key alone.
- **Options:**
  - **A.** The login store logs an error with a fixed text for each refusal
    report of a Mokly key, and a log-based alert policy in Terraform
    notifies the operators, as for a stopped overage report. Effort: Small.
  - **B.** A, plus a mark on the Mokly key. While the key is marked, the
    login order counts Mokly credits as none, so a member without a login
    sees the no-login notice in place of a failed turn. Effort: Medium.
  - **C.** A, plus a second Mokly key. While one key is marked, the gateway
    serves Mokly credits with the other key, so turns go on while an
    operator replaces the refused key. Effort: Medium.
  - **D.** The API emails an operator address at the first refusal of each
    Mokly key. Effort: Medium.
  - **E.** A status command of the API lists each Mokly key with its mark,
    and the monthly usage runbook runs it. Alone it finds a refused key up
    to a month late, so it serves only as a step of another option's
    runbook. Effort: Small.
  - **F.** A, plus an alert on the outcome. A status job every five minutes
    counts the turns on Mokly credits that ended with no usage record, and a
    log-based alert fires when the count passes a small threshold. It finds
    each cause: a refused key, a billing failure, a permission error, a rate
    limit or a gateway fault. It drops the assumption that the refusal
    report is the signal (the TODO's words). It fires after a few failed
    turns, not at the first, and its count needs the turn ends of
    Milestone 11. Effort: Medium.
  - **G.** A, plus the provider account's own guards against a billing
    failure: automatic credit reload, a spend limit above the expected
    month, and the provider's billing emails to an operator address. The
    runbook records each setting. An operator sets them in the provider's
    console, outside Terraform, and they cover only a refused key and
    billing. Effort: Small.
  - **H.** A timed job sends one small request with each Mokly key, and a
    log-based alert fires when the provider refuses it. It finds a refused
    key or a billing failure also while no turn runs. Each run costs a
    fraction of a US cent, and a provider outage also fires the alert.
    Effort: Medium.
  - **I.** An agent-runner change gives the usage sink a record of each
    failed answer of a metered login, with its HTTP status, and Mokly logs a
    fixed text for a lasting status of a Mokly key beside the line of A. It
    changes an agent-runner rule and needs a new pin. Effort: Large.
- **Left out:**
  - A mark that only a database read shows, because nobody reads it in
    time.
  - Workload identity federation in place of a stored Mokly key, because a
    billing failure still stops every turn with no alert, and it needs a new
    credential kind in agent-runner.
- **Wider fix:** F. It alerts on the outcome, so it still works when the
  failure changes shape. A to E and I must know the status that failed.
- **Previous examples:** The dead-letter alerts in
  `infra/terraform/environment/alerts.tf`, and the stopped overage report of
  decision 502 F.
- **Related:** Decision 403 C marks the logins of members and workspaces.
  The usage-sink TODO of Milestone 8 adds the Mokly keys and builds the
  answer.
- **Recommendation:** F. A sees only a 401, so it misses a billing failure
  or a spend limit of the account that pays for Mokly credits, and F keeps
  A's line and adds an alert that works for any cause. The runbook of F can
  record the settings of G, which need no code. The first recommendation
  was A.
- **Action:** ask the user, because the plan's TODO asks for this choice as
  a decision, and it adds behaviour at a boundary that no requirement
  covers.

### 1200. The refusal of a start on a project that Mokly cannot push to: E

Decided 2026-12-08, Cal: **E**. Both start routes answer `permission-denied` on a project that fails the shared repository access rule, as they do for a caller without GitHub, and the clone of Milestone 9 checks the same rule and logs the cause. Not chosen: A alone, B, C and D, as below. The item as it was asked follows.

Asked 2026-12-08 by Milestone 32, whose TODO asks for this choice as a
decision. The options check of that day rewrote the root question and named
the shared assumptions. It also added options D and E, and changed the
recommendation from A to E. Its report is in
`.context/agents-panel/m32/options-check-1200.md`.

- **Severity:** Low. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:**
  - `crates/mkc-api/src/agent_sessions/starts.rs`, the function `admit`.
  - `crates/mkc-publications/src/build_eligibility.rs`.
  - `docs/protocol/cloud/agent-sessions-routes.md`.
  - `docs/protocol/cloud/github-app.md`, section "Repository Access", which
    states the rule.
  - `docs/protocol/cloud/rest-api.md`, section "Reason Catalogue".
  - Milestones 9 and 32 of this plan.
- **Terms:**
  - **Linked repository:** the GitHub repository that a project names from
    its creation with a `repositoryId`.
  - **Installation:** the GitHub App installed on one GitHub account and
    bound to one Mokly workspace. GitHub can suspend it, and an admin can
    disconnect it in Mokly.
- **Background:**
  - Decision 152 A: a project with no linked repository, or no installation
    of the App on it, shows no + and no Agent tab. Not chosen there: **B**, a
    dialog that names what is missing, and **C**, a refusal with a new code.
  - The item of 2026-12-03 offered three answers for the API: no check,
    `builds-unavailable` or a new code. Cal answered a reworded item about
    the panel only. So no decision settles the API's answer.
  - The two start routes check the sign-in, CSRF, the body, member access,
    the role, the Free rule, the caller's GitHub account and the pool. They
    do not check the repository.
  - A caller without a connected GitHub account gets `permission-denied`, by
    the design call of 2026-12-04, because the panel never offers that start.
  - A build on a project without installation access gets
    `builds-unavailable`, `failed-precondition`, 400. Builds hold that rule
    in `BuildEligibility::access`, behind their own settings check.
  - The design calls of Milestone 32 put the rule in one function, which
    builds share. The project read serves its result to the app as
    `repositoryConnected`. The app then hides the + under decision 152 A.
  - Without a check, a start on such a project makes the branch, the session
    and the message. The sandbox's clone of Milestone 9 fails later. The
    clone also runs for the new sandbox of a lost branch.
- **Problem:** No rule says what the API answers when a start reaches a
  project that Mokly cannot push to. Only a stale app, a race with a removed
  installation, or a direct API call meets it, because the panel hides the +.
- **Impact if no action:** The start makes records for a branch that can
  never run. Its first message then fails at the clone with no clear cause.
- **Root question:** How does Mokly stop agent work on a project with no
  usable App installation? No branch must fail its clone without a clear
  cause. The options check rewrote the question from the refusal at the start
  alone, because the clone also runs after the start.
- **Shared assumptions:**
  - The panel hides the + on such a project. Source: decision 152 A. Kept.
  - A project that passes the rule is one that Mokly can push to. Source:
    the title of decision 152. It does not fully hold. A user token pushes
    only where the App and the member can both write. An installation keeps
    Contents read until its owner accepts the new permission. Kept, because
    the rule guards the clone, and a turn shows a refused push.
  - The rule: a linked repository that an installation still selects, on
    an installation that is connected, not suspended and bound to the
    project's workspace. Source: `github-app.md` and the build rule.
- **Options:**
  - **A.** Both starts answer `permission-denied`, 403, as for a caller
    without a GitHub account. No new reason. A direct client cannot tell
    this cause from a missing role. Effort: Small.
  - **B.** Widen `builds-unavailable` to the two start routes. No new
    reason, and its code `failed-precondition` says that the project lacks
    something. Its name and the app's copy say builds, so a client reads a
    wrong cause. Effort: Small.
  - **C.** A new reason, `repository-unavailable`, `failed-precondition`,
    400, with no data. A client can name the cause. It adds a catalogue
    entry that no panel shows, close to the refusal that decision 152 did
    not choose. Effort: Small.
  - **D.** No refusal at the start routes. The sandbox start of Milestone 9
    checks the rule before it asks for the clone token. The log names the
    cause, as for a start branch that no longer exists. No rejection, and it
    covers access that goes away after the start. A stale app or a direct
    call leaves an agent branch that no route deletes. On a project with no
    link, the branch selector lists that branch for good. Effort: Small.
  - **E.** A and D together on the shared rule. Both starts answer
    `permission-denied` when the rule fails. The sandbox start of Milestone
    9 takes its clone installation from the same rule. It names the cause in
    the log when the rule fails. B's or C's answer also fits E. Effort:
    Small, because Milestone 32 builds the shared rule.
- **Left out:**
  - `not-found`, because the caller has member access and reads the project.
  - `operation-unavailable`, because it says that the deployment lacks a
    setting and that a retry can help. The app then says that the feature
    opens soon.
  - No check at all, because the clone then fails with no cause. D keeps
    that saving and names the cause.
  - One shared agent refusal with a cause in its data, because decision
    150 D chose a reason of its own for the limit.
  - The rule through `buildsAvailable`, because that field also needs the
    build settings.
- **Wider fix:** E. One rule keeps the +, both starts, the clone and builds
  in agreement. A change of the rule then changes them all. The first pass
  said None.
- **Previous examples:** The design call of 2026-12-04 for a caller without
  GitHub, `permission-denied`. `builds-unavailable` for builds.
- **Recommendation:** E, with A's answer. One rule serves every place that
  needs it. A's answer keeps the treatment of decision 152 A, "as for a
  member without GitHub". The first pass recommended A.
- **Action:** ask the user, because it adds a rejection at the start routes,
  and the plan's TODO asks for this choice as a decision.

### 1300. Who pays for a session title: I

Decided 2026-12-08, Cal: **I**. Mokly pays for each title with a title key of its own, outside the pools and outside the login order of decision 14 A: the API calls Claude Haiku 5.5, with thinking off, when it stores the first message. After the last failed try, a refusal, or with no key, the title is the first line of the first message, cut to 60 characters. Not chosen: A, B, C, D, E, F, G and H, as below. The item as it was asked follows.

Asked 2026-12-08 by Milestone 35, whose title TODO needs a model login. The
options check of that day rewrote the root question, corrected the facts of
A, B and D, added options F to I, and changed the recommendation from B to
I. Its report is in `.context/agents-panel/m35/reports/options-check-1300.md`.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** Milestone 35;
  `docs/protocol/cloud/agent-sessions-names-and-tabs.md`, "Session Titles";
  `docs/protocol/cloud/agent-usage.md`.
- **Terms:**
  - **Title call:** one request to a small model that names a session from
    its first message, in three to five words.
  - **Mokly key:** one of Mokly's own Anthropic API keys. It pays for the
    turns on Mokly credits, and the gateway holds it as a hidden login.
- **Background:**
  - My call in decision 180 says that a small model names each session tab
    from its first message. `agent-sessions-names-and-tabs.md` states it.
    Until then, the tab says Untitled.
  - Decision 14 A orders the logins of each turn: the starter's personal
    login, then the workspace login, then Mokly credits. Decision 49 A
    gives its reason: Mokly pays for model use only when nobody has a login.
  - A title call is not a turn. It runs once for each session, outside the
    agent, and no decision says which login pays for it.
  - The gateway admits only a turn token, and only from Claude Code: it
    refuses each request without Claude Code's markers with 403
    `model_client_not_allowed` (agent-runner `docs/credential-sidecar.md`,
    "Gateway routes"). A turn token exists only while a turn runs.
  - `agent-logins.md` says that Mokly credits go only through the gateway,
    and my call of Milestone 8 says that only a metered turn may use the
    Mokly keys.
  - The small Claude model is Claude Haiku 5.5, at $0.10 for each million
    input tokens and $0.50 for each million output tokens. With thinking
    off, a title call with 4,000 characters of the message costs about
    $0.00015. Haiku 5.5 thinks by default, and it can refuse with no
    fallback model.
  - Conductive names a new workspace with Cloudflare Workers AI, on the
    account of its own host. It rejected the member's login, because each
    title then spends the member's subscription and waits for the sandbox.
    It also rejected an operator's Claude key, because it sends each first
    message to another company, and names from the first words of the
    message, because they are weaker
    (`docs/protocol/workspace-and-session-names.md`).
- **Problem:** No rule says who pays for the call that names a session. So
  Milestone 35 cannot choose the login, the route or the moment of the call.
- **Impact if no action:** Every session tab stays Untitled. Open pull
  request has no title, because its title is the title of the branch's
  first session (the calls from the docs of Milestone 30).
- **Root question:** How does each session get a useful name from its first
  message, and who pays for that name and receives the message? The options
  check rewrote this question from "which account pays", because the first
  one set a time that no requirement states and left out who receives the
  message.
- **Options:**
  - **A.** The turn's login pays, in the order of decision 14 A, through the
    gateway with the first turn's token. The gateway refuses a request
    without Claude Code's markers, so the API must imitate Claude Code, for
    every kind of login. The name shows only after the sandbox starts and
    the first turn begins, and Milestone 11 builds the call. Effort: Large.
  - **B.** Mokly pays, outside the pools, with a key of its own for titles.
    The API sends one title call to Claude Haiku 5.5, with thinking off,
    when it stores the first message, so the name shows within seconds. No
    pool and no member's login pays. Mokly pays about $0.00015 for each
    session, with at most three tries. The title key stays apart from the
    Mokly keys, so the rules that Mokly credits go only through the gateway
    and that only a metered turn uses a Mokly key stay. A workspace whose
    logins are own endpoints sends no turn to Anthropic, so its first
    message reaches Anthropic only for the title. An operator puts the key
    in place, and without it sessions stay Untitled. Effort: Medium.
  - **C.** B, but the meter charges each title call to the workspace's pool
    as Mokly credits, or to the member's trial credit on Free. A workspace
    whose members use their own logins still spends pool credits on titles,
    and a spent pool leaves new sessions Untitled. It needs the meter of
    Milestone 19. Effort: Medium.
  - **D.** Mokly pays for a small model of another provider on its own
    account, such as Cloudflare Workers AI. The first message then goes to
    a company that sees no turn, so the legal pages change, and the API
    needs that provider's token. Effort: Medium.
  - **E.** No model call. The name is the first line of the first message,
    cut to 60 characters, as Conductive names its later sessions. Nobody
    pays, and the name shows at once. It reverses my call in decision 180
    that a small model names each session, and such names are weaker.
    Effort: Small.
  - **F.** The login order pays, through a direct call at the first message.
    The API sends the title call straight to the first usable login of
    decision 14 A: the starter's API key or own endpoint, then the
    workspace's, then a Mokly key. It skips a subscription token, because no
    recorded permission covers a call that does not come from Claude Code.
    The name shows within seconds, and the option follows the words of
    decision 49 A. A login then pays for a call that is not a turn, which
    `agent-logins.md` does not allow today, an own endpoint may not serve
    the small model, and Mokly's share still needs B's key. Effort: Large.
  - **G.** The agent names its own session in its first turn. The Mokly MCP
    server gets a tool that sets the title, and the instructions of a first
    turn tell Claude to call it first. `mokly connect` sends the title to
    the API as an extension event of the runner that it embeds. The turn's
    login pays, every kind of login works, and no new company gets the
    message. The name waits for the sandbox and the first turn, Claude can
    skip the tool, and the name no longer comes from a small model. It adds
    work to the plan `mokly-connect` and to Milestones 11 and 33, and the
    tool may count as a "session call" that decision 176 did not choose.
    Effort: Large.
  - **H.** Mokly pays for a small model of its own cloud host. The API sends
    the title call to a small model of Vertex AI in Mokly's Google Cloud
    project, signed in with the API's workload identity. Google Cloud is
    already a named provider, so only its purposes in the Privacy Policy
    change. No key is stored, and nothing waits for the Mokly keys. It needs
    a Terraform change that turns on Vertex AI and gives the API's service
    account its role, a one-time console step for a Claude model, and a
    check of the region that serves the model. Effort: Medium.
  - **I.** B, plus E's name as the fallback. While the call runs, the tab
    says Untitled. After the last failed try, after a refusal, or with no
    key, the name is the first line of the first message, cut to 60
    characters, and the API logs one warning. Every session then has a
    name, and Open pull request always has a title. The name is weaker when
    the model fails, and the "Untitled" rule changes for that case. Effort:
    Medium.
- **Left out:**
  - The member names each session, because each tab then stays Untitled
    until a member acts, which fails the goal.
  - A title from Claude's first reply, because E is better on every point.
- **Wider fix:** None, because no other model call outside a turn is
  planned.
- **Previous examples:** Conductive's
  `docs/protocol/workspace-and-session-names.md`, which names workspaces on
  its own host's account. Decision 14 A, which orders the logins of a turn.
- **Related:** Decision 1100 asks how an operator learns that a Mokly key
  fails, and B, C, H and I add one more call on Mokly's account. The open
  usage-sink TODO of Milestone 8 adds the Mokly keys to the gateway.
  [`plans/follow-ups/legal-pages-omit-three-providers.md`](https://github.com/mokly-ai/mokly/blob/d40a05cd51ff7ea73ada5cbff5a429e88c0beddc/plans/follow-ups/legal-pages-omit-three-providers.md) records that the
  legal pages name no model provider. Only E and I give every first session
  a title for Open pull request (`github-app-requests.md`).
- **Recommendation:** I. A name costs Mokly about a hundredth of a US cent,
  it shows while the sandbox starts, it spends no member's subscription, and
  its fallback names every session, which Open pull request needs. The first
  recommendation was B. The options check changed it to I. If Cal wants no
  stored key, H with the same fallback gives the same result.
- **Action:** ask the user, because no recorded decision says who pays for a
  title, and the recommended option pays outside the login order of
  decision 14 A, whose reason Cal confirmed in decision 49 A.

### 1500. The refusals of Open pull request: F

Settled 2026-12-08 by the orchestrator of the plan as a design call under
rule 185, because the route is not on `origin/main`: **F**, as recommended.
Cal can reverse it. The route gives the reasons of E, a press that finds the
branch's open pull request answers it with 200, and a start branch that
GitHub deleted after its own pull request merged sends the new pull request
to that merged pull request's base. Not chosen: A to E, G and H, as below.
The design's "Calls from Open pull request (Milestone 34)" give the
mechanics. The item as it was asked follows.

Asked 2026-12-08 by Milestone 34, whose TODO asks for the reason codes of a
refused pull request as one decision. The options check of that day rewrote
the root question, found a seventh cause and four shared assumptions, added
options E to H, and changed the recommendation from D to F. Its report is in
`.context/agents-panel/m34/reports/options-check-1500.md`.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:**
  - `crates/mkc-api/src/agent_sessions/`, the route of Open pull request.
  - `crates/mkc-github/src/response.rs`, which drops the body of a 422.
  - `docs/protocol/cloud/github-app-requests.md`, section "Open Pull Request".
  - `docs/protocol/cloud/agent-sessions-routes.md`.
  - `docs/protocol/cloud/rest-api.md`, section "Reason Catalogue".
  - `docs/protocol/cloud/viewer-chrome-agent.md`, the branch line, for G.
- **Terms:**
  - **Open pull request route:**
    `POST /v1/projects/{projectId}/agent-branches/{branchId}/pull-request`. It
    opens the agent branch's pull request into its start branch with the
    GitHub token of the member who presses Open pull request.
  - **Kept grant:** the GitHub user token and refresh token that Mokly keeps
    sealed for a member since Milestone 32.
  - **Reason:** the machine-readable cause of a refused request. The reason
    catalogue of `rest-api.md` gives each reason its code, its HTTP status
    and its data.
- **Background:**
  - Decision 177 B puts Open pull request in the branch line of the Agent
    tab. The design calls of 2026-12-04 open the pull request into the start
    branch with the pressing member's token.
  - The route refuses a missing sign-in, CSRF, member access, the role and an
    unknown branch with the reasons that exist. A GitHub rate limit gets
    `rate-limited`, and a GitHub outage gets `unavailable`.
  - No reason names these seven causes:
    1. Mokly holds no GitHub token of the member that it can use, or GitHub
       refuses that token. Only a new GitHub sign-in helps.
    2. GitHub has no branch of that name. Claude did not push it yet, or
       GitHub deleted it.
    3. The agent branch already has an open pull request into its start
       branch.
    4. The agent branch has no commit that its start branch lacks.
    5. GitHub refuses the member's token on the repository, with HTTP 403 or
       HTTP 404. Mostly the member cannot see the repository.
    6. The project's repository fails the repository access rule, for
       example because the project has no linked repository.
    7. GitHub no longer has the start branch. GitHub can delete a member's
       branch after its pull request merges, and the mockups start an agent
       branch from `calummoore/sydney-v1`.
  - The panel offers Open pull request only while the branch read says that
    the branch is on GitHub and has no open pull request. So causes 2 and 3
    come from a race, such as a pull request that Claude opened with `gh`
    before Mokly stored it.
  - Normal use meets cause 4. The branch line can show "No commits yet"
    beside Open pull request, and a member can press after the pull request
    merged. After a squash or a rebase merge, GitHub opens a second pull
    request of the merged changes instead of a refusal.
  - GitHub refuses causes 2, 3, 4 and 7 with HTTP 422. Its answer names the
    field for causes 2 and 7. Only its message text tells cause 3 from cause
    4, and the API matches no message text. A read of the branch's open pull
    requests, or of GitHub's compare, tells them apart. `mkc-github` drops
    the body of a 422 today.
  - Until the answer, the route answers `permission-denied` for causes 1, 5
    and 6, and `internal-error` for causes 2, 3, 4 and 7. A GitHub 404 for
    cause 5 gives `not-found`.
- **Problem:** No rule says what the route answers for six of these causes.
  Decision 1200 E settles cause 6. The interim answers name no cause, and
  `internal-error` says that Mokly failed.
- **Impact if no action:** The panel cannot tell the member what to do. A
  press on a branch with no new commit shows an internal error.
- **Root question:** How does Open pull request give the member the agent
  branch's pull request, or the next step toward it? The options check
  rewrote the question, because a question that starts after a refusal hides
  the answers that need no refusal, such as the existing pull request of
  cause 3.
- **Shared assumptions:**
  - The route opens the pull request with the pressing member's own token.
    Source: the design call of 2026-12-04 and `github-app-requests.md`. Kept.
    A pull request of the App's bot would also let the member who asked for
    it approve it, which GitHub forbids to its author.
  - The panel shows Open pull request only while the branch read says that
    the branch is on GitHub and has no open pull request. Source:
    `viewer-chrome-agent.md`. Kept.
  - The panel also offers it beside "No commits yet", and again after a
    merged pull request. Source: `viewer-chrome-agent.md` and the design call
    of Milestone 34 that the panel links a pull request only while it is
    open. No reason covers a press that GitHub refuses, or a second pull
    request of merged changes. G drops it.
  - Cause 5 shares `permission-denied` with the role check. Source: the
    options. Kept, because the panel offers no press to a reviewer.
  - Cause 6 is the cause of decision 1200 at another route. Source: the
    repository access rule of `github-app.md`. Kept. Cal answered 1200 E on
    2026-12-08, so each option answers cause 6 with `permission-denied`, as a
    start does.
  - The start branch is always the base. Source: `agent-sessions.md`, whose
    reason is that the New branch dialog offers no other target. That reason
    is gone once GitHub deletes the start branch. F and H drop it.
  - A GitHub 404 keeps the generic answer `not-found`. Source: the code and
    the interim answers. At this route the branch exists, so a 404 says that
    the member's token cannot reach the repository. E to H drop it.
  - The API reads no GitHub message text. Source: `github-app-requests.md`,
    "never string matching arbitrary errors". Kept, because GitHub documents
    `resource`, `field` and `code`, not the text.
- **Options:**
  - **A.** One new reason, `pull-request-refused`, `failed-precondition`,
    400, with no data, for causes 2, 3 and 4. Causes 1 and 5 keep
    `permission-denied`. A client cannot tell the causes apart, so the panel
    gives one line for all of them. Effort: Small.
  - **B.** One new reason, `pull-request-refused`, `failed-precondition`,
    400, with `{cause}`. The cause is `sign-in`, `not-on-github`,
    `already-open` or `no-commits`, for causes 1 to 4. Cause 5 keeps
    `permission-denied`. One entry names many causes, as `build-ineligible`
    does. Effort: Medium.
  - **C.** A reason for each action of the member. `github-sign-in-required`,
    `failed-precondition`, 400, for cause 1. `pull-request-exists`,
    `already-exists`, 409, with `{number}`, for cause 3.
    `pull-request-no-commits`, `failed-precondition`, 400, for causes 2 and
    4, because the member's next step is the same for both: a push of a
    commit. Cause 5 keeps `permission-denied`. Effort: Medium.
  - **D.** C, but a press that finds an open pull request into the start
    branch answers that pull request, 200, in place of a refusal. A double
    press, or a pull request that Claude opened, then gives the member the
    pull request. Two new reasons. Effort: Medium.
  - **E.** D, with three changes. A third new reason,
    `start-branch-missing`, `failed-precondition`, 400, with no data, answers
    cause 7. A GitHub 404 at the create gets the answer of cause 5. The route
    names cause 4 only when GitHub's compare shows no commit that the start
    branch lacks, and any other 422 stays `internal-error`. `mkc-github` then
    keeps the `errors` list of a 422, and it gains a compare read and a read
    of the open pull requests of one head. Effort: Medium.
  - **F.** E, with one more rule. When GitHub deleted the start branch after a
    pull request from it merged, the route opens into the base of that
    merged pull request, as GitHub moves an open pull request when its base
    merges and goes. A start branch without such a merge gets
    `start-branch-missing`. The branch line still says "From {start branch}"
    while GitHub shows another base. After a squash merge of the start
    branch, the new pull request shows the start branch's changes again.
    Effort: Medium.
  - **G.** E, and the branch line offers Open pull request only while it
    shows a commit, no merged pull request holds the branch's tip, no stored
    push deleted the start branch, and the reader's `githubTokenUsable` is
    true. For the same facts, the route gives E's reasons before it asks
    GitHub, as Conductive's bar does with "No commits yet" and Merged. It
    changes `viewer-chrome-agent.md`, adds a merged state of the branch line
    with its mockup, and needs the commit facts of Milestone 11. Effort:
    Large.
  - **H.** E, and a push that deletes a start branch moves each agent branch
    from it to the default branch, with a line that says so, as Conductive's
    decision 304 does. It changes the push handler, stores the move, adds a
    state of the branch line with its mockup, and moves the sandbox's base. A
    start branch that never merged then puts its own commits in the pull
    request. Effort: Large.
- **Left out:**
  - The reasons that exist, for causes 2 to 4, because each
    `failed-precondition` reason names its own case, and `internal-error`
    says that Mokly failed.
  - `unauthenticated` for cause 1, because a client then reads that the
    Mokly session ended.
  - A read of the branch's commits on GitHub before each create, because it
    is E's compare read moved before the create. After a refusal, a press
    that succeeds costs no extra request, and the read cannot disagree with
    GitHub's answer.
  - No new reason, with the panel reading the branch and the session again
    after each refusal, because no read shows cause 4, and GitHub's events
    can reach Mokly after the press.
  - The default branch as the base for each start branch that GitHub
    deleted, because F follows GitHub's own rule and refuses a start branch
    that never merged.
  - GitHub's compare page in place of the route, because decision 177 B opens
    the pull request with one press. Conductive's decision 220 also rejected
    links to GitHub only.
  - The App's token in place of the member's token, for the reasons of the
    first shared assumption.
- **Wider fix:** None. This route is the only GitHub write with a member's
  token, so a shared mapping of such refusals would have one caller.
- **Previous examples:** `build-ineligible` gives one reason with a cause.
  Decision 150 D chose a reason of its own for the limit over one agent
  refusal with a cause.
- **Related:** Decision 1200 E answers `permission-denied` at the starts when
  the repository access rule fails. Each option answers cause 6 the same
  way.
- **Recommendation:** F. It keeps D's answers and E's fixes, and it gives the
  member the pull request when the start branch merged and GitHub then
  deleted it. The first draft recommended D. G best protects the member in
  normal use, and Milestone 13, which builds the branch line, can take its
  rule.
- **Action:** ask the user, because each option adds a refusal at a new route,
  and the plan's TODO asks for this choice as a decision.

### 2200. How the MCP server reads serve's build errors: F

Decided 2026-12-09, Cal: **F**. Serve answers a new JSON route under
`mokly-viewer/` with the number and the state of the newest rebuild, whether
a rebuild waits for its delay or runs, the views that wait for a first render,
the failed renders and their diagnostics, with a row in
`mokly-format-versions.md`. The build errors tool waits until serve settles,
up to about 60 seconds. `render_entry` and `list_entries` add one line when
the newest rebuild failed. A serve without the route gives "this serve cannot
report build errors", never "no errors". Not chosen: A to E and G to J, as
below. The serve part is the route `/mokly-viewer/build.json`, which #813
merged into `origin/main` as `37ad6166f`, with decision 2290 C. The tool part
is the design's calls of 2026-12-10. The item as it was asked follows.

Asked 2026-12-09 by Milestone 33, whose TODO asks the server to read serve's
build errors. Under rule 185 Cal answers it, because each option changes
output that `origin/main` ships or a decision of Cal. Until the answer, the
server has its other two tools. The options check of that day rewrote the
root question, added two shared assumptions and options F to I, corrected the
reasons of both left-out approaches, added three left-out approaches,
changed the wider fix from none to F, and changed the recommendation from A to
F. Its report is in `.context/agents-panel/m33/reports/options-check-2200.md`.
Review finding 2243 of the same day added option J, a shared assumption, and
the costs that several options share.

- **Severity:** High. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Docs or spec.
- **Location:**
  - `docs/protocol/mokly-mcp.md`: section "Build Errors", for each option; the
    opening paragraph, for C, D, E, H and I; section "Entry List", for F and
    J; section "Protocol", for H and I; section "Command", for I.
  - `docs/protocol/mokly-mcp-pictures.md`: section "Answer", for F and J;
    section "Browser", for I.
  - `docs/protocol/mokly-connect-agents.md`, section "Mokly MCP Server", for
    C, D, E, H and I.
  - `docs/protocol/mokly-viewer-namespace.md`, the routes under
    `mokly-viewer/`, for A, F, G, I and J.
  - `docs/protocol/mokly-format-versions.md`, a row for the new route of A, F,
    G and J.
  - `docs/protocol/mokly-serve-host.md`, section "JSON Reporter", and
    `docs/protocol/mokly-connect.md`, for B.
  - `docs/protocol/cloud/agent-sessions-sandbox.md`, section "The Mokly MCP
    Server", which C, D, E, H, I and J change.
- **Terms:**
  - **Serve origin:** the loopback address in `MOKLY_SERVE_ORIGIN`.
    `mokly connect` opens it and forwards each request on it to the current
    serve.
  - **Watched rebuild:** the new catalogue that serve prepares after a source
    edit. A failed rebuild leaves the last good catalogue in place.
  - **Settled:** no rebuild waits for its delay or runs, and no view of the
    current catalogue waits for its first render.
  - **JSON reporter:** the stdout mode of serve that writes one JSON line for
    each of its states. `mokly connect` reads it.
  - **Shipped check:** the command of the guide "Validate a catalogue",
    `npx mokly build --strict --no-changes --out {folder}`.
- **Background:**
  - Decision 176 A gives the server three abilities. It lists the catalogue's
    entries, renders a screen to a picture, and reads serve's build errors,
    so that Claude checks its work before it ends a turn. The section "The
    Mokly MCP Server" of `docs/protocol/cloud/agent-sessions-sandbox.md`
    records them as three tools, in the decision line that base commit
    `8906201c2` wrote on 2026-12-04.
  - `mokly-connect-agents.md` on `origin/main` says that the server reads the
    entries, the pictures and the build errors from serve, through the serve
    origin.
  - Serve writes a failed rebuild only to its terminal, and `mokly connect`
    copies that text to its own stderr. Over HTTP, serve keeps the index and
    the documents of the last good catalogue.
  - A document that fails to render answers 500 with the fixed text "The
    document could not be rendered. Try again." The cause stays on the
    terminal.
  - After a file change, serve waits 75 ms by default, then rebuilds, and
    then renders the changed views in the background. So a read soon after an
    edit can see the catalogue before the edit.
  - `mokly connect` runs the serve of the checkout's own CLI when that CLI
    accepts `--host-origin`. No published release does yet: release 0.26.0
    has no host-origin code.
  - This branch reaches `origin/main` only with the agents panel branch. So
    the serve part of A, B, F, G, I or J is in the next release only through
    its own earlier pull request. Without it, a checkout that pins the next
    release runs a serve without the new output. Only F and J then answer
    that this serve cannot report build errors. Under I, that serve has no MCP
    route.
- **Problem:** No output of serve that the server can read holds a build
  error, or tells whether serve has taken the newest edit. So the third tool
  has nothing to read, and a picture of `render_entry` gives no sign of a
  failed rebuild.
- **Impact if no action:** Claude cannot see that an edit broke the build. Its
  picture then shows the last good screen, which looks like a success.
- **Root question:** Before Claude ends a turn, how does it learn whether
  serve has taken its newest edit, and the cause when serve has not? The
  options check rewrote the question, because the first question skipped
  whether serve has finished with the edit.
- **Shared assumptions:**
  - The server reaches serve only through the serve origin. Source:
    `mokly-connect-agents.md`. Its reason holds, because that origin outlives
    each restart of serve. B, C, D, E and H drop it.
  - The tool gives the diagnostic text that serve prints. Source: the
    [terminal errors contract](../docs/protocol/mokly-terminal-errors.md).
    Kept, because a second wording of each error would drift. C, D and H give
    the same codes from another process, which can run another Mokly
    release.
  - The two other tools never report a failed rebuild. Source: the words
    "three tools" of the decision line of decision 176 A in
    `agent-sessions-sandbox.md`, and the Milestone 33 brief. Cal's answer
    names three abilities, not three tools. Its reason
    does not hold, because decision 176 A chose the purpose, "so that Claude
    checks its work", and not that one tool alone reports a failure. F drops
    it.
  - Serve keeps serving the last good catalogue after a failed rebuild.
    Source: `mokly-watch-runtime.md` and `mokly-shell-delivery.md`. Kept,
    because a broken edit must not blank the live stage or Browse.
  - Claude itself starts each read, by a tool call or by an instruction.
    Source: the options. It is not a requirement, because decision 176 A
    chose the purpose, not who starts the check. J drops it.
- **Options:**
  - **A.** Serve answers a new JSON route under `mokly-viewer/` with the state
    of its newest rebuild and its diagnostics, and the failed renders of the
    current catalogue with their diagnostics. The third tool reads it. It
    changes serve's routes and the route list of
    `mokly-viewer-namespace.md`, and the new route needs a row in
    `mokly-format-versions.md`. The agents panel can show the same state
    later. A read soon after an edit can still answer "no errors" for the
    catalogue before the edit. Effort: Medium.
  - **B.** Serve's JSON reporter writes a new state line for each failed
    rebuild, as the reporter's contract lets a later version do.
    `mokly connect` keeps the newest one and gives it to the server in a file
    of its private run folder. It changes the stdout of serve and the
    behaviour of `connect`, and it works only under `connect`. The reporter
    caps a line at 1,024 bytes, so most diagnostics do not fit. Serve writes
    nothing for a successful rebuild, so it also needs a line for each
    rebuild, or `connect` keeps an old failure after the fix. Effort: Medium.
  - **C.** The server prepares the catalogue itself at each call, as serve's
    start does: the configuration, the discovery and the validation, with a
    sidecar for a JavaScript catalogue. Serve does not change. Each call costs
    seconds or more, it reports no failed render, and its errors can differ
    from serve's own. It changes the rule that the server reads the build
    errors from serve. Effort: Large.
  - **D.** The tool runs the shipped check into a temporary folder and gives
    its failure. Serve does not change. Each call renders every view, which
    takes minutes and much memory for a large catalogue, beside serve. It
    changes the same rule as C. Effort: Small.
  - **E.** The server has no build errors tool in v1. It changes decision
    176 A. Effort: Small.
  - **F.** A, which cannot report a stale success. The route of A also gives
    the number and the state of the newest rebuild, whether a rebuild waits
    or runs, and the number of views of the current catalogue that have not
    rendered yet. The tool waits until serve settles, up to a bound such as
    60 seconds, and at the bound it answers with the work that still waits.
    `render_entry` and `list_entries` add one line when the newest rebuild
    failed: the picture shows the last good catalogue, with the diagnostic. A
    404 from the route means a serve without it: the tool then says that this
    serve cannot report build errors, never "no errors". While serve does not
    run, the tool names the shipped check. It costs the serve change of A, a
    version of the route in `mokly-format-versions.md`, and a little more
    serve state. When the serve part reaches `origin/main` before the next
    release, each serve that `connect` runs has it. Effort: Medium.
  - **G.** An active check. Serve answers a POST under `mokly-viewer/` that
    starts a rebuild through the watch queue, as the `r` shortcut does. It
    waits for that rebuild and for the renders of the views that it moved,
    then answers their result with the diagnostics. The answer covers each
    edit before the call, also with a slow file watcher or lost
    notifications. A route that starts work needs the guard of the render
    route and a row in `mokly-format-versions.md`, and each call adds a
    rebuild. Effort: Medium.
  - **H.** No third tool. The `initialize` instructions tell Claude to run the
    shipped check before it ends a turn that changed the catalogue. Serve and
    `connect` do not change. Each check renders every view, as D does, and
    `--strict` also fails on warnings that serve only prints. It changes
    decision 176 A, as E does, and it depends on Claude following an
    instruction. Effort: Small.
  - **I.** Serve is the MCP server. Serve answers MCP over HTTP at a route
    under `mokly-viewer/` and reads its build state in its own process, so
    the state needs no JSON contract. `connect` registers that route. It
    reverses the design calls of 2026-12-09 and the rule that the server is a
    command of the `mokly` binary, brings Chromium into serve, needs the
    guard of the render route, and ties each tool to the CLI that the
    checkout pins. Effort: Large.
  - **J.** F, with an end-of-turn hook. At the end of each turn, a Stop hook
    of Claude reads the route of F. While serve has not taken the newest
    edit, or its newest rebuild failed, the hook keeps the turn open with the
    diagnostic, up to a bound. So the check does not depend on Claude
    following an instruction. The pinned agent runner registers only its own
    Stop hook, and its settings have no field for another one, so J needs a
    change in `Firna-AI/agent-runner` or a hook in the checkout's own Claude
    settings, which the runner loads. Effort: Large.
- **Left out:**
  - The copy of serve's stderr that `connect` writes. It fails the goal:
    serve writes nothing for a successful rebuild in plain and JSON mode, so
    the copy cannot show that a later edit fixed a failure, or that a rebuild
    still runs. The first draft's reasons did not hold, because `connect`
    already reads that stream and plain mode is the automation contract.
  - A field in the catalogue index. It breaks a rule that stays: a failed
    rebuild publishes nothing, so each failure would need a publication and
    each reader would fetch the index and the details again. F is better on
    every point. The first draft's reason did not hold, because an optional
    field keeps index v10.
  - The diagnostic in the 500 answer of a failed document. It fails the goal
    alone, because a failed rebuild keeps serving the last good documents
    with 200.
  - The live descriptor `live.json`. F is better on every point: the
    descriptor holds the render capability only, and the shell reads it
    again only when the render generation changes, which a failed rebuild
    does not change.
  - A message on the event stream of serve. It suits a page that follows
    serve, not a tool call that reads once. F can add one later for the live
    stage.
- **Wider fix:** F. Each reader of serve without a terminal, such as the MCP
  tools and the live stage, sees the last good catalogue as current. One
  serve route serves each such reader. B, C, D and H serve only the agent.
- **Previous examples:** None found.
- **Recommendation:** F. It is A with a wait until serve settles and the
  failed state in each tool, so that no tool reports a success for an edit
  that serve has not taken. The first draft recommended A. J best guards
  against an agent that skips the check, at the cost of a runner change.
- **Action:** ask the user, because a TODO of this branch waits for the
  answer, and each option changes output that `origin/main` ships or a
  decision of Cal.

### 2141. The egress rule of branch sandboxes: A

Decided 2026-12-09, Cal: **A**. `agent-sessions-sandbox.md`, "Network
Reach", states the current rule: public egress, the sandbox provider's own
hardening and deny rules, the E2B adapter's private, loopback, link-local
and metadata denies, and the fixed deny list of three ranges, while the
operator list `MKC_E2B_DENIED_DESTINATIONS` applies to build sandboxes only.
Reason, from Cal's answer: the sandbox providers already have their own
hardening and deny rules, so local rules would only add extra safety. Not
chosen now: **B**, the operator list for branch sandboxes too. **C**, a list
of their own. **D**, one owner of the list for every kind of sandbox. **E**,
an allow list through an egress proxy. B and D stay in
`plans/follow-ups/branch-sandbox-egress-skips-operator-deny-list.md` as
optional extra safety, with the outcome decide after merge.

### 2290. Hosted views that fail the probe look healthy: C

Decided 2026-12-09, Cal: **C**. With a host origin, one settle function is the
only writer of the usage and the render result of a view, and it checks the
frame probe first. A refusal writes `unavailable` usage and a failed render,
so the build state, the usage and the answer of the view agree, and serve
prints the refusal when the background pass reaches the view. Not chosen:
**A**, keep the code and state that a refusal fails only the delivery; **B**,
the probe check in each render path; **D**, a rejection of the reserved
attributes in every render; **E**, a hosted copy without the reserved
attributes; **F**, a bounded cache of checked hosted documents; **G**, a
refusal recorded in the build state only. The review of the serve build state
route (#813) found the item. #813 built C and merged into `origin/main` as
`37ad6166f`, and it deleted the follow-up item
`hosted-probe-rejection-keeps-ready-usage.md`, which held the problem since
review item 342 of 2026-12-05.

### 2700. The Agent tab's phone sheet: F, a design call

Decided 2026-12-09 by the plan's orchestrator: **F**, as a design call under
rule 185, which Cal can reverse. Reason: F only adds an optional sheet height
to `ViewerHostTab`, a type that only the plan branch has, and one method to
`MoklyViewerHandle`. A host that uses neither sees the sheet exactly as on
`origin/main`, so no shipped output changes. Conditions: both additions stay
optional, `mokly-viewer-api.md` and `mokly-shell-device-chrome.md` state them
as new behaviour only for a host that uses them, a viewer test holds that the
default stays compact and closed, and the plan records which notices expand
the sheet, with the sign-in notice over another member's session settled as
a design call (call 2713). Not chosen: **A**, **B**, **C**, **D**, **E** and
**G**. The item below stays as the record.

Asked 2026-12-09 by Milestone 13, whose TODO asks for this proposal. Under
rule 185 Cal answers it: each option that keeps the rule changes the sheet
store or the handle of `@mokly/viewer`, which `origin/main` ships, and the
brief of Milestone 13 names that store as such. Until the answer, the Agent
tab's sheet opens at its compact height, as every sheet of the viewer does,
and after Create on a phone the dock names the Agent tab with the sheet
closed. The options check of 2026-12-09 rewrote the root question to cover
the sheet after Create, added options E, F and G, corrected the effort of A,
and changed the recommendation from A to F. Its report is in
`.context/agents-panel/m13/reports/options-check-2700.md`.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Docs or spec.
- **Location:** `packages/viewer/src/shell/sheets.tsx` and
  `packages/viewer/src/shell/store_actions.ts` (the store opens each sheet
  at its compact height), `packages/viewer/src/shell/store_panel_tab.ts` (a
  tab that the host names selects the tab and opens no sheet),
  `packages/viewer/src/host/types.ts` (`ViewerHostTab` and
  `MoklyViewerHandle`), `docs/protocol/mokly-viewer-api.md` (section "Host
  Tab"), `docs/protocol/mokly-shell-device-chrome.md` (section "Compact
  Layout", which `origin/main` ships) and
  `docs/protocol/cloud/viewer-chrome-agent.md` (sections "New Branch" and
  "The Agent Tab").
- **Terms:**
  - **Sheet:** on a phone, the viewer draws the right panel as a bottom
    sheet. At its compact height, 64% of the area, a strip of the stage
    stays visible above it. At its expanded height, 88%, it covers most of
    the screen.
  - **Sheet store:** the state of `@mokly/viewer` that says which sheet is
    open and whether it is expanded.
  - **Host tab:** the one tab that a host adds to the right panel, through
    the `hostTab` slot of `MoklyViewer`. The cloud's Agent tab is one.
- **Background:**
  - `viewer-chrome-agent.md` says that the Agent tab's sheet opens at its
    compact height, and at its expanded height where a notice or a refusal
    stands under the log. It also says that after Create the viewer shows the
    new branch, and the Agent tab shows its first session.
  - The store opens every sheet at its compact height. Only the reader's
    drag or the grabber expands it. `origin/main` also lowers an expanded
    panel sheet when the reader selects something
    (`packages/viewer/src/shell/use_sheet_pan.ts`).
  - The host tab gives the viewer its id, label, glyph, content and width,
    and nothing about the sheet. When the host names a tab through
    `panelTab`, the viewer selects it but opens no sheet on a phone. The
    host tab and its width are on the plan branch only. The sheet store and
    the handle are on `origin/main`.
  - The expanded rule came from a design call of 2026-12-02, made while the
    panel filled `sidePanel` and the app held its own sheet. Decision 30 C
    then moved the panel into the viewer's right panel and kept the rule.
- **Problem:** On a phone, the app cannot open the Agent tab's sheet at its
  expanded height where a notice under the log needs the room, and it cannot
  open the sheet at all after Create.
- **Impact if no action:** A notice, such as the sign-in notice, a spent
  notice or the limit refusal, crowds the log into a thin strip until the
  reader drags the sheet up. After Create, the reader must tap the dock to
  see the new session. The drawings show both differently, so the product
  and the drawings differ.
- **Root question:** On a phone, how does the reader see the Agent tab, and
  enough of its log, when the tab needs it: after Create, and while a notice
  stands under the log?
- **Options:**
  - **A.** `ViewerHostTab` gains an optional sheet height, compact or
    expanded. While the host tab is current, the viewer opens the right
    panel's sheet at that height, and expands an open sheet when the value
    turns to expanded. The reader can still drag it. Every other tab keeps
    its behaviour. The sheet stays closed after Create. Effort: Medium.
  - **B.** `MoklyViewer` gains a controlled sheet: props that name whether
    the right panel's sheet is open and expanded, as `panelTab` names the
    tab. The host then keeps the sheet's state for every tab, also under the
    rules that `origin/main` ships. Effort: Medium.
  - **C.** Drop the rule: the Agent tab's sheet opens at its compact height,
    as every sheet does, and the reader drags it up. Change
    `viewer-chrome-agent.md` and the drawings that show the sheet expanded.
    Effort: Small.
  - **D.** `MoklyViewerHandle` gains a method that expands the right panel's
    sheet, which the host calls when a notice shows. The host must then know
    when the sheet is open. Effort: Small.
  - **E.** Keep the compact sheet, and fit the notices to it on a phone:
    each notice under the log takes a short form below the layout
    breakpoint, and the limit refusal folds its rows into one line that
    opens them. Change the `@mokly/ui` notice parts, their phone drawings and
    `viewer-chrome-agent.md`. The reader sees fewer of the words that help
    the reader act. Effort: Medium.
  - **F.** Do A, and add one method to `MoklyViewerHandle` that opens the
    right panel's sheet in the compact layout, at the height that A gives
    while the host tab is current. The app calls it after Create. Each rule
    goes into `mokly-viewer-api.md` and `mokly-shell-device-chrome.md`, with
    its test. Effort: Medium.
  - **G.** Do C, and also drop the open after Create on a phone. The sheet
    keeps the state that the reader left, and the dock names the Agent tab.
    Change the sentence on Create in `viewer-chrome-agent.md` for a phone,
    and the phone drawing of the start. Effort: Small.
- **Left out:**
  - A sheet of the app's own over the viewer, because it breaks decision 30
    C: the Agent tab is a tab of the right panel, whose sheet and dock hold
    it on a phone.
  - A viewer that keeps the reader's last sheet height, because the first
    notice still opens compact, and the expanded sheet then stays while a
    turn changes the screens.
  - A taller compact height, because it makes the strip of the stage smaller
    at all times, also while Claude changes the screens.
  - A sheet that opens when the host names the tab through `panelTab`,
    because it fails when the Agent tab is already current.
  - A viewer that finds the notice in the slot, because the shell never
    reads a slot's content.
  - Change nothing, because the product then differs from the doc and the
    drawings.
- **Wider fix:** F. The class is "the app cannot control the phone sheet of
  its own tab", with two cases here. B also covers the class, but it gives
  every sheet rule of the viewer to the host.
- **Previous examples:** decision 72 B, which decision 180 replaced: its
  Agent control had to open the sheet on a phone.
- **Related:** [`plans/follow-ups/agent-reader-line-sheet-height.md`](https://github.com/mokly-ai/mokly/blob/5d5e796008b99bd653de1fecc5c6c5ba43dfae39/plans/follow-ups/agent-reader-line-sheet-height.md) asks
  whether the line "{starter} runs this session." expands the sheet, and
  [`plans/follow-ups/agent-sheet-height-rule-untested.md`](https://github.com/mokly-ai/mokly/blob/5d5e796008b99bd653de1fecc5c6c5ba43dfae39/plans/follow-ups/agent-sheet-height-rule-untested.md) asks for a test of
  the rule. Both wait for this answer. C, E and G make the first moot. Under
  A, D or F the answer also names the notices that expand the sheet: the
  sign-in notice over another member's session stands while that member's
  turn changes the stage, where the compact height's own reason applies.
- **Recommendation:** F. It is A plus the one handle method that the sheet
  after Create needs, so one answer on the shipped sheet store closes both
  cases. The first recommendation was A, which leaves the sheet closed after
  Create. If the sheet may stay closed after Create, A is the best option.
- **Action:** ask the user, because a TODO of this branch waits for the
  answer, and the brief asks Cal to answer each change of the shipped sheet
  store and handle of `@mokly/viewer`.

### 2715. Focus style of package parts in a host slot: A, a design call

Decided 2026-12-09 by the plan's orchestrator: **A**, as a design call under
rule 185, which Cal can reverse. Reason: nothing on `origin/main` places a
package part in a host slot, so no shipped drawing or screen changes. A only
states the case that the two sentences of `design-tokens.md` did not foresee,
and it matches call 2701. Conditions: the exemption keys on the documented
`mbk-reset` class only, `design-tokens.md` and `mockup-verification.md` state
the rule once each, and the policy test keeps failing for a cloud element in
a slot that lacks the shared outline, with a case that proves it. Not chosen:
**B**. The item below stays as the record.

Asked 2026-12-09 by Milestone 13. The redrawn Agent tab drawings found that
the shared focus rule and the catalogue's focus policy want the cloud's
outline on the package parts that the cloud now places in the `hostTab`
slot. Until the answer, the drawings and the app keep the package's glow,
and the mockup disk suite fails on the Agent tab pages.

- **Severity:** High. **Effort:** Small.
- **Source:** Implementation.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/design-tokens.md` ("Radius, elevation
  and focus"), `docs/protocol/cloud/mockup-verification.md` ("Disk and HTTP
  smoke"), `docs/mockups/styles/base.css` (the shared focus rule),
  `docs/mockups/src/_tests_/focus-policy.ts` and `responsive.spec.ts`.
- **Background:**
  - `design-tokens.md` on `origin/main` says that the viewer drawings'
    `@mokly/ui` parts keep the package's focus treatment, and that the
    content that the cloud places in their host slots takes the shared rule.
  - The shared rule and the policy test identify package parts by place:
    inside the viewer and outside every slot.
  - Call 2701 put the Agent tab's parts in `@mokly/ui`, and the cloud places
    them in the `hostTab` slot, so the two sentences conflict for the first
    time. The log region, with `tabindex="0"`, draws the package's glow in
    the drawings and in the app.
  - Nothing on `origin/main` places a package part in a host slot.
- **Problem:** The policy test wants the cloud outline on the package parts
  in the Agent tab, and they draw the package's glow.
- **Impact if no action:** The mockup disk and responsive suites fail on
  every Agent tab page.
- **Root question:** Which focus treatment does a package part take when the
  cloud places it in a host slot?
- **Options:**
  - **A.** A package part keeps the package's glow everywhere, also in a
    host slot. The shared rule and the policy test also exempt each element
    with the package's documented reset class `mbk-reset`, and both pages
    say so. Effort: Small.
  - **B.** The cloud outline wins in a host slot. The cloud adds a stronger
    rule that reaches into the package's elements by class and turns off
    their glow, in the drawings and in the app. Effort: Small.
- **Left out:** A focus prop on each package part, because the package draws
  one look, and the prop only moves the rule of B into the package.
- **Wider fix:** A, because it honours a marker that the package documents.
- **Previous examples:** None found.
- **Recommendation:** A. It matches call 2701 and what the app draws, and B
  makes the host restyle the package's elements by class.
- **Action:** ask the user, because the gate fails until the answer, and A
  changes the wording of a requirement that `origin/main` ships, while no
  shipped output changes.

### 2741. The start right of a member by grant: A, a design call

Decided 2026-12-10 by the plan's orchestrator: **A**, as a design call under
rule 185, which Cal can reverse. Reason: A adds one capability field to the
project read and changes nothing that the read already returns, so no shipped
output, refusal or stored format changes. Conditions: the server takes the
capability from `can_start`, its name follows the other capabilities, such as
`canStartAgents`, `memberAccess` counts it so that a member by grant skips the
probe, `rest-api.md`, `agent-sessions.md` ("Roles") and the OpenAPI document
state it, and a test with builds off and branch sandboxes on covers a member
by a direct grant and a workspace reviewer that a grant raises to member. Not
chosen: **B**, **C** and **E**. **D** goes further: its member-access
capability changes which build controls a reviewer with a direct grant sees,
which is shipped behaviour, so its remainder stays `decide after merge` in
the follow-up item `project-read-hides-role-from-grant-readers.md`. The item
below stays as the record.

Asked 2026-12-10 by Milestone 13, from finding 2741 of its second review
round.

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium.
- **Source:** Review.
- **Category:** Product bug.
- **Location:** `packages/app/src/viewer/agent-access.ts` (the start rule),
  `packages/app/src/viewer/member-access.ts` (`memberAccess`),
  `crates/mkc-api/src/platform/projection.rs` (the project read's
  capabilities) and `crates/mkc-api/src/agent_sessions/admission.rs`
  (`can_start`).
- **Terms:**
  - **Direct project grant:** a role on one project that a reader holds
    without a role in its workspace.
  - **Effective project role:** the role that the API applies: the higher of
    the workspace role and the project grant.
  - **Probe:** the read of the member-only session list of the shown branch,
    which the app makes when no other read proves that the reader has member
    access.
- **Background:**
  - The API lets a reader with the effective role member or above start
    agent work.
  - The app offered a start only when `canAdmin` or `canRequestBuilds` was
    true, or when the workspace role was above reviewer.
  - `canRequestBuilds` is false for every reader when cloud builds are off.
  - A deployment configures cloud builds and branch sandboxes separately.
- **Problem:** With cloud builds off and branch sandboxes on, a member by a
  direct project grant got the read-only Agent tab and no +, although the API
  accepts the start of that reader.
- **Impact if no action:** That member cannot start a branch, add a
  session, or use their own composer in the viewer while builds are off.
- **Root question:** How does the viewer learn what the API lets a reader do
  in the project, without guessing it from build rights or the workspace
  role: read agent branches and builds, or also start agent work?
- **Options:**
  - **A.** Add an agent-start capability to the project read, from
    `can_start`. `memberAccess` counts it. Effort: Medium.
  - **B.** Return the effective project role in the project read, and use it
    for every role-based viewer control. Effort: Large.
  - **C.** Add a separate agent-access read with the read and write rights.
    Effort: Large.
  - **D.** Add two capabilities to the project read: member access, true for
    any effective role, and the agent start. A is the first half of D.
    Effort: Large.
  - **E.** Keep the read-only tab, and state the limit in
    `agent-sessions.md` ("Roles"). Effort: Small.
- **Left out:** A successful probe as write access, and write controls with
  a fallback on `permission-denied`, because both offer writes to reviewers.
  A refusal of branch sandboxes without builds, because it adds a rejection.
  C, because A is better on every point.
- **Wider fix:** D.
- **Previous examples:** Finding 2732 of the same branch, which the probe
  fixed, and `plans/follow-ups/project-read-hides-role-from-grant-readers.md`.
- **Recommendation:** A. One server fact gives the exact start right at
  Medium effort.
- **Action:** ask the user, because the severity is High and A adds a field
  to the project read, an API on `origin/main`.

### 2790. Create can open a missing screen: E, a design call

Decided 2026-12-10 by the plan's orchestrator: **E**, as a design call under
rule 185, which Cal can reverse. Reason: E changes only app code and the
branch-only page `viewer-chrome-new-branch.md`, so no shipped output and no
rule on `origin/main` changes, and the missing-screen case gets a stated
requirement before the merge into `main`. Conditions: the app keeps its
request to open the Agent tab until the tab's content mounts, then names the
tab and calls `showPanel()`; a start from the catalogue's home follows the
same rule, in place of call 2769; `viewer-chrome-new-branch.md` says "once
the new branch shows an entry"; a test of a start branch whose catalogue
lacks the carried screen and a test of a start from home each fail without
the fix. Not chosen now: **C**, the right panel without an entry while the
host tab is current, the wider fix, which rewrites a rule of
`mokly-shell-design.md` on `origin/main` and needs drawings first, so it stays
`decide after merge` in the follow-up item `create-opens-a-missing-screen.md`
with **A** and **B**, which change the not-found rule on `origin/main`. **D**,
because a start from another branch would lose the screen also when that
branch has it. The item below stays as the record.

Asked 2026-12-10 by Milestone 13, from finding 2790 of its review round 4.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Review.
- **Category:** Docs or spec.
- **Location:** `packages/app/src/viewer/agent/use-viewer-agent.tsx` (after a
  start, the app names the Agent tab and calls `showPanel()` once),
  `packages/viewer/src/viewer/host_bridge_handle.ts` (`showPanel` opens the
  sheet only while an entry shows) and
  `docs/protocol/cloud/viewer-chrome-new-branch.md` (the screen after Create).
- **Terms:**
  - **Entry:** a screen or a component that the stage shows. The right panel,
    and so the Agent tab, shows only beside an entry.
- **Background:**
  - Call 2767 carries the reader's screen to the new branch after Create.
  - Start from can pick a branch whose catalogue lacks that screen.
- **Problem:** When the new catalogue lacks the carried screen, the viewer
  shows "Item not found", and the app's one request to open the Agent tab did
  nothing, so the first session stayed hidden.
- **Impact if no action:** The reader must pick another screen and open the
  Agent tab to see the first session.
- **Root question:** After Create, how does the reader see the first session,
  and what does the stage show, when the new branch shows no entry?
- **Options:**
  - **A.** Show the home and keep the request until a pick, with a package
    signal of the missing screen. Effort: Medium.
  - **B.** Open the first screen in catalogue order. Effort: Medium.
  - **C.** Show the right panel without an entry while the host tab is
    current. Effort: Large.
  - **D.** Carry the screen only when the start branch is the shown branch.
    Effort: Small.
  - **E.** Keep the app's request until the Agent tab's content mounts.
    Effort: Small.
- **Left out:** The session in the side panel or the empty state, because it
  breaks decision 30 C.
- **Wider fix:** C.
- **Recommendation:** C, with E as the smallest step if C waits.
- **Action:** ask the user, because the branch added the screen carryover and
  no requirement covered a missing screen.

### 2800. A viewer prop names the right panel tab: A, with several host tabs

Decided 2026-12-10, Cal: **A**, and more. Cal: "it should be possible for tab
names to be provided by prop, and new tabs to be added by props". This
replaces Cal's decision of 2026-12-03 that no prop and no event names the
right panel's tab. A host names the current tab through `panelTab`, which can
be Browse, Inspect, Changes or a host tab, and hears it through
`onPanelTabChange`. A host can add more than one tab of its own. The shell's
rules still move the tab when no host names it. Milestone 66 builds the
several host tabs and states both rules on the protocol pages, before the
viewer's host tab API first ships to `main`, because a change of its shape
after that is a breaking change. Not chosen: **B**, `panelTab` names only the
host tab. **C**, remove both props. **D**, B with an event that reports only
whether the host tab is current.

Asked 2026-12-10 by the merge of `origin/main` into the primary branch
(#822), which kept both the decision of 2026-12-03 and the host tab's
`panelTab` and `onPanelTabChange`, and stated the props as one exception.

### 2850. The app has three direct Mokly packages: A, a design call

Decided 2026-12-11 by the plan's orchestrator: **A**, as a design call under
rule 185, which Cal can reverse. Part 4 of Milestone 13 restates the sentence
of `docs/protocol/cloud/repository-typescript.md`: the app depends directly
on the workspace `@mokly/viewer`, `@mokly/ui` and `@mokly/model`, and it uses
only their public entries and stylesheets. The page keeps "No consumer imports
internals" and the link to the viewer contract. Reason: the Agent tab's parts
and the build state's generated types live only in those packages, and the
rule's point, no internal imports, still holds. Not chosen: **B**, keep the
rule and re-export the parts and the types through `@mokly/viewer`, because it
widens the published viewer's public API with parts that are not the
viewer's.

Asked 2026-12-11 by part 4 of Milestone 13, whose call 2837 declares
`@mokly/model` beside the `@mokly/ui` of call 2714.

- **Severity:** Low. **Effort:** Small.
- **Source:** Implementation.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/repository-typescript.md`, on
  `origin/main`, and `packages/app/package.json`.
- **Problem:** The sentence on `origin/main` said that `@mokly/viewer` is the
  app's only direct Mokly dependency, and the app declares three.
- **Impact if no action:** The page contradicts the app after the merge into
  `main`, and a reader can take the two declarations for a broken rule.
- **Options:**
  - **A.** Restate the sentence for the three packages and their public
    entries. Effort: Small.
  - **B.** Keep the rule, and re-export the parts and the types through
    `@mokly/viewer`. Effort: Medium.
- **Left out:** Hand-written build state types in the app, because the
  `shared-types` skill forbids them.
- **Recommendation:** A.
- **Action:** ask the user, because the sentence is a rule on `origin/main`.

### 3402. The proof runs on a template with `mokly mcp`: B, a design call

Decided 2026-12-11 by the plan's orchestrator: **B**, as a design call under
rule 185, which Cal can reverse. After the code of this plan reaches `main`,
the first `@mokly/mokly` release with `mokly mcp` gets the branch template
`mokly-branch-v2`. An operator builds, checks and records v2 as
`docs/ops/branch-template.md` says, and the proof of Milestone 17 runs on v2.
Option D splits in two. Its `mokly-cli` test, which checks that each MCP
entry of `connect` names a command of the same binary, is a plain test. This
branch adds it as an integration test of `mokly-cli`. Its check of
`mokly mcp --help` in the template assertion is stricter release validation.
That half stays `decide after merge` in
`plans/follow-ups/branch-template-check-skips-mokly-mcp.md`. Reason: the
proof waits for `main` anyway, so B adds only one release and one template
build. Only v2 makes the session typical for the cost measurement of
decision 17. Not chosen: **A**, the proof on v1, because it proves neither
the Mokly MCP server nor its cost. **C**, a release of `crates/mokly-mcp`
through its own pull request into `main` before the rest merges, because it
adds a second review path for one crate.

Asked 2026-12-11 by the preparation of Milestone 17, a read-only
investigation of the live proof at `47904a0fa`.

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Product bug.
- **Location:** `infra/e2b/branch/e2b.Dockerfile:9` (`MOKLY_VERSION=0.27.0`)
  and `crates/mokly-cli/src/connect/runner/mcp.rs:86-90`.
- **Problem:** The only template release, `mokly-branch-v1`, installs
  `@mokly/mokly` 0.27.0. Its `mokly connect` tells Claude to start
  `mokly mcp`, but the tags `v0.27.0` and `v0.28.0` have no `mcp` command. In
  a v1 sandbox the Mokly MCP server cannot start.
- **Impact if no action:** The proof cannot show Milestone 33 live, and its
  cost misses the picture calls of a typical session. Each v1 sandbox gives
  its agent no Mokly tools.
- **Options:**
  - **A.** Run the proof on v1, and record that the MCP server and its cost
    are not proven. Effort: Small.
  - **B.** After the merge, build, check and record `mokly-branch-v2` from
    the first release with `mokly mcp`, and run the proof on it. Effort:
    Medium.
  - **C.** Send `crates/mokly-mcp` to `main` in its own pull request,
    release it, and build v2 before the rest merges. Effort: Large.
  - **D.** A `mokly-cli` test that each MCP entry of `connect` names a
    command of the same binary, and `mokly mcp --help` in the template
    check. Effort: Small.
  - **E.** The API logs a warning when the `moklyVersion` that a branch
    sandbox's link sends is below the first release with `mcp`, under a
    floor constant like the build floor `MIN_MOKLY_VERSION`. It sees a
    lagging template in every environment, but someone must raise the floor
    for each new command, and a refusal in place of the warning is a new
    gate. Effort: Small. The options check of 2026-12-11 added E.
- **Left out:** A template from a workspace build, because the template
  takes one exact npm release, and the proof waits for `main` anyway, so B
  is better on every point. A patch of 0.27.0, because a published npm
  release cannot change. A run on v1 with a local proof of the MCP server,
  because the cost of decision 17 needs a typical session in a branch
  sandbox. An npm prerelease from the primary branch, because only `main`
  publishes.
- **Recommendation:** B. The options check of 2026-12-11 kept B.
- **Action:** ask the user, because the template choice blocks the proof
  plan, and B needs a release and the E2B team key.

### 3403. `gh` in a turn acts with the turn's token: B, a design call

Decided 2026-12-11 by the plan's orchestrator: **B**, as a design call under
rule 185, which Cal can reverse. B implements decision 180 and the two
protocol pages as they are written, so it is a fix, not a change of a
requirement. The `gh` wrapper lives in `mokly connect`, not in the template,
so that the Mokly release of 3402 B carries it. `mokly connect` finds the
real `gh` on its own `PATH`. It writes a private `gh` wrapper and an agent
environment file that puts the wrapper's folder first on the `PATH` of each
agent process. In a turn, the wrapper takes the turn's token at each call,
through the same runner request as
`mokly connect --runner-helper git-credential token`, and runs the real `gh`
with `GH_TOKEN`. Outside a turn, it runs `gh` with no token.
No log and no file keeps the token beyond the call. When `mokly connect`
cannot write the files, it warns and runs without the wrapper. Reason: B
keeps decision 180 and the token rules as they are written. Not chosen:
**A**, change the two pages so that only `git` gets the token in a turn,
because it changes the text of decision 180. **C**, tell Claude in the base
instructions to run `gh` with the token, because the base instructions say
nothing about commits, pushes or pull requests, and Claude can print the
token. **D**, a wrapper script in the template only, because it keeps the
token logic in an untested shell script that depends on a hidden argument
list of the pinned release, and a `mokly connect` run on another host gets
no wrapper. **E**, B plus a fixed template shim at `/usr/local/bin/gh`,
because B alone reaches `gh` while Claude's shell keeps the `PATH` of the
agent process.

The options check of 2026-12-11 recommended D. It read that Claude Code
builds the `PATH` of its shell from a login shell, where Debian's
`/etc/profile` sets a fixed `PATH` and drops the wrapper folder. The pinned
Claude Code 2.1.318 does not: on Linux its shell snapshot writes the `PATH`
of the Claude process, and the `PATH` of the login shell only on Windows.
On 2026-12-11 the snapshot of Claude Code 2.1.318 in the preparation
workspace kept the process `PATH`, though the `~/.bashrc` that it sources
prepends a folder. So B stands. A later pin of Claude Code needs the same
check, and the proof checks `command -v gh` in a turn.

Asked 2026-12-11 by the preparation of Milestone 17, a read-only
investigation of the live proof at `47904a0fa`.

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Product bug.
- **Location:** `docs/protocol/cloud/github-app-requests.md`, "Agent
  Branches", and `docs/protocol/cloud/agent-sessions-sandbox-tools.md`, "Git
  And GitHub"; `crates/runner-agents/src/environment.rs:21-26` of
  agent-runner at the pin; `crates/mokly-cli/src/connect/runner/helpers.rs`.
- **Problem:** Both pages say that `gh` acts with the turn's token in a
  turn. The runner gives Git a credential helper, and it removes every `gh`
  token variable from Claude's environment. `gh` does not read Git's helper,
  so it has no token in a turn, and every `gh` call fails.
- **Impact if no action:** Claude cannot open or read a pull request with
  `gh`. **Open pull request** in the panel still works.
- **Options:**
  - **A.** Change the two pages: in a turn only `git` gets the token.
    Effort: Small.
  - **B.** A `gh` wrapper first on the sandbox `PATH`, in the template or in
    `mokly connect`, that runs the real `gh` with the turn's token from the
    Git credential helper. Effort: Medium.
  - **C.** Tell Claude in the base instructions to run `gh` with that token.
    Effort: Small.
  - **D.** A wrapper script at `/usr/local/bin/gh` in the template, with the
    real `gh` in a root-owned private folder, as Conductive does. It runs
    `mokly connect --runner-helper git-credential token` at each call. It
    needs no Mokly release. Effort: Medium. The options check of 2026-12-11
    added D.
  - **E.** B, plus a fixed template shim at `/usr/local/bin/gh` that runs
    `mokly connect --runner-helper gh` with the real `gh`. It works whatever
    `PATH` the shell has, but it puts the logic in two places and needs the
    release of 3402 B. Effort: Small. The options check of 2026-12-11 added E.
- **Left out:** A `GH_TOKEN` set at turn start, because the API makes the
  token at the first Git request and can replace it within the turn, and the
  runner forbids secrets in the agent environment. A `hosts.yml` of `gh` for
  each turn, because it writes the token to a file and goes stale in the
  same way.
- **Recommendation:** B. The options check of 2026-12-11 recommended D, for
  the reason that the record above refutes for the pinned Claude Code.
- **Action:** ask the user, because the code and the protocol disagree on a
  part of decision 180, and B needs a release and a template build.

### 3400. The proof needs `main`, but the plan runs it first: A

Decided 2026-12-11, Cal: **A**. The work now ends with two pull requests into
`main`. Milestone 22, the first pull request, merges the code into `main`
with every agent switch off in every environment, and the plan stays.
Milestone 17, the live proof, then runs on `main-preview`, and Milestone 67,
the last pull request, deletes the plan. Review finding 3405 of the branch
`calummoore/agents-panel-m17-live-proof-preparation-9apm` repeated this item.
It added one cost of A: a merge into `main` before Milestone 66 would ship the
interim `hostTab` prop of `@mokly/viewer`
(`packages/viewer/src/host/types.ts:126` at `47904a0fa`), against
decision 2800. So the first pull request waits for Milestone 66. Milestone 66 is
complete since #853 of 2026-12-11, which replaced that prop with
`hostTabs`. Reason: the proof can still change the
design through option E of item 474, so the plan stays the home of its
decisions until the proof ends. Not chosen: **B**, Milestone 17 as a
post-merge follow-up and one pull request that deletes the plan, because a
design change that the proof forces then needs a restored plan.

Note of 2026-12-11, from review finding 4004 A: "every environment" in this
record means the two stable environments, `main-preview` and production. PR
previews turn agent logins on by design, as
`docs/protocol/cloud/rest-api-surface.md` says, and they run no branch
sandbox, no Mokly credits and no GitHub.

Asked 2026-12-11 by the preparation of Milestone 17, a read-only
investigation of the live proof at `47904a0fa`.

- **Severity:** High. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Process.
- **Location:** this plan, "Milestone 17: Live proof" and the old "Milestone
  22: Verification, commit, review, and pull request"; every job of
  `.github/workflows/deploy.yml`; `.github/workflows/preview.yml:6-8` and
  `:466-470`; `infra/helm/mokly-cloud/templates/_branch_sandboxes.tpl:3`;
  `packages/viewer/src/host/types.ts:126` at `47904a0fa`.
- **Problem:** Only `main-preview` can run the proof, and only `main` deploys
  it. So Milestone 17 cannot run before Milestone 22, which opened the one
  pull request and deleted the plan. The release with `mokly mcp` and the
  `gh` wrapper, and the template `mokly-branch-v2`, also wait for `main`.
- **Impact if no action:** The plan cannot complete, because Milestone 22
  waits for a milestone that cannot run first.
- **Options:**
  - **A.** Two pull requests. After Milestone 66, merge the code into `main`
    with every agent switch off, and keep the plan. Run Milestone 17 on
    `main-preview`, and let the last pull request delete the plan. Effort:
    Medium.
  - **B.** Move Milestone 17 to "Post-merge follow-up (non-blocking)". The
    one pull request deletes the plan, and the proof becomes follow-up items.
    Effort: Small.
  - **C.** As A, but open the first pull request before Milestone 66.
    Milestone 66 then reaches `main` in its own pull request, as a breaking
    change of the 0.x viewer. Cost: the release that the proof needs
    publishes `ViewerSlots.hostTab` (`packages/viewer/src/host/types.ts:126`
    at `47904a0fa`),
    and the next release replaces it. Release Please gives `@mokly/viewer`
    the version of `@mokly/mokly`, so that release cannot leave the viewer
    out. A merge of Milestone 66 while a proof turn runs also restarts the
    API pods. Effort: Small.
  - **D.** The first pull request deletes this plan, as B does, and adds a
    short plan for the proof. The short plan holds Milestone 17, the facts of
    its runbook and the decisions that the proof can still change. Its last
    pull request deletes it. Cost: two plan files for one change. A design
    change that the proof forces, such as option E of item 474, changes part
    of decision 180, whose record then lives only behind a permalink.
    Effort: Small.

  The options check of 2026-12-11 added C and D.

- **Left out:** A Deploy of `main-preview` from the primary branch, because
  only `main` deploys the stable environments and it runs unreviewed code
  with their credentials. A new environment, because it still deploys only
  from `main`. A PR preview, and no change, because both fail the goal.
- **Recommendation:** A. The options check of 2026-12-11 kept A.
- **Action:** ask the user, because Milestone 22 waits for the answer, and A
  and B trade an early full review and a dark production release against
  closing the plan before any live turn.

### 3401. The Stripe keys lack the meter rights of the new code: A

Decided 2026-12-11, Cal: **A**. The first TODO of Milestone 22 asks Cal to
edit the four restricted Stripe keys before the first pull request into
`main` merges: Billing Meters write on both catalogue keys, and Billing
Meters read and Billing Meter Events write on both API keys. An edit keeps
each key value, so Secret Manager does not change. Reason: one Dashboard
visit keeps the first Deploy run after the merge green. Not chosen: **B**,
a sync that skips the overage objects with a warning when Stripe refuses the
meter call, because it changes a deploy step and keeps overage off until the
keys change. It does not hide a wrong key: without the overage price, each API
start logs `billing overage verification failed` with `field_mismatch`, and
the alert of `infra/terraform/environment/alerts.tf:87-111` fires. **C**,
no change and a rerun after the first failed run, because every push to
`main` stops at that job until then.

Asked 2026-12-11 by the preparation of Milestone 17, a read-only
investigation of the live proof at `47904a0fa`.

- **Severity:** High. **Effort:** Small.
- **Source:** Implementation.
- **Category:** Process.
- **Location:**
  `crates/mkc-billing-stripe/src/bin/stripe-catalogue/stripe_catalogue/overage.rs:43-54`;
  `.github/workflows/deploy.yml:456-543`;
  `docs/protocol/cloud/billing-catalogue-operations.md:124-133`;
  `docs/ops/billing-smoke.md:68-102`.
- **Problem:** The merged catalogue sync lists the meter on every run, so its
  key needs Billing Meters write. On `main` the catalogue keys hold Products
  write and Prices write only. No TODO asked for the key change before the
  merge, and no record said that it happened.
- **Impact if no action:** The first Deploy run of the merged code fails at
  "Reconcile main-preview Stripe catalogue" with `permission-denied` on
  `list-meters`. `main-preview` keeps its old release, and production waits.
  API keys without the rights start the API with no overage.
- **Options:**
  - **A.** Before the merge, edit the four restricted keys in both Stripe
    modes, with a TODO before the merge. Effort: Small.
  - **B.** Make the sync skip the overage objects with a warning when Stripe
    refuses the meter call. Effort: Medium.
  - **C.** No change. An operator edits the keys and reruns the failed jobs
    after the first run fails. Effort: Small.
  - **D.** Add a TODO to Milestone 22, before the merge. It compares
    `docs/ops/`, `infra/` and `.github/workflows/` with `origin/main`, and it
    makes each setup step outside the repository that the merged code needs
    a TODO before the merge, such as key rights, App permissions and secret
    versions. The same rule in a shared skill for later plans waits for Cal's
    standing rule of 2026-12-08 on the shared skills. Cost: one read of the
    operations diff before each merge into `main`. Effort: Small.

  The options check of 2026-12-11 added D.

- **Left out:** None.
- **Wider fix:** D.
- **Recommendation:** A, with D as its wider fix. The options check of
  2026-12-11 kept A and added D.
- **Action:** ask the user, because the change needs Stripe Dashboard access
  that only Cal has, and it must happen before the merge into `main`.

### 3404. The billing parts go live with the first merge: A

Decided 2026-12-11, Cal: **A**. The billing parts of the agents work ship
live with Milestone 22, the first merge into `main`, while `agentLogins`,
`moklyCredits` and `branchSandboxes` stay off. Reason: the project is not in
production. Not chosen: **B**, hide the pool and add no overage line while the
agents are off. **C**, switch the agents on with the merge.

Note of 2026-12-11, from decision 3750 D: this answer is narrowed. The two
metered writes, the overage line of Team Checkout and the seat worker's add of
that line, go live with a values pull request after both Deploy jobs of the
merge pass. The other billing parts ship with the merge.

Asked 2026-12-11 by the plan's orchestrator.

- **Severity:** Medium, the grade of the working agent of this branch,
  because the question gave none. Production then shows a pool and bills an
  overage line for agents that cannot run there, which is a visible defect
  with no harm while production has no paying customer. **Effort:** Small.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `packages/app/src/settings/panes/billing-pane.tsx:252-276`,
  `crates/mkc-api/src/billing/read.rs:60`,
  `crates/mkc-api/src/billing/checkout.rs:192` and
  `crates/mkc-billing/src/seats/overage_item.rs`.
- **Problem:** The billing parts of the agents work go live with the first
  merge into `main`, while `agentLogins`, `moklyCredits` and
  `branchSandboxes` stay off. The Billing pane shows the agent pool on Free
  and Team, and the overage limit on Team only
  (`packages/app/src/settings/panes/billing-pool.tsx:55`). The options check
  of 2026-12-11 corrected the question, which said that Free also shows the
  overage limit. The Deploy run creates the overage meter and price in live
  Stripe. Team Checkout and the billing worker add the metered overage line,
  which stays at zero while no agent runs.
- **Impact if no action:** The billing parts ship live as built, as option A
  says.
- **Options:**
  - **A.** Merge as built. The project is not in production. Effort: Small.
  - **B.** Hide the pool and add no overage line while the agents are off.
    Effort: Medium.
  - **C.** Switch the agents on with the merge. Effort: Large. As written, C
    cannot happen in the merge: the Foundation run of the merged commit
    creates the agent secrets, and a mounted secret with no version stops the
    API pods (`infra/helm/mokly-cloud/templates/bootstrap.yaml:70-81`). So C
    is A followed by the switches pull request.
  - **D.** Hide the pool in the Billing pane while the configuration answer
    says `branchSandboxes: false`, as the app already hides the Agent tab
    (`packages/app/src/viewer/agent-access.ts:62-70`). Keep the API, Checkout
    and the seat worker as built. Cost: a change of the pane rule in
    `docs/protocol/cloud/billing.md`, a pane test, and a Billing mockup state
    without the pool. Checkout and invoices still show the overage line at
    zero. Effort: Medium.
  - **E.** Let Checkout and the seat worker add the overage line only where
    branch sandboxes are on, and keep the pane as built. The seat worker
    already adds a missing line to each live subscription, so the line
    follows when the agents go on. Cost: one API condition, two Rust tests,
    and lines in `docs/protocol/cloud/billing-subscriptions.md`,
    `docs/protocol/cloud/billing-workers.md` and `docs/ops/billing-smoke.md`.
    The pane still shows a pool that no agent can use.
    Effort: Medium.

  The options check of 2026-12-11 added D and E.

- **Left out:** None.
- **Wider fix:** None, because A ships the billing parts on purpose. If B, D
  or E comes back, it reads the `branchSandboxes` flag of the configuration
  answer, so that every agent surface follows one switch.
- **Recommendation:** The question gave none. The options check of 2026-12-11
  recommends A: while production has no paying customer, B, D and E protect
  no one.
- **Action:** ask the user, because it decides what live billing shows, which
  Cal answered with A.

### 3650. Own endpoint answers can return the stored key: D

Decided 2026-12-11, Cal: **D**. Cal's words: "that's just a silly finding,
over the top, not practical". The gateway keeps the body of each successful
answer unchanged, and Mokly accepts the risk.
`docs/protocol/cloud/model-gateway.md` and
`docs/protocol/cloud/agent-logins.md` now say that Mokly sends no login into a
sandbox. They record the accepted risk: an own endpoint that sends its
key back in a successful answer can expose that key to code in the branch
sandbox, and to the session log when Claude repeats it. No code changes. The
answer does not include G, so the save route keeps its key rule of 1 to 4096
characters. A key of one or two characters therefore still changes ordinary
headers of its answers, as the **Background** below says. The follow-up item
`own-endpoint-answers-can-return-the-key.md` closes. Not chosen, each as more
work than the risk needs: **A**, a filter at Mokly's gateway boundary, which
needs the key from the sidecar. **B**, an answer policy in the sidecar, which
can hold back events and change ordinary answers. **C**, a managed connector,
which adds a service and its cost. **E**, B built to change no answer without
a key, which needs an agent-runner change and a pin move. **F**, A built in
Mokly only, which adds a turn read and a login open to each model request.
**G**, a minimum key length at save, which adds a rejection.

Asked 2026-12-11 by the review of Milestone 22 (finding 3650 of round 1, with
its re-check of round 2).

- **Severity:** High. **Effort:** Medium. **Confidence:** High.
  **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from the branch
  `calummoore/agents-panel-m22-first-pull-request-into-m898`, review round 1,
  finding 3650 and its check. Updated on 2026-12-11 by the re-check of review
  round 2: no likelihood, because this is a security problem that an attacker
  drives; a new root question; options F and G; four details of E; more
  approaches under **Left out**; the session log in the impact; and the link
  to `gateway-streams-unchecked-through-cloudflare.md`.
- **Location:**
  - `crates/mkc-api/src/model_gateway/model_logins.rs:98`, the
    `AgentLoginKind::Endpoint` arm that gives the gateway the stored key of an
    own endpoint.
  - `crates/mkc-api/src/model_gateway/composition.rs:176`, where the API
    builds the pinned gateway with `Gateway::new(GatewaySettings { .. })`.
  - `docs/protocol/cloud/model-gateway.md:20`, "No login enters a Mokly
    sandbox", and `docs/protocol/cloud/agent-logins.md:54`, the same guarantee
    for logins.
  - `Cargo.toml:39-45`, the pin of the seven `Firna-AI/agent-runner` crates at
    `ee58a2d042b150a5a563afc177205a4cb9d68d62`.
  - In `Firna-AI/agent-runner` at `ee58a2d`:
    `crates/runner-sidecar/src/proxy.rs:148-151`, the response handler, which
    refuses an encoded answer only when it is an error;
    `crates/runner-sidecar/src/redaction.rs:22-29` (`Mask::new`) and `:84-89`,
    the mask of headers and error bodies;
    `crates/runner-sidecar/src/http.rs:16-25`, the one HTTP client of the
    sidecar; and `docs/credential-sidecar.md:179`, "Request bodies and
    successful response bodies pass unchanged".
  - For F: the turn row, with `login_id` at
    `crates/mkc-store-interface/src/agent_turns.rs:28` and `token_digest` at
    `:30`; the Git credential route in front of the gateway at
    `crates/mkc-api/src/model_gateway/git_credential/route.rs:17-22`, which
    finds the running turn by the digest of its token at
    `credentials.rs:79-81`; `RunningTurn` at
    `crates/mkc-store-interface/src/scoped_tokens.rs:17-26`, which no longer
    holds the login ID; and the turn token read of the sidecar at agent-runner
    `crates/runner-sidecar/src/headers.rs:51-63` at `ee58a2d`.
  - For G: the key length of the save route at
    `crates/mkc-api/src/agent_logins/input.rs:172`, and the key rule of
    `docs/protocol/cloud/agent-logins.md:96-98`.
- **Reason:** Every option changes a recorded rule: B and E change
  agent-runner's rule that successful answers pass unchanged, A and F change
  the same rule for Mokly's gateway, D narrows Mokly's guarantee that no login
  enters a sandbox, and G adds a rejection, so no option is clearly best
  without Cal.

- **Terms:**
  - **Own endpoint:** an agent login with the address and the fixed key of a
    service that serves the Anthropic Messages API. A member can store one as
    a personal login, and a workspace administrator as a workspace login
    (`docs/protocol/cloud/agent-logins.md:25`).
  - **Model gateway:** the `runner-sidecar` library of
    `Firna-AI/agent-runner`, which `mkc-api` serves under `/gateway`. It adds
    the stored login to each model request of an agent turn.
  - **Turn token:** the signed token that a turn in a Mokly sandbox sends to
    the gateway in place of a login.
  - **Branch sandbox:** the one sandbox of an agent branch. The sessions of
    several members of a project can run in it
    (`docs/protocol/cloud/agent-sessions-sandbox.md:27`).
- **Background:**
  - Mokly keeps each login outside the sandbox. The sandbox holds only a turn
    token, and the gateway adds the login to each model request.
  - For an own endpoint, the gateway sends the stored key to the endpoint. It
    masks the key in the headers and the error bodies of the answer. It passes
    a successful answer body unchanged, as agent-runner's
    `docs/credential-sidecar.md:179` says. Conductive records the same rule
    (`docs/protocol/model-gateway-requests.md:82` of that repository).
  - `docs/protocol/cloud/model-gateway.md:20` and
    `docs/protocol/cloud/agent-logins.md:54`, both new on this branch, say
    that no login enters a Mokly sandbox, because the gateway adds the login
    and the sandbox holds a turn token instead. That reason holds for what
    Mokly sends. It does not cover what an endpoint sends back.
  - `docs/protocol/cloud/model-gateway.md:7-9` leaves the gateway routes to
    the agent-runner page, so a change of Mokly's gateway rule also changes
    the rule that page states.
  - Cal allowed every Conductive login kind, own endpoints included, on
    2026-11-26.
  - The same header mask takes an own endpoint's key at any length
    (`redaction.rs:22` at `ee58a2d`), and the save route accepts endpoint keys
    from one character (`crates/mkc-api/src/agent_logins/input.rs:172`). So a
    one-letter key such as `x` drops the headers `x-should-retry` and
    `x-request-id` and changes `content-type: text/event-stream` on every
    answer of that login. The minimum length of option E answers this case
    when it also governs the header and error mask, and G answers it for A, C,
    D and F.
  - The session log of an agent session goes to each reader with member
    access, reviewers included
    (`docs/protocol/cloud/agent-sessions.md:91-92`). The output filter of the
    runner never holds the endpoint key, so it cannot mask a key that Claude
    repeats from an answer.
  - Each `PUT` of a login stores it under a new ID
    (`docs/protocol/cloud/agent-logins.md:93-94`), so one ID never names two
    keys. The turn row holds the login ID and the digest of the turn token.
    The Git credential route already finds the running turn by the digest of
    its token, in front of the gateway. So Mokly can find the key of a turn's
    login with no help from the sidecar, which F uses.
  - Decision 3400 A of 2026-12-11, by Cal: the first pull request of the
    agents panel merges as a dark release, and every agent switch stays off in
    the stable environments. So no turn runs there before a switches pull
    request.
- **Problem:** A successful answer that echoes the request credentials, for
  example a JSON field that quotes the request header, carries the stored key
  into the sandbox. This holds for a workspace key and for a personal key,
  because code of another member's session in the shared branch sandbox can
  use a running turn's token. The error mask also misses a key that the
  endpoint encodes or spreads over several events, and a 2xx answer with a
  content encoding.
- **Impact if no action:** A member, or another member of the same branch, can
  receive the key of an own endpoint and use it outside the turn and after its
  expiry. When Claude repeats the echo, the key also reaches the session log,
  which each reader with member access reads, reviewers included.
- **Root question:** What does Mokly promise about the key of an own endpoint,
  personal or workspace, in each answer that the endpoint sends back, and
  where does Mokly keep that promise with no change to an answer that holds no
  key?
- **Options:**
  - **A.** Filter successful answers at the Mokly gateway boundary, tied to
    the exact login that the gateway used upstream. The outer gateway must
    then receive credential information from the sidecar. It changes
    agent-runner's pass-unchanged rule for Mokly's gateway. An answer hook in
    `runner-sidecar` that lets Mokly wrap each answer body is this option as
    written. Effort: Medium.
  - **B.** Add an opt-in answer policy to the pinned sidecar, where it already
    holds the upstream credential, and turn it on for own endpoints in Mokly.
    Test a successful streamed answer with a synthetic key split across
    frames. A copy of the error mask holds back the longest pattern less one
    byte at the end of each chunk (`redaction.rs:84-89`). Cost: a key can have
    4096 characters (`docs/protocol/cloud/agent-logins.md:96`), and Claude
    Code aborts an answer when no bytes reach it, for example when a gateway
    holds back the `ping` events of a long thinking pause (Anthropic's gateway
    guide, "Streaming",
    `https://code.claude.com/docs/en/llm-gateway-protocol`). The error mask
    also adds the endpoint's origin and takes a key of any length, so it would
    change ordinary answers that quote the address or contain a short key such
    as `none`. Needs an agent-runner change and a pin move. Effort: Medium.
  - **C.** Put own endpoints behind a managed connector that enforces the same
    answer rule. It adds a service and an operating cost. Effort: Large.
  - **D.** Keep answers unchanged and record the risk. In `model-gateway.md`
    and `agent-logins.md`, say that Mokly sends no login into a sandbox. Add
    an accepted risk: an own endpoint that sends its key back in an answer
    gives that key to the code in the branch sandbox, as in agent-runner and
    Conductive, and to the session log and its readers when Claude repeats it.
    Cost: a member, or another member of the same branch, can learn a key from
    such an endpoint, a reader of the session log can too, and the guarantee
    gets weaker. It changes a requirement. Effort: Small.
  - **E.** B, built so that it changes no answer that holds no credential. The
    sidecar applies the policy to each login that names its own upstream, not
    to a Mokly login kind. It masks the credential only, not the endpoint's
    origin, and only from a minimum length that the user sets. The
    agent-runner output filter takes a value only from eight characters, by
    the user's choice of 2026-11-30 (agent-runner
    `plans/follow-ups/mcp-urls-and-args-stay-unmasked.md:16`). Mokly's
    terminal rule rejected a minimum length
    (`docs/protocol/mokly-upload.md:127-128`). The minimum length also governs
    the header and error mask of a login under the policy, so a short key no
    longer drops a header or changes `content-type`. E masks each complete
    server-sent event and holds back only an incomplete event, so each `ping`
    passes at once. An answer that is not an event stream, such as
    `count_tokens` or a message without `stream`, keeps the byte mask of the
    error path, because such an answer has no pause. It logs each match
    without the key. It refuses or decodes a 2xx answer with a content
    encoding; a refusal is a new rejection, so the user approves it. Tests: a
    key in one event that arrives in two chunks, a `ping` alone in a long
    pause, and an answer that quotes the endpoint's address. Cost: an
    agent-runner change and a pin move, with the four native notices
    (`packages/native-*/THIRD-PARTY-NOTICES`), the dependency record of
    `runner-sidecar`, and the pinned links of `model-gateway.md` in the same
    commit. The decode branch adds a decompression dependency to
    `runner-sidecar`, which the native `mokly` binary also builds through
    `runner-cli` (agent-runner `crates/runner-cli/Cargo.toml:22`,
    `crates/mokly-cli/Cargo.toml:88`), so the dependency record covers both
    builds. The refuse branch adds none. A key under the minimum length stays
    unmasked, and so does a key that the endpoint encodes or splits across two
    or more events. Effort: Medium.
  - **F.** A, built in Mokly only. A layer in front of the gateway routes,
    beside the Git credential route, reads the turn token from the header that
    the sidecar reads: `x-api-key`, or one `Authorization: Bearer`
    (agent-runner `crates/runner-sidecar/src/headers.rs:51-63` at `ee58a2d`).
    It finds the running turn by the digest of the token, and it opens the
    turn's login when that login is an own endpoint. A failed read refuses the
    request, as a failed turn check of the gateway does. It masks that key in
    each 2xx answer by the rules of E: each complete server-sent event, the
    key only, from a minimum length that the user sets, with a log line that
    holds no key. It refuses or decodes a 2xx answer with a content encoding,
    as E does. It reads the login ID of a running turn again, because
    `RunningTurn` no longer holds it since a fix of 2026-12-11 removed it.
    Cost: a second turn read and a login open for each model request of an own
    endpoint, or a cache for each turn. Its token read must stay the same as
    the sidecar's. The rule holds for Mokly only, and agent-runner records the
    risk nowhere for its other backends. It changes the pass-unchanged rule
    for Mokly's gateway, as A does, so the user decides. It needs no
    agent-runner change and no pin move, so the notices, the dependency record
    and the pinned links stay. Effort: Medium.
  - **G.** With A, C, D or F, which keep the header and error mask of the
    sidecar: the save route refuses an own-endpoint key under a minimum length
    that the user sets, as in E, and
    `docs/protocol/cloud/agent-logins.md:96-98` states the new floor. A short
    key then cannot drop `x-request-id` or change `content-type`. Cost: a new
    rejection that the user approves, and an endpoint that ignores its key
    needs a longer placeholder. Effort: Small.
- **Left out:**
  - Removal of own endpoints, because it breaks Cal's answer of 2026-11-26
    that allows every Conductive login kind.
  - Error masking alone, because successful answers stay unchanged, so it
    fails the goal.
  - A refusal of each answer that holds the key, in place of a mask, because
    it adds a rejection and fails a request that E can save. The log line of E
    also tells the operator.
  - An HTTP client that Mokly gives the gateway, which masks the key that it
    sends. E is better on every point: it needs an agent-runner change of the
    same size, keeps the no-redirect and no-proxy rules in the one client of
    the sidecar (`http.rs:16-25`), and protects every backend.
  - A test request at save time, because an endpoint can change after the test
    and an echo can depend on the request.
  - A short-lived token in place of the stored key, because an own endpoint is
    any Messages API service with that service's fixed key.
  - Own endpoints for personal logins only, because a personal key reaches the
    other members of a shared branch sandbox in the same way.
  - A filter that passes only the known fields of the Messages API. It fails
    the goal: an echo in a known field, such as a text block or an ID, passes,
    and the filter drops new fields that Claude Code reads.
  - An allowlist of endpoint hosts that do not echo. It breaks Cal's answer of
    2026-11-26, because an own endpoint is any service that serves the
    Messages API (`docs/protocol/cloud/agent-logins.md:25-26`).
  - A turn token that only its own session can use, on the sandbox side. The
    member whose own turn runs on a workspace login gets the answer anyway,
    and in the shared sandbox the code of each session can read a turn's token
    (`docs/protocol/cloud/agent-sessions-sandbox.md:27-32`).
  - A mark on the login after a match, because a match that the mask catches
    leaks nothing, and the log line of E or F tells the operator.
- **Wider fix:** E. B as written must know which Mokly login kinds have their
  own upstream. E keys the policy on the login's own upstream, so a later
  login kind with its own upstream, such as a Codex own endpoint, needs no new
  opt-in. F is a direct fix for Mokly only.
- **Previous examples:** Commit `e09bb3ba6` kept the publication token out of
  output, viewer URLs and sidecars. Commit `3a7df65c5` limited terminal
  redaction to data that callers supply.
- **Related:**
  - `own-endpoint-destination-rule.md`: the same agent-runner crate and the
    same pin. Its option E changes `runner-sidecar` and moves the pin. One
    agent-runner change and one pin move can serve both.
  - `open-pull-request-misses-a-late-refusal-mark.md`: its options B and C
    change the pinned `runner-sidecar` and move the pin, so one agent-runner
    change and one pin move can carry both. Neither item waits for the other.
  - `refused-grant-git-requests-get-403.md`: its option C changes the pinned
    `runner-sidecar` and moves the pin. One pin move can carry both.
  - `runner-hides-the-cause-of-a-failed-claude-run.md`: its options B and C
    change agent-runner and move the same pin. One pin move can carry both.
  - `agent-runner-doc-links-at-older-pin.md`: B, E and A as written move the
    pin, and that item's option C moves the pins, every doc link and the
    notices in one step. C, D, F and G move no pin.
  - `gateway-streams-unchecked-through-cloudflare.md`: the same streamed
    answers. Cloudflare answers HTTP 524 after 100 seconds with no bytes, so a
    mask that holds back `ping` events, as B as written does, can also end a
    long answer at Cloudflare. Option A of that item, a turn that streams for
    more than 100 seconds on `main-preview`, also proves the `ping` rule of E
    or F end to end.
- **Recommendation:** E. It is the structural wider fix: the code that adds
  the key also keeps the key out of each answer, for each login with its own
  upstream and each backend of agent-runner. It adds no stall and changes no
  ordinary answer, which a copy of the error mask would do. Mokly already adds
  the changes that it needs to agent-runner. Under decision 3400 A no turn
  runs before a switches pull request, so the code of E can land after the
  first merge of the agents panel, when both switch steps wait for it. F is
  the choice when Cal wants no agent-runner change: it gives Mokly the same
  protection, for a second turn read and a token read that must match the
  sidecar's.
- **Action:** ask the user, because every option changes a recorded rule: B
  and E change agent-runner's rule that successful answers pass unchanged, A
  and F change it for Mokly's gateway, D narrows Mokly's guarantee, and G adds
  a rejection.

### 3700. Agent writes break the atomic-work rule: A

Decided 2026-12-11, Cal: **A**, graded Low. Cal asked why a slightly different
date would matter. The plainer explanation that followed: it does not matter,
because no value of the agent callbacks leaves the database before commit, so
a retry that makes a new ID, time or nonce changes nothing that anyone saw.
The harm is then only docs that state a stricter rule than the code keeps, so
the grade is Low, in place of the Medium of the item below. Docs only, with no
code change. "Atomic Work" of
`docs/protocol/cloud/persistence-transactions.md`, the persistence paragraph
of `docs/architecture/cloud.md`, the doc of the `Store` trait and the README
of `mkc-store-interface` state the rule: a value made inside a write's
callback must not leave the database, to a provider, a response or a log that
names it, before the write commits, so a retry may make a new ID, time or
nonce. "Atomic Work" also names the READ COMMITTED writes of the runner store
under a row lock, with their reason, the connection budget of at most eight
connections for each API pod. It links the fence rule in the runner store
paragraph of `crates/mkc-store-pg/README.md`. The sentence about the one
`autocommit` write of `mkc-auth` stays. The follow-up item
`agent-writes-break-the-atomic-work-rule.md` closes. Not chosen: **B**, the
code brought to the rule, because writers of one runner then fail and retry
during event bursts. **C**, A with every value moved out of the callbacks,
because that move costs work for no harm. **D**, serializable writes behind a
session lock, because a lock can stay on a pooled connection. **E**, the docs
of A with about eight call sites changed, because those call sites do no harm.
**F**, E with the callback rule in the code docs, for the same reason. **G**,
the values of E from one value source, because it adds a second way to make
IDs. **H**, serializable writes behind a lock of the process, because it is
Large and includes the work of E.

Asked 2026-12-11 by the review of Milestone 22 (finding 3700 of round 1, with
its re-check of round 2).

- **Severity:** Medium. **Effort:** Medium, the grade of the recommended
  option F; option A is Small. **Confidence:** High. **Harder later:** Yes,
  because each new callback of the agent work can copy the pattern of a value
  made inside the callback.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from the branch
  `calummoore/agents-panel-m22-first-pull-request-into-m898`, review round 1,
  finding 3700 and its check. Updated on 2026-12-11 by the re-check of review
  round 2: a new root question, options F, G and H, the recommendation F in
  place of the first recommendation E, two more seals with a fresh nonce, the
  fence that the round 1 fix put into a shared query, and the corrected link
  to `expired-sandbox-claims-still-write.md`.
- **Location:**
  - The rule: `docs/protocol/cloud/persistence-transactions.md:11-15`, section
    "Atomic Work", and `docs/architecture/cloud.md:173-176`, the persistence
    paragraph. Both are unchanged from `origin/main`.
  - The isolation: `crates/mkc-store-pg/src/transaction.rs:12-19` and `:36-38`
    (`Mode::ReadCommitted`), `crates/mkc-store-pg/src/runner/store.rs:81-105`
    (`mutate` with `Mode::ReadCommitted`),
    `crates/mkc-store-pg/src/runner/mod.rs:8-19`, and the runner store
    paragraph of `crates/mkc-store-pg/README.md:236-242`, which states the
    fence and its reader rule (the first write of a runner and
    `lock_sandbox_receipt_runners`).
  - The fence of the readers: the shared query `lock_sandbox_receipt_runners`
    at `crates/mkc-store-pg/src/runner/projection.rs:66-72`, which both end
    paths call (`crates/mkc-api/src/agent_turns/sandbox_stops.rs:130` and
    `crates/mkc-store-pg/src/agent_sandboxes/jobs.rs:164`), its rule at
    `crates/mkc-store-interface/src/agent_receipt_projection.rs:83-85`, and
    its test at
    `crates/mkc-store-pg/tests/runner/finalizer_fence_tests.rs:25-70`.
  - A third statement of the rule: the doc of the `Store` trait, "Callbacks
    must perform database work only"
    (`crates/mkc-store-interface/src/store.rs:220`).
  - Values made inside a transaction callback, all under `crates/mkc-api/src/`
    unless named: `agent_sessions/writes.rs:121` and
    `agent_sessions/starts.rs:142` (turn IDs),
    `agent_sessions/sandbox_place.rs:50` (pause job ID),
    `agent_sessions/sandboxes.rs:114-115` and `:144-151` (record, operation,
    job and interval IDs), `agent_sessions/names.rs:33` (name entropy),
    `agent_turns/lifecycle.rs:47-80` (the turn token is signed inside the
    callback), `model_gateway/issuer.rs:166` (the token digest),
    `agent_runners/commands.rs:116` (`created_at` of each queued runner
    command, read from the clock), `agent_runners/seal.rs:49` (the seal
    nonce), and `crates/mkc-agent-sandboxes/src/passes/meter.rs:118` (pause
    job ID in the meter pass).
  - Two more seals with a fresh nonce inside a serializable callback: the seal
    of a GitHub grant at `github/kept_grant.rs:88-89`, in the callback of
    `github/callback.rs:84-97`, and at `model_gateway/token_lock.rs:115`, in
    the callback of `token_lock.rs:66-75`. Each takes its nonce at
    `github_grant.rs:75`.
  - The carriers of `Runtime` into the callbacks, for G: `ProjectMember` at
    `agent_sessions/service.rs:204` and `SandboxTrigger` at
    `agent_sessions/sandboxes.rs:32`, with the `run` closure of
    `AgentSessionsService::execute` at `agent_sessions/service.rs:70-78`.
  - The agent's design call in `plans/agents-panel.md`, the paragraph that
    starts "The runner store runs on the shared pool of the API, in READ
    COMMITTED transactions", while that plan exists.
- **Reason:** The persistence docs on `origin/main` contradict the changed
  code now, and each option changes their requirement with only an agent
  design call behind it, B only through the nonce exception that it needs, so
  Cal decides before the merge.

- **Terms:**
  - **Runner store:** the Postgres store of the `runner-receiver` library in
    `crates/mkc-store-pg/src/runner/`. It writes the checkpoint, the receipts
    and the command deletes of each runner.
  - **Atomic-work rule:** the "Atomic Work" section of
    `persistence-transactions.md`: each atomic write is one serializable
    transaction, and its callback makes no identifier, secret or ordinary
    event time. The architecture doc adds hashing and clocks.
  - **Fence:** the statement `UPDATE agent_branch_sandboxes SET state = state`
    of a runner's first checkpoint. It makes an older serializable transaction
    fail on the record lock.
  - **Finalizer:** the serializable transaction that ends an agent turn.
- **Background:**
  - On `origin/main`, every write of `Store::transaction` runs serializable
    and retries a serialization or uniqueness failure.
  - The agents work adds a third transaction mode. The runner store writes
    each checkpoint, receipt and command delete in one READ COMMITTED
    transaction under a row lock on the runner's state row. The agent's design
    call gives the reason: a separate pool with Postgres session locks breaks
    the connection budget of `docs/ops/environment.md:332` (at most eight
    connections for each API pod), and the row lock orders the writers of one
    runner, because READ COMMITTED reads the newest row after the lock wait,
    where a serializable snapshot fails.
  - The fence serves the order of
    `docs/protocol/cloud/agent-sessions-turns.md:193-196`: an end by Mokly
    comes after every runner event that Mokly stored before it. Serializable
    isolation alone gives a serial order, not this real-time order. Without
    the fence, Postgres aborts a finalizer whose snapshot predates a
    serializable first checkpoint only when each transaction reads what the
    other writes. So every option keeps the fence.
  - Since a fix of 2026-12-11, the shared query `lock_sandbox_receipt_runners`
    holds the readers' half of the fence: it locks the records
    `FOR NO KEY UPDATE` before their state rows, both end paths call it, and
    `finalizer_fence_tests.rs` fails without it. The runner store paragraph of
    the store README states the fence and its reader rule. So A, C and E need
    no fence rule in a protocol doc: the rule is mechanics that the README
    states and one query keeps. The test stays valid under each option, B, D
    and H included, because a serializable lock fails on any update that
    commits after the snapshot.
  - The writers of one runner run on the replica that holds the link of its
    branch sandbox, as "Replicas" of
    `docs/protocol/cloud/connected-machines.md` says for its runner commands.
    So one process can order them before it takes a connection.
  - The turn token is a deterministic Ed25519 signature with no nonce
    (agent-runner `crates/runner-sidecar/src/token.rs:56-70` at the pinned
    `ee58a2d`). It signs the turn ID, the expiry and the login that the
    callback admits (`crates/mkc-api/src/agent_sessions/writes.rs:68-74`,
    `crates/mkc-api/src/model_gateway/issuer.rs:119-148`). With a pre-made
    turn ID and start time, two attempts with the same reads sign the same
    token.
  - The seal nonce of a runner command, and of the two grant seals of the
    **Location**, must be fresh on each attempt. AES-256-GCM
    (`crates/mkc-api/src/secret_sealing.rs:6`) must not seal two plaintexts
    under one nonce, a retry can change the plaintext, and Postgres writes the
    row of an aborted attempt to the WAL.
  - `ProjectMember` and `SandboxTrigger` carry `Runtime` into the callbacks,
    and E removes it from `SandboxTrigger` only. On `origin/main` each call
    site makes or receives its own values
    (`crates/mkc-api/src/github/callback.rs:72-82`,
    `crates/mkc-publications/src/build_worker/claim.rs:37-39`), as a
    convention only.
  - The `documentation` skill moves internal call order out of a protocol doc,
    into the code docs and the README, in the change that touches that doc.
    "Identifiers, secrets and ordinary event times are generated before the
    callback" is such call order. The observable rule stays: a value that
    leaves the database is the value of the committed attempt, as
    `persistence-transactions.md:29-30` says for builds.
  - No external effect sees a value made inside a callback before commit, so
    this part does no harm today.
- **Problem:** The runner store's writes are atomic but not serializable, and
  the agent callbacks make identifiers, a secret, a digest and event times
  inside the callback. Both docs still say the opposite. Only crate READMEs
  and an agent design call record the exception, and no user decision changed
  the requirement.
- **Impact if no action:** The persistence contract states a guarantee that
  the code does not keep. A later change that relies on serializable runner
  writes can add a race that the fence does not cover.
- **Root question:** What must the atomic writes of the agent work guarantee
  about their order against concurrent writes and about the values that a
  retry can change, and where does each rule live, so that the persistence
  contract states only what the code keeps?
- **Options:**
  - **A.** Amend "Atomic Work", the persistence paragraph of
    `docs/architecture/cloud.md` and the `Store` trait doc. Name the runner
    store's READ COMMITTED writes under the checkpoint lock, with their
    reason. The fence rule for serializable readers needs no protocol text,
    because the shared query keeps it and the store README states it. Allow an
    identifier or a secret from inside a callback when nothing outside the
    database sees it before commit. Cost: a requirement on `origin/main`
    changes, and the rule then needs a check of where each value goes before
    commit. Effort: Small.
  - **B.** Bring the code to the rule. Run the runner store's writes
    serializable with the existing retry, and make every ID, name and turn
    token before each callback. Cost: lock waits between writers of one runner
    become serialization failures and retries during event bursts, which the
    design call rejected. A start needs a pool of pre-made IDs. The turn token
    cannot move without a read of the admitted login before the transaction
    and a recheck inside it. B must also move the pause job ID of the meter
    pass and the command time. B still keeps a seal with a fresh nonce inside
    three callbacks (`agent_runners/commands.rs:106-109`,
    `github/kept_grant.rs:88-89` and `model_gateway/token_lock.rs:115`), so it
    also needs the nonce exception of E. Effort: Medium.
  - **C.** Keep READ COMMITTED and document it as A does, but move the ID,
    name and token generation out of the callbacks as B does, with the same
    costs for the turn token. Effort: Medium.
  - **D.** Keep the serializable rule, and make two writers of one runner wait
    for each other, not fail. Run the runner store's writes serializable.
    Before `BEGIN`, each write takes a session-level advisory lock on the key
    of its runner, on its pooled connection, and releases it after the commit.
    Keep the fence. Treat the values in the callbacks as E does. Cost: a lock
    that stays on a pooled connection after a panic or a failed unlock stops
    the writes of that runner until the connection closes, so each write needs
    a guard that unlocks or discards the connection. Each write sends two more
    statements. A waiting writer holds one of the eight connections. A
    conflict with a serializable reader still retries. Effort: Large.
  - **E.** Document the READ COMMITTED writes of the runner store in "Atomic
    Work" and in the architecture doc, as A does, with the reason and the
    rejected serializable writes. Keep the reader rule of the fence in the
    runner store paragraph of `crates/mkc-store-pg/README.md`, which states
    it. Make each value that comes from entropy or the clock before the
    callback:
    - the turn IDs (`writes.rs:121`, `starts.rs:142`);
    - the record, operation, job and interval IDs (`sandboxes.rs:114-115` and
      `:144-151`), which `SandboxTrigger` then carries in place of its
      `runtime`;
    - the pause job IDs (`sandbox_place.rs:50`, `meter.rs:118`), each derived
      from one pre-made ID and the record ID, as the meter derives its charge
      ID (`meter.rs:101`); sandbox jobs are claimed by record ID, not job ID
      (`crates/mkc-store-pg/src/agent_sandboxes/jobs.rs:48`), so the derived
      ID changes no order;
    - a seed from which `names.rs:33` derives each candidate name;
    - the time of the caller as the `created_at` of a queued command
      (`commands.rs:116`).

    Amend the identifier sentence of "Atomic Work", "hashing" in the
    architecture doc, and the `Store` trait doc, only for the values that a
    callback derives from its reads, such as the turn token and its digest,
    and for a seal nonce that is fresh on each attempt. Add a test whose store
    runs the callback twice and checks that the stored IDs are the pre-made
    ones, as
    `crates/mkc-publications/src/_tests_/build_worker/warning_replay_tests.rs`
    replays a callback. Cost: a requirement on `origin/main` changes, but only
    for the values that cannot move. About eight call sites change. Effort:
    Medium.

  - **F.** E, with each rule in its home. "Atomic Work" keeps the observable
    rules: a write that must be atomic commits whole or not at all; a value
    that a reply, a mail, a provider call or a runner command carries is the
    value of the committed attempt; an effect runs only after commit; and the
    retry rule. It names the READ COMMITTED writes of the runner store as E
    does. The callback rule, "queries and typed policy decisions only" with
    identifiers, secrets and event times made before the callback, moves with
    E's exceptions, the derived values and the fresh seal nonces, into the
    `Store` trait doc (`crates/mkc-store-interface/src/store.rs:220`) and the
    README of `mkc-store-interface`. The persistence paragraph of
    `docs/architecture/cloud.md` keeps the responsibilities of stores and
    services and drops "hashing, clocks, identifier generation". E's code
    changes and its replay test stay. Cost: reviewers find the callback rule
    in a README, not in the protocol, and the protocol text changes more than
    under E. As under E, the derived pause job ID in
    `crates/mkc-api/src/agent_sessions/sandbox_place.rs:50` needs the `uuid`
    feature `v5`, which `crates/mkc-api/Cargo.toml:67` does not turn on, so it
    adds a dependency record. Effort: Medium.
  - **G.** E's code part from one value source. Before the first attempt, the
    agent session service, in the `run` closure of
    `AgentSessionsService::execute`, and the meter pass make one seed and one
    time. Each attempt gets a source that starts again from them.
    `ProjectMember`, `SandboxTrigger`, `names.rs` and the meter's `charge`
    take IDs, name entropy and times from it in place of `Runtime`. So each
    attempt makes the same values, and the methods that run inside these
    callbacks have no `Runtime` to reach. The seals keep their own fresh
    nonces. Amend the rule as E or F does. Cost: a second way to make IDs next
    to the pattern of `origin/main`. The k-th ID of an attempt can serve
    another row when an attempt reads other rows. That is safe, but a test
    must know the order. Effort: Medium.
  - **H.** D, with the order of one runner's writers kept in the process. Run
    the writes of the runner store serializable. Before it takes a pooled
    connection, each write takes an async lock of the process, keyed by the
    runner ID and kept in `PgRunnerStores`, and it holds the lock until the
    commit. Each snapshot then starts after the previous commit of that
    runner, with no session lock and no connection held while it waits. Keep
    the fence, and treat the values as E or F does. Cost: during a link
    handover, a writer on the old replica and one on the new replica still
    conflict, and the later one retries once. A conflict with a serializable
    reader still retries, as under D. The tested READ COMMITTED mode goes, and
    the lock map must drop the entry of an idle runner. It costs less than D,
    because no lock can stay on a pooled connection and no write sends more
    statements. Effort: Large, as D, because it includes E's value work. Its
    isolation part alone is Medium.
- **Left out:**
  - A separate pool with Postgres session locks for the runner store, because
    it breaks the connection budget of `docs/ops/environment.md`.
  - No change, because the contract then keeps a rule that the code breaks.
  - Serializable readers that become READ COMMITTED with explicit locks. It
    removes the serializable rule from billing and turn writes that keep it,
    and each reader then needs its own lock rule.
  - A seal nonce made before the callback, because it breaks the one-nonce
    rule of AES-256-GCM.
  - A move of the isolation sentence to a README as mechanics. It fails the
    goal: "serializable" is the concurrency guarantee that the policy checks
    of "Atomic Work" rely on (`persistence-transactions.md:15-17`), so the
    protocol must state it or its exception.
  - A transaction-level advisory lock as the first statement of a serializable
    runner write. It fails the goal: the snapshot is taken when that statement
    starts, before its wait, so the writers of one runner still fail. That is
    why D takes a session lock before `BEGIN`.
- **Wider fix:** None. The `documentation` skill's rule that a behaviour
  change updates its protocol doc is in force for this drift. G is the
  structural form of the code part. It is an option, not the wider fix.
- **Previous examples:** "Atomic Work" names the one `autocommit` write of
  `mkc-auth`, the stale session touch (`persistence-transactions.md:40-41`).
  The connect link record writes
  (`crates/mkc-api/src/connect/link/records.rs:136` on `origin/main`) are not
  named. The build worker makes its lease token before the claim callback
  (`crates/mkc-publications/src/build_worker/claim.rs:37-39`), which follows
  the identifier rule.
- **Related:**
  - `expired-sandbox-claims-still-write.md`: options that conflict, and the
    form of its fix waits for the answer here. Its recommended D writes each
    new job ID with `gen_random_uuid()` inside the serializable claim
    transaction (`crates/mkc-agent-sandboxes/src/jobs/claims.rs:61-63`,
    `crates/mkc-agent-sandboxes/src/store.rs:21-29`), which only A here
    allows, because no one outside the database sees the ID before commit.
    Under every other option, D there derives each new job ID from one value
    made before the claim and the record ID, as E here derives the pause job
    IDs.
  - `absorbed-warning-logs-inside-a-retried-charge.md`: the same rule. An
    effect runs inside a retried transaction callback there. Neither item
    waits for the other.
  - `runner-command-queue-writes-skip-the-record-lock.md`: the same writes of
    the runner command queue and their lock order. Neither item waits for the
    other.
  - `store-autocommit-runs-callbacks-outside-a-transaction.md`: the same
    section, "Atomic Work". Its option A or D names the connect link record
    writes and the runner command delete of the agent work
    (`crates/mkc-api/src/agent_runners/queue.rs:42`) beside the session touch,
    and the answer here rewrites that section, so the second change to land
    puts the other's sentence into its text. Neither item waits for the other.
- **Recommendation:** F, which differs from the first recommendation, E, only
  in where the callback rule lives. Like E, it keeps the identifier rule that
  the ID sites of `origin/main` follow (builds, publications, platform,
  connect and GitHub) at the cost of about eight call sites, narrows the
  change of that rule to the values that cannot move, and documents the
  isolation exception that has a recorded reason. It also moves the call-order
  rule to the code docs and the README, as the `documentation` skill requires
  of a change that touches "Atomic Work". If Cal keeps the merged isolation
  rule, H replaces D, because it keeps the same rule with less cost and risk.
  A is the cheaper choice if Cal accepts a rule that needs a check of where
  each value goes before commit.
- **Action:** ask the user, because the persistence docs on `origin/main`
  contradict the changed code now, and each option changes their requirement
  with only an agent design call behind it, B only through the nonce exception
  that it needs.

### 3750. Rollback API cannot read metered lines: D

Decided 2026-12-11, Cal: **D**, in its narrower form. A release value keeps
the two metered writes, the overage line of Team Checkout and the seat
worker's add of that line, off in the first deploy of both stable
environments, `main-preview` and production. The startup check of the overage
price and meter stays in the first deploy, so the API still logs
`billing overage verified`. After both Deploy jobs of the merge pass, a small
values pull request turns the value on. Its rollback target is then this
release, which reads metered lines. Reason: each API revision that can serve
during the first deploy, its rolling overlap and its rollback stays free of
metered lines and of saved Checkout requests that hold one, with all code in
the first pull request and no release on `main` before the merge. Cal does not
do the values pull request: the orchestrator of this plan owns it. Milestone
17 holds it for `main-preview`, and "Post-merge follow-up" holds it for
production. The first pull request into `main` builds the value, its test and
its doc lines, among them a sentence in the rollback paragraph of
`docs/ops/deploy.md`: a revert of the merge commit after the value is on must
keep the metered reader. This narrows decision 3404 A, as the note there says.
Option C stays as the `decide after merge` follow-up item
`provider-writes-outrun-the-rollback-reader.md`, because the class recurs. The
follow-up item `rollback-api-cannot-read-metered-lines.md` closes. Not chosen:
**A**, a compatibility API first, because it needs a release on `main` before
the merge. **B**, a stop of the old API and a removal of the lines on
rollback, because of the downtime and the provider writes. **C**, a deployment
phase for provider data changes, now that follow-up item. **E**, the two API
key edits after both Deploy jobs, because it needs a second Stripe Dashboard
visit and a manual step with no guard. **F**, the writes off until branch
sandboxes run, because it reopens decision 3404 A. **G**, A with no metered
line in Checkout, because it also needs a release on `main` first.

Asked 2026-12-11 by the review of Milestone 22 (finding 3750 of round 1, with
its re-check of round 2).

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium.
  **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from the branch
  `calummoore/agents-panel-m22-first-pull-request-into-m898`, review round 1,
  finding 3750 and its check. Corrected on 2026-12-11 from review round 2 of
  the same branch, finding 4157: the environments of the dark release. Updated
  on 2026-12-11 by the re-check of review round 2: options F and G, two
  refinements of D, the gap of B, more approaches under **Left out**, and the
  revert of the merge commit.
- **Location:**
  - `crates/mkc-api/src/billing/checkout.rs:192`, where Team Checkout adds the
    metered overage line.
  - `crates/mkc-billing/src/seats/overage_item.rs:109-131`
    (`reconcile_overage_item`) and `:187-216` (`add_overage_item`), where the
    seat worker adds the line to each live Team subscription.
  - `crates/mkc-billing/src/worker/plan.rs:86-90`, the new reader, which sets
    a metered line apart.
  - `crates/mkc-billing/src/overage_price.rs:50`
    (`OverageVerification::disabled()`) and `:251-253` (a stable mismatch).
  - `infra/helm/mokly-cloud/templates/workloads.yaml:15-26`, the rolling
    update of the API, and `infra/scripts/rollout.sh:43-48`, `:90-92` and
    `:106-110`, the automatic rollback to the preceding Helm revision.
  - On `origin/main` at `03b35577c`:
    `crates/mkc-billing-interface/src/objects.rs:86-92`, which requires an
    integer quantity on each subscription item;
    `crates/mkc-billing/src/worker/plan.rs:42`, which matches each item to a
    seat kind; `crates/mkc-billing-interface/src/provider.rs:27`, where
    `LineItem.quantity` is an `i64`; `crates/mkc-billing/src/lifecycle.rs:49`
    with `crates/mkc-billing-stripe/src/client/billing.rs:139`, the cancel of
    a workspace deletion; and `crates/mkc-billing/src/worker/worker.rs:59`,
    the dead letter after eight attempts.
  - For D, F and G: the overage state of Checkout at
    `crates/mkc-api/src/billing_services.rs:83`, which only `checkout.rs:192`
    reads, the seat worker at `:113`, the startup check and the shared state
    at `:61-62`, the log line `billing overage verified` at
    `crates/mkc-billing/src/overage_price.rs:139`, the setting behind
    `branchSandboxes` at `crates/mkc-api/src/configuration.rs:21`, and the
    reservation column `billing_checkout_sessions.overage_price_id` at
    `crates/mkc-db/migrations/202612081200_agent_usage/up.sql:13`.
  - The docs that an answer changes:
    `docs/protocol/cloud/billing-subscriptions.md`,
    `docs/protocol/cloud/billing-workers.md:104-110`,
    `docs/ops/billing-smoke.md:183-191` and the Stripe check of the overage
    item at `:222-225`, `docs/protocol/cloud/billing-subscriptions.md:19-22`,
    the rollback paragraph of `docs/ops/deploy.md`, and the first-merge
    checklist (Milestone 22) in `plans/agents-panel.md` while that plan
    exists.
- **Reason:** Cal answers before the merge into `main`, because the hazard
  starts at the first deploy of the merge, and options D and E move the
  metered line or the Stripe key edits that Cal's decisions of 2026-12-11
  place in the first deploy.

- **Terms:**
  - **Metered line:** the Stripe subscription item that bills agent overage
    from the meter. Stripe gives it no quantity.
  - **Seat worker:** the billing worker that reconciles the licensed seats of
    each live Team subscription every 60 seconds on each API replica, and now
    also adds a missing metered line.
  - **Checkout reservation:** Mokly's saved Stripe Checkout request (prices,
    quantities and request key), which a retry replays under the same
    idempotency key.
  - **Rollback target:** the API revision that `infra/scripts/rollout.sh`
    restores when a deploy or its smoke check fails.
  - **Dark release:** the first merge of the agents work into `main`. Cal
    decided on 2026-12-11 that every agent switch (`agentLogins`,
    `moklyCredits`, `branchSandboxes`) stays off in both stable environments,
    `main-preview` and production, and that the billing parts ship live with
    that merge.
- **Background:**
  - The first deploy of the merge adds the metered line to existing Team
    subscriptions through the seat worker, and new Team Checkout requests
    carry it. Both writes run while the agent switches are off, because the
    billing parts ship live.
  - The stable API can run old and new pods together during its rolling
    update. A failed rollout or smoke check restores the previous Helm
    revision.
  - The previous API (`origin/main`) requires an integer quantity on every
    item and matches every item to a seat kind. A metered line has no
    quantity, so it fails decoding. A metered line with a quantity would still
    fail seat matching.
  - The previous API also rebuilds a pending Checkout reservation that this
    release saved, but it cannot send the metered line, because its
    `LineItem.quantity` is an `i64`. Stripe then answers `idempotency_error`,
    and the old API deletes the reservation.
  - Cal decided on 2026-12-11 to edit the four restricted Stripe keys before
    the merge, in one Dashboard visit: Billing Meters write on both catalogue
    keys, and Billing Meters read and Billing Meter Events write on both API
    keys.
  - Production has no paying customer, by the same decision that ships the
    billing parts live. `main-preview` holds live test-mode Team
    subscriptions.
  - That decision is 3404 A of 2026-12-11. Its option E, which kept the
    overage line off until branch sandboxes run, was not chosen. The agents
    panel plan brings decision 3404 back to Cal before production takes its
    first paying customer while the agents are off.
  - No overage bills before an owner sets a limit, which is zero until then
    (`docs/protocol/cloud/agent-usage.md:161-162`). The seat worker adds the
    metered line to each live subscription, new ones included, within one pass
    of 60 seconds.
  - Since a fix of 2026-12-11, the Checkout form of this release sends no
    billing mode. So the metered line is the only part of a saved Checkout
    request that `origin/main` cannot rebuild, and
    `crates/mkc-api/tests/billing/checkout_replay_tests.rs` proves the replay
    of an older request. Since another fix of the same day, a deletion waits
    only for an attempt in flight while overage is unverified, as under E or
    under D through `OverageVerification::disabled()`
    (`crates/mkc-billing/src/overage_closing.rs:27-28`).
  - An open Checkout session that holds the metered line can still complete
    after a rollback.
  - A revert of the merge commit on `main` after the writes are on deploys the
    API of `origin/main` again beside the metered lines. No doc gives a revert
    as a recovery path for the API, only for Foundation
    (`docs/ops/foundation.md:187-188`), so a revert is a deliberate step.
- **Problem:** Stripe keeps the metered lines when Helm restores the old API.
  The old worker then fails to decode or to match each subscription that holds
  one, and the old API cannot replay a saved Checkout request that holds one.
  After a rollback, the old API also cannot decode the cancel answer of such a
  subscription, so it refuses workspace deletion as unavailable after Stripe
  has already canceled the subscription. A retry under the same derived key
  gets the same answer.
- **Impact if no action:** Old workers can fail to confirm an upgrade or to
  apply a payment or a cancellation. They dead-letter each delivery of those
  subscriptions after eight attempts, or at once for a deletion event, until a
  compatible API returns.
- **Root question:** How can this release write metered lines, to Stripe
  subscriptions and to saved Checkout requests, only while each API revision
  that can serve beside it or after its rollback can read and replay them?
- **Options:**
  - **A.** Deploy a compatibility API first. It reads metered items before any
    worker or Checkout creates them, and it stays the rollback target. To
    replay a saved Checkout request, it must also send a line with no
    quantity. Cost: a preparation release on `main` before the merge. Effort:
    Medium.
  - **B.** Stop the old API before metered writes. On rollback, remove the
    zero-use lines that this release added before the old API returns. Cost:
    downtime and provider writes. A later deploy within Stripe's 24-hour key
    window then replays each deleted create under the key
    `agent-overage-item:{subscription}:{price}`, so B needs the fix of
    `metered-line-repair-replays-a-deleted-line.md` first. B removes only the
    subscription lines, so it must also expire each open Checkout session that
    holds the line (`POST /v1/checkout/sessions/{id}/expire`) and delete its
    reservation before the old API returns. Effort: Large.
  - **C.** Add a deployment phase for provider data changes. Enable new writes
    only after all readers support the new shape and the rollback target can
    read it. It changes the release process for later billing changes. Effort:
    Large.
  - **D.** Keep the metered line of Checkout and the add of the seat worker
    off in the first deploy of both stable environments, with a release value.
    One way is to compose `OverageVerification::disabled()` while the value is
    off. A narrower form builds D at the two writers only, the overage state
    of Checkout (`billing_services.rs:83`) and the seat worker (`:113`), and
    keeps the startup check and the shared state of
    `billing_services.rs:61-62` as they are. Then the startup check still logs
    `billing overage verified` and means it, the two log checks of the
    first-merge checklist stay in the first deploy, and only the Stripe check
    of the overage item (`docs/ops/billing-smoke.md:222-225`) moves. Turn the
    value on with a values change after both Deploy jobs of the merge pass.
    The rollback target of that deploy is then this release, whose reader sets
    a metered line apart. Cost: a release value with its test; lines in
    `billing-subscriptions.md`, `billing-workers.md`, `billing-smoke.md` and
    `deploy.md`; a second deploy. The metered line and the
    `billing overage verified` check of the first-merge checklist move to that
    deploy, so the user must agree. Under the narrower form, only the metered
    line and its Stripe check move. The line that D adds to the rollback
    paragraph of `deploy.md` must say that a revert of the merge after the
    value is on keeps the metered reader. The value `api.uploadBlobGzip`
    (`docs/ops/publish-smoke.md`, section "Gzip Blob rollout") is a precedent
    for a behaviour that a later deploy turns on. Effort: Medium.
  - **E.** Do the two catalogue key edits before the merge, so that the Deploy
    run still passes. Do the two API key edits (Billing Meters read, Billing
    Meter Events write) only after both Deploy jobs pass, then restart the API
    in each stable environment. Until the restart, Stripe refuses the meter
    read, overage verification records a stable mismatch, and Checkout and the
    seat worker add no metered line (`docs/protocol/cloud/billing-subscriptions.md:20-24`).
    Cost: no code, but a second Stripe Dashboard visit, which removes the
    one-visit reason of Cal's key decision, and Cal's Stripe access. The alert
    of `infra/terraform/environment/alerts.tf:87` fires in both stable
    environments until the restart. The order is a manual step with no guard.
    Effort: Small.
  - **F.** Keep the two writes off until `branchSandboxes` is on in the
    environment, as option E of decision 3404 offered. Checkout and the seat
    worker get the overage state only when the API runs with branch sandboxes,
    the setting behind `branchSandboxes` of the configuration answer
    (`crates/mkc-api/src/configuration.rs:21`). The first deploy of the merge
    then writes no metered line. The deploy that turns the agents on, after
    the switches pull request of `main-preview` and after the switch-on of
    production, has this release as its rollback target. Cost: it reopens
    Cal's answer 3404 A now, because the line waits for the agents, not for
    one more deploy. The options check of 3404 recommended A because the other
    options "protect no one" while production has no paying customer, a reason
    that did not weigh the rollback. F needs no new release value and no extra
    deploy. The startup check still logs `billing overage verified`, and every
    agent surface follows one switch. It needs two Rust tests and lines in
    `billing-subscriptions.md`, `billing-workers.md` and `billing-smoke.md`.
    Effort: Medium.
  - **G.** A, with no metered line in the Checkout of this release. The seat
    worker adds the line to each live subscription, new ones included, at its
    next pass. The compatibility release then needs only an optional item
    quantity and a skip of metered items in seat matching. It needs no
    quantity-less Checkout line, and not the reservation column
    `billing_checkout_sessions.overage_price_id`. The branch migration adds
    that column
    (`crates/mkc-db/migrations/202612081200_agent_usage/up.sql:13`), so A, as
    written, must bring it to `main` in its own migration before it can replay
    a saved request. G keeps Cal's choice in 3404 A, the line live with the
    first merge, and the one Dashboard visit of 3401 A. It also covers a
    revert of the merge commit. Cost: the compatibility release on `main`
    before the merge, as in A; the reservation column and its store code leave
    the branch; `billing-subscriptions.md:19-22` and the Checkout step at
    `docs/ops/billing-smoke.md:227-237` change; and a new Team subscription
    has no metered line for up to one seat pass (60 seconds), which bills
    nothing. Effort: Medium.
- **Left out:**
  - A retry of the same webhook on the old API, because it still cannot decode
    or match the line.
  - Turning off the automatic rollback for this deploy. A new pod that never
    gets ready still runs its seat worker, because the worker loops start with
    the servers (`crates/mkc-api/src/application_server.rs:195-203`), so the
    old pods keep serving beside metered lines. It also overrides the rollback
    of `rollout.sh:90-110` on `origin/main`.
  - Accepting the risk with a recovery step: a fix-forward deploy, then
    `mkc-api requeue-billing-delivery` for each dead letter that the alert of
    `infra/terraform/environment/alerts.tf:35` reports. It fails the goal, but
    it is the fallback if the user rejects every option.
  - A metered line with a quantity, because the old decoder also requires a
    seat kind for each item.
  - A runtime fence that writes only when each serving pod reports the new
    reader, because a rollback restores pods that report nothing.
  - A separate Stripe subscription that holds only the overage line. It fails
    the goal: the old worker receives the events of that subscription and
    fails to decode its metered item, and it fails a second live subscription
    of a workspace as a conflict
    (`docs/protocol/cloud/billing-workers.md:48-50` on `origin/main`).
  - Stripe invoice items in place of the meter. They keep metered items off
    subscriptions, but they break Cal's answer 552 B, one shared definition of
    a correct Stripe meter and price, a requirement that stays.
  - A tolerant old reader, that is, a change of "No match is malformed" of
    `billing-workers.md:105-108` on `origin/main`. No change reaches the
    rollback target of this release, and the reader of this release already
    sets apart each metered line with a meter (`billing-workers.md:163-166`),
    the kind of item that a later billing change most likely adds.
- **Wider fix:** C. It answers, for each new provider write, which revision
  can read it now and which revision can read it after a rollback. A tolerant
  reader is not a wider fix here, as **Left out** says.
- **Previous examples:** `catalogue-archive-ignores-rollout-time.md` records
  another Stripe change that must account for requests and workers of an older
  rollout.
- **Related:**
  - `checkout-refusal-drops-an-open-session.md`: the same cause in the
    Checkout replay. D and E save no Checkout request with a metered line
    until this release is the rollback target, so they cover the old API's
    replay. A covers it only when its compatibility release also sends a line
    with no quantity.
  - `metered-line-repair-replays-a-deleted-line.md`: work that waits for the
    answer. Option B here needs its fix first.
  - `serving-seat-worker-overage-untested.md`: option D composes
    `OverageVerification::disabled()` through the overage wiring of the
    serving seat worker (`crates/mkc-api/src/billing_services.rs:113`), which
    that item says no test covers. D's test of the release value can close
    part of it.
  - `deletion-invoice-bills-pending-seat-changes.md`, a weak link: the same
    deletion cancel. After a rollback, the old API cannot decode the cancel
    answer of a subscription with a metered line. Neither item waits for the
    other.
  - `duplicate-meter-lines-allow-a-create.md`: the same create branch of
    `overage_item.rs`. The gate of D and that fix change the same branch, with
    no conflict.
  - `plans/follow-ups/new-reply-fields-break-the-previous-app.md`: the same
    rollout window in the other direction, where an app of the new release
    meets a reply of the previous API.
- **Recommendation:** D, in its narrower form. It keeps each revision that can
  serve during the first deploy, its rolling overlap and its rollback free of
  metered lines and of saved Checkout requests that hold one, with all code in
  this branch, no compatibility release on `main` before the merge, and one
  small values change after the merge. The narrower form moves less of 3404 A
  than the cost line of D says. F is close: it needs no release value and no
  second deploy, and it answers the planned return of decision 3404 now, but
  it holds the line until the agents run, which reopens Cal's answer of the
  same day. Choose G if Cal wants the line live with the first merge and
  accepts a release on `main` first. C stays the wider fix for later provider
  changes.
- **Action:** ask the user, because the High hazard starts at the first deploy
  of the merge, D, E and F change the timing of Cal's decisions of 2026-12-11
  on the live billing parts and on the Stripe key edits, and A and G need a
  release on `main` before the merge. If the merge deploys before an answer,
  and both stable environments run it with no rollback, the hazard of the
  automatic rollback has ended, and the item keeps C, for later provider
  changes. A revert of the merge commit after the writes are on stays a
  hazard, which only A and G cover.

### 3753. Deletion invoice bills pending seat changes: A

Decided 2026-12-11, Cal: **A**. Cal approves the final collection of the
pending seat changes. The final invoice of a Team workspace deletion bills the
seat changes of the period that no earlier invoice billed, and the overage
that Stripe holds. The deletion contract in
`docs/protocol/cloud/billing-plan-gates.md` and the confirmation row of
`docs/protocol/cloud/billing.md` name both charges: "Your final invoice
includes this period’s seat changes and the overage Stripe received." The
pricing answer and its drawing say the same. The contract's "without
proration" now says what `prorate=false` gives: no credit for the remaining
days. The cancel keeps `invoice_now=true` and `prorate=false`, so no code
changes. One Stripe question stays open: whether that cancel bills the overage
at all. Stripe's cancel guide says that without proration all metered usage is
discarded, and its API reference says that `invoice_now` invoices any
un-invoiced metered usage. A test-mode check after the merge, a TODO of
Milestone 17, answers it, and the follow-up item
`workspace-deletion-drops-unbilled-overage.md` records the result. The
follow-up items `deletion-invoice-bills-pending-seat-changes.md` and
`deletion-copy-omits-seat-changes.md` close. Not chosen: **B**, the old cancel
when no report could reach Stripe, because it needs a new store query and
fails step 8 of the billing smoke. **C**, the overage on an invoice of its
own, because it needs a second invoice and recovery flow. **D**, a deletion of
the pending seat items before the cancel, because Mokly is then not paid for
them, and both API keys need a new write right. **E**, a bill for each seat
change when it happens, because each change then gets its own invoice and card
charge. **F**, a cancel at the period end, because it changes the immediate
cancel of the contract. **G**, as written, because its contract phrase is part
of this answer, and the Milestone 17 TODO holds its test-mode run in place of
a new smoke step. **H**, the cancel of `origin/main`, because Mokly then
absorbs the overage of the period.

Asked 2026-12-11 by the review of Milestone 22 (finding 3753 of round 1, with
its re-check of round 2).

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:**
  High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from the branch
  `calummoore/agents-panel-m22-first-pull-request-into-m898`, review round 1,
  finding 3753 and its check. Updated on 2026-12-11 by the re-check of review
  round 2: a new root question, Stripe's cancel guide and the missing run of
  smoke step 8, options G and H, the recommendation G in place of the first
  recommendation A, and more approaches under **Left out**.
- **Location:**
  - `crates/mkc-billing-stripe/src/client/billing.rs:145-156`
    (`cancel_subscription`), which now sends `invoice_now=true` at `:152`.
  - `crates/mkc-billing/src/lifecycle.rs:42-84` (`cancel_for_deletion`), with
    the closing step of the overage reports at `:62-72` (its rule is in
    `crates/mkc-billing/src/overage_closing.rs`) and the cancel at `:73`.
  - `docs/protocol/cloud/billing-plan-gates.md:48-64`, the deletion contract,
    and `docs/protocol/cloud/billing.md:116`, the confirmation copy of "Delete
    workspace on Team".
  - `docs/protocol/cloud/billing-workers.md:92`, "Proration follows the
    subscription's Stripe default."
  - `docs/ops/billing-smoke.md:260-267`, step 8, which sends a test meter
    event straight to Stripe and expects a final invoice, with no seat change.
  - `crates/mkc-store-interface/src/agent_overage_delivery.rs:78`
    (`ClosingOverageQueue`).
- **Reason:** No decision of Cal approves the new seat charge at deletion, and
  options A, D, G and H trade that charge, and the overage, against the
  behaviour of `origin/main`.

- **Terms:**
  - **Proration item:** a pending Stripe invoice item that charges or credits
    part of a billing period after a seat count changes. It waits for the next
    invoice.
  - **Final invoice:** the invoice that Stripe makes at once when a cancel
    sends `invoice_now=true`. It collects every pending item of the
    subscription.
  - **Overage:** the agent use above a Team workspace's included pool, which
    Stripe bills through the metered line.
- **Background:**
  - The seat worker changes seats with Stripe's ordinary proration, so a seat
    change leaves a proration item until the next invoice.
  - On `origin/main`, an immediate workspace deletion cancels the subscription
    with an empty cancel form. Stripe then removes the pending proration
    items.
  - The agents panel work added a final invoice at deletion, so that an owner
    cannot delete a workspace to escape the overage of the period. That was
    the agent's design call of 2026-12-05. Cal's decision of 2026-12-05 to ask
    fewer questions and freeze the scope lets agents make such calls, and Cal
    can reverse each one.
  - Cal decided on 2026-12-11 that the billing parts of the agents work ship
    live with the first merge into `main`, while every agent switch stays off.
    So the overage is zero, but the cancel change is live.
  - The deletion contract on `origin/main` cancels "immediately" and rejects a
    hold until a Portal cancellation ends.
  - The deletion contract of this branch says that Stripe "creates a final
    invoice without proration" (`billing-plan-gates.md:50-51`), which the seat
    lines contradict. What `prorate=false` gives is no credit for the
    remaining days.
  - Stripe's cancel reference, read again on 2026-12-11, says: "Pending
    invoice items are included on a final invoice if you generate one", "To
    prevent billing, manually delete them", and "if the subscription is set to
    cancel immediately, pending prorations are removed if `invoice_now` and
    `prorate` are both set to false." Its cancel guide says that a customer
    can still be billed for pending invoice items when "the subscription
    cancellation includes a final invoice".
  - Stripe's cancel guide, section "Prorate for usage-based billing", read on
    2026-12-11 (`https://docs.stripe.com/billing/subscriptions/cancel`), says:
    "If you don't prorate the subscription, all metered usage gets discarded".
    The API reference of `invoice_now` says that it "invoices for any
    un-invoiced metered usage". The two disagree on the overage of a cancel
    with `prorate=false`.
  - The repository records no run of step 8 of `docs/ops/billing-smoke.md`,
    the only check of what the final invoice holds. Step 8 checks the overage
    line, but it makes no seat change.
  - No client deletes a workspace yet: `packages/app/src/data/workspaces.ts`
    sends no request that deletes a workspace, and the Terms send a workspace
    deletion to email (`apps/site/src/content/legal/terms.md:198-199`).
- **Problem:** The cancel now sends `invoice_now=true` for every live
  subscription. Stripe puts the pending proration items on that final invoice,
  also with `prorate=false`
  ([Stripe cancel reference](https://docs.stripe.com/api/subscriptions/cancel)).
  A Team workspace that changed seats in the period therefore gets a new seat
  charge at deletion, also with zero overage. The confirmation copy and the
  deletion contract do not name that charge. And by Stripe's cancel guide, a
  cancel with `prorate=false` discards the metered usage, so the final invoice
  can bill the seat changes and still drop the overage that the contract says
  it bills. No run of step 8 shows which source holds.
- **Screenshot:** The Stripe final invoice of a test Team workspace deleted
  after a seat change with zero agent use, with the pending seat charge marked
  that the final invoice collected.
- **Impact if no action:** The first merge changes what a Team deletion bills
  on `origin/main` without a decision. The charge comes with each Team
  deletion after a seat change in the period, before and after the agents go
  on.
- **Root question:** Which charges of its last period should a Team workspace
  deletion bill, its seat changes and its overage, and how do the deletion
  contract and its confirmation name each one?
- **Options:**
  - **A.** Approve the final collection of pending seat changes. Record it in
    the deletion contract and the confirmation copy (`billing-plan-gates.md`,
    `billing.md:116`, `apps/site/src/components/pricing/questions.ts:77`,
    `docs/mockups/src/screens/design/site/parts/pricing-questions-data.ts:73`).
    It keeps the new charge and makes it explicit. It also closes
    `deletion-copy-omits-seat-changes.md`, whose option A is this one. Effort:
    Small.
  - **B.** Keep the old cancel for a workspace with no report that could have
    reached Stripe, and ask for a final invoice when Stripe could hold
    overage. Cost: a new store query of sent and unknown reports, because
    `ClosingOverageQueue` holds only the unsent count and the active and due
    facts. B puts its check in the closing step of
    `crates/mkc-billing/src/overage_closing.rs`, which `cancel_for_deletion`
    calls at `lifecycle.rs:62-72`. Its queue read counts only reports with
    `sent_at IS NULL`
    (`crates/mkc-store-pg/src/agent_overage_delivery.rs:136-159`), so B needs
    a second aggregate for the sent and outcome-unknown reports of the period,
    a field of `ClosingDelivery::Finished`, and a parameter of
    `BillingProvider::cancel_subscription`. Step 8 of `billing-smoke.md` sends
    its meter event straight to Stripe, so B gives that deletion no final
    invoice and the step fails. With the agent switches off on `main-preview`,
    no Mokly report can prove that path. The seat charge comes back for each
    deletion with overage. Effort: Medium.
  - **C.** Collect the overage on its own invoice, apart from the pending seat
    changes. It needs a Stripe test-mode proof and a second invoice and
    recovery flow. Effort: Large.
  - **D.** Delete the pending seat items before the final invoice. Before the
    cancel, list the pending proration items of the subscription and delete
    each one, as the Stripe cancel reference says: "To prevent billing,
    manually delete them." Then cancel with `invoice_now=true` and
    `prorate=false`, so the final invoice bills only the overage. Each
    deletion drops the seat changes, as on `origin/main`, and the current
    contract and copy stay true. Cost: Mokly is not paid for the seat changes
    of the last period. It needs a provider call that lists with pagination
    and deletes. Both API keys need a write right for invoice items, which Cal
    adds in the Stripe Dashboard, and a leaked API key can then write invoice
    items. A seat write between the cleanup and the cancel still reaches the
    invoice. It needs a client test, a lifecycle test, and a seat change in
    step 8 of `billing-smoke.md`. Effort: Medium.
  - **E.** Bill each seat change when it happens: the three seat writes send
    `proration_behavior=always_invoice`, so no seat item is pending at a
    deletion. It changes the rule of `billing-workers.md:92`. Cost: each seat
    change gets its own invoice and card charge, a failed payment of a seat
    change becomes a new path to an unpaid invoice and `past_due`, and the
    invite copy at `docs/protocol/cloud/billing.md:83` changes. The new field
    must be saved in the seat command, or a seat command of the previous
    release replays its key with a new form. It needs a Stripe test-mode run.
    Effort: Large.
  - **F.** Delete the workspace at once and cancel the subscription at the
    period end, as option D of `workspace-deletion-drops-unbilled-overage.md`
    says. Stripe then bills the seat changes and the overage on its normal
    last invoice. It changes the immediate cancel of the contract on
    `origin/main`. Cost: report and customer records outlive the workspace,
    and the deletion contract, its confirmation, the pricing answer and its
    mockup change. A Stripe test-mode run must confirm the last invoice.
    Effort: Large.
  - **G.** Do A. Also change step 8 of `docs/ops/billing-smoke.md`: after the
    trial ends, add a seat, for example a reviewer, and wait until Stripe
    shows its proration item. After the deletion, confirm that the final
    invoice carries the seat proration line and the known amount on the Agent
    overage line. In the contract, reword "creates a final invoice without
    proration" (`docs/protocol/cloud/billing-plan-gates.md:50-51`), which the
    seat lines contradict, so that it says what `prorate=false` gives: no
    credit for the remaining days. Cost: one more smoke step and one phrase.
    The run needs `main-preview` and Stripe test mode, so an operator runs it
    after the merge, with the open billing smoke task of
    `plans/follow-ups/billing-smoke-not-run-on-main-preview.md`. It is the
    only proof of the two charges that the new copy names, because Stripe's
    cancel guide and its API reference disagree on the overage with
    `prorate=false`. Effort: Small.
  - **H.** Return to the cancel of `origin/main`. Send the empty cancel form,
    so that Stripe removes the pending seat items and makes no final invoice.
    Mokly absorbs the overage of the period. Say so in the deletion paragraph
    of `billing-plan-gates.md`, drop the final invoice sentence from the
    confirmation row at `billing.md:116`, rewrite step 8 of
    `billing-smoke.md`, and record in the agents panel plan the reversal of
    the agent's design call of 2026-12-05. The first merge then changes
    nothing in what a deletion bills. Cost: once the agent switches go on, an
    owner can delete a Team workspace to escape the overage of the period,
    until a later answer, such as F, bills it. The closing step of the overage
    reports then sends reports that no invoice bills, so H keeps it as it is
    or removes it. It needs no unproven Stripe behaviour. Effort: Small.
- **Left out:**
  - Toggling `prorate` alone, because the pending items stay on the final
    invoice. Also, `prorate=true` credits the remaining days, against the
    no-refund rule. If the guide of Stripe holds, `prorate=true` is also what
    bills the overage, so the no-refund rule then excludes each immediate
    final invoice that bills it.
  - A condition on the agent switches, a final invoice only while
    `moklyCredits` or `branchSandboxes` is on, because it ties a billing rule
    to the switches, which Cal declined for the other billing parts on
    2026-12-11, and the charge comes back when the switches go on. Cal also
    chose A of decision 3404 over its E, which tied the overage line to branch
    sandboxes.
  - A Stripe Dashboard workflow that deletes pending items after a cancel. The
    cancel guide says that the workflow "runs when the subscription ends and
    deletes only its pending invoice items", and by then the final invoice
    holds them.
  - A customer balance credit for the seat lines, in place of the deletion of
    D, with the Customers write right that the API key already has
    (`docs/ops/billing-smoke.md:77`). It fails the goal. Stripe Tax is on
    (`automatic_tax` at `crates/mkc-api/src/billing/checkout_input.rs:45`),
    and Stripe applies a balance credit after tax, so the owner still pays the
    tax of the seat lines. Stripe also applies the credit to the next invoice
    of the customer that it finalizes, not to a chosen invoice
    (`https://docs.stripe.com/billing/customer/balance`).
  - A read of the Stripe meter summary as the source of the overage fact of B.
    It misses the events that the closing step has just sent, because Stripe
    shows an event in the summary only after a delay, which step 8 waits for
    (`docs/ops/billing-smoke.md:262-263`). So B still needs Mokly's reports.
  - An edit of the final invoice after the cancel. No Stripe source says that
    the invoice of `invoice_now` stays a draft whose seat lines Mokly can
    delete, and where it does, the edit needs the same new write right as D.
  - A return to the cancel of `origin/main` came back as H. Its earlier reason
    here, that an owner can then delete the workspace to escape the overage,
    is a cost of an agent's design call that Cal can reverse, not a failure of
    the goal. The overage is zero until the switches go on, and the benefit
    that H gives up is unproven while Stripe's guide says that without
    proration all metered usage gets discarded.
- **Wider fix:** F. It has no deletion rule of its own: each charge settles
  through Stripe's normal last invoice, so no rule for one kind of charge can
  change another kind. It changes the immediate cancel of the contract on
  `origin/main`, so it waits for the user. It also needs no answer to the
  disagreement of Stripe's guide and API reference, because Stripe's normal
  last invoice at the period end bills the metered usage, as each renewal
  does.
- **Previous examples:** Commit `028fae9e9` brought in this pending seat
  charge at deletion, which `deletion-copy-omits-seat-changes.md` records for
  the copy.
- **Related:**
  - `workspace-deletion-drops-unbilled-overage.md`: work that waits for the
    same answer. It asks the user and recommends a cancel at the period end,
    option F here, which bills the pending seat changes as A does. Ask the two
    items together.
  - `deletion-copy-omits-seat-changes.md`: the same cause. Option A here is
    its option A, so one change closes both. G closes it too, and so does H,
    because no seat charge is then left to name. It kept the cancel only
    "because commit `028fae9e9` already bills the seat changes", and that
    commit was not a user choice.
  - `rollback-api-cannot-read-metered-lines.md`: a weak link, the same
    deletion cancel. After a rollback, the API of `origin/main` sends the
    empty cancel form, the form of H here, but it cannot decode the cancel
    answer of a subscription with a metered line, and no option here changes
    that. Neither item waits for the other.
  - `billing-smoke-not-run-on-main-preview.md`: the same smoke walkthrough.
    The run of step 8 that G asks for belongs to that open task, which runs
    `docs/ops/billing-smoke.md` on `main-preview`. Neither item waits for the
    other.
- **Recommendation:** G, which differs from the first recommendation, A, by
  one smoke step and one contract phrase. Like A, it gives one rule at Small
  effort and with no new Stripe right: the final invoice bills all that Stripe
  holds for the period, as the period end of F also does. A writes both
  charges into the contract and the copy, and only a test-mode run can show
  what the final invoice holds, because Stripe's cancel guide and its API
  reference disagree on the overage with `prorate=false`. If that run shows no
  overage line, the final invoice bills only the seat changes, and H, or F
  with `workspace-deletion-drops-unbilled-overage.md`, becomes the better
  answer. D stays the choice if Cal wants deletions to keep dropping the seat
  changes and still bill the overage, and it ranks above B. H is the choice if
  Cal wants the first merge to keep the deletion billing of `origin/main`.
- **Action:** ask the user, because the first merge changes what a deletion
  bills on `origin/main` with no decision behind it, and A, D, G and H trade a
  billed seat charge and the overage against the old behaviour, so no option
  is clearly best without Cal.

### Answers of 2026-12-06 recorded in other places

- **552 B** (Milestone 19): one shared definition of a correct Stripe meter
  and price, used by create, sync, start and send. The Milestone 19 branch
  records it.
- **420 C** (agent-runner): a store that acts on refusal reports gives a
  login a new ID at each replace. The agent-runner docs state the rule.
- **203 D, 208 D, 210 D, 211 D, 212 D, 213 A**: the plan `mokly-connect`
  records them.

### Answers of 2026-12-08 recorded in other places

- **473 A and 474 C** (follow-up items of the plan `mokly-connect`):
  Milestone 45 records and builds them.
- **1232 E** (a follow-up item from the review of Milestone 32): the
  [calls from GitHub access](#design) record it, and its branch builds it.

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

Milestone 30 rewrote this design for decision 180 on 2026-12-04. Each item is
my call of the date that it names, or of 2026-11-26 when it names none, unless
it names a decision. "Replaced design calls" at the end lists the calls that
decision 180 replaced.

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
- The runner runs inside `mokly connect` in each branch sandbox, and the link
  carries its protocol (decision 12 E). The link token of `mokly-connect`
  proves the machine, so the `Acceptance` policy is bound to the link and
  takes no runner bearer token.
- The runner saves each event before it sends it, and sends it again until
  the receiver confirms it. So a deploy of `mkc-api` loses no event, and
  each turn gets exactly one end.
- `mkc-api` reaches every runner through the link listener of the plan
  `mokly-connect`. That listener hands the runner stream to
  `runner-receiver`. This plan builds no listener of its own.
- Each turn command carries a turn credential: the gateway URL, a turn token
  that `mkc-api` signs with an Ed25519 key through
  `runner_sidecar::token::sign`, and, since decision 180, the
  `gitCredentialUrl` of `mkc-api`'s Git credential route. The runner revokes
  the token at turn end (decision 6).
- `mkc-api` serves the gateway by embedding the `runner-sidecar` router,
  on its own Kubernetes Service with a long timeout. Reason: decision 6
  puts the gateway in `mkc-api`, and the sidecar docs allow a backend to
  serve the same gateway and also check that the turn still runs.
- The sidecar library loads its logins and its revocation list from files.
  Mokly keeps many logins in Postgres and runs several replicas. So
  `runner-sidecar` gained a login store trait and a revocation store trait
  (Milestone 3), and `mkc-api` implements both over Postgres.
- The sandbox template pins the Mokly CLI that runs `mokly connect`, `claude`,
  `git`, `gh` and Node. The runner inside `mokly connect` has
  `update.enabled = false`. Reason: a template rebuild then changes every
  version at once, as the build template does. Changed on 2026-12-09 by
  Milestone 33: the template also pins Chromium, for the pictures of the
  Mokly MCP server (review finding 2245).
- Secret runs, backend tools, org skills and `skills.enabled` stay off.
  Reason: a source edit needs none of them.
- `mokly connect` starts serve itself and knows its port, so the runner's
  port report stays off.
- The panel shows the runner's file reports: the Git changes and a diff for
  each changed file. Mokly stores no diff of its own.
- A subagent shows as a read-only child thread under its session, as the
  runner reports it.
- The dependency record of the receiver store in `mkc-store-pg`, from
  commit `a3a711ef6` of 2026-12-03. My call of 2026-12-11, after review
  findings 3606, 3656 and 3759 of the first pull request into `main`. The
  records of that pass measure each build against `origin/main` at
  `03b35577c` with `crate-growth.sh` of the shared skills, and
  `.context/agents-panel/fix-round-1-docs/growth.txt` holds the output:
  - **Dependency:** `runner-receiver` of `Firna-AI/agent-runner` at the
    workspace pin `ee58a2d`, `serde_json` 1, `tokio` 1 with `rt` and
    `tracing` 0.1, crates, as direct dependencies of `mkc-store-pg`. Its
    tests add the workspace crates `mkc-live-interface`, `mkc-live-pg` and
    `mokly-test-support`, and the `macros`, `rt-multi-thread` and `sync`
    features of `tokio`.
  - **Need:** `mkc-store-pg` owns every query, so it implements the
    receiver's `RunnerStore` trait over Postgres. `serde_json` encodes the
    runner state and each receipt, `tokio` runs each blocking transaction
    with `spawn_blocking`, and `tracing` logs a store failure. The workspace
    already uses each of the three crates for the same need.
  - **Candidates:** the store in `mkc-api`, left out, because the queries
    of every table live in `mkc-store-pg`.
  - **Signals:** the shared runner repository of decision 8 A, at the pin
    of the other runner crates. The three other crates are already in the
    lock at the same versions.
  - **Brings:** `mkc-store-pg` grows from 87 to 159 packages. The catalogue
    server builds `mkc-store-pg` but runs no runner code. It grows by 13
    packages through `runner-receiver`: `runner-receiver`,
    `runner-transport`, `runner-protocol`, `tokio-websockets`, `futures`,
    `futures-executor`, `rand` 0.10.3, `rand_core` 0.10.1, `chacha20`,
    `ring` 0.17.14, `sha1_smol` 1.0.1, `getrandom` 0.2.17 beside 0.3.4 and
    0.4.3, and `base64` 0.22.1 beside 0.23.1. `ring` compiles its own
    bundled C and assembly code and links no system library. The API build
    gains `runner-receiver`, `runner-transport`, `runner-protocol`,
    `futures` and `futures-executor` the same way, and it already built the
    others. `mokly-cli` already built `runner-receiver` on `origin/main`, so
    it gains none.
  - **Artifact needs:** none. Both cloud images run on Mokly's own cluster,
    and no package links a system library.
  - **Licence:** MIT for the runner crates and `tokio-websockets`,
    Apache-2.0 AND ISC for `ring`, BSD-3-Clause for `sha1_smol`, and MIT OR
    Apache-2.0 for the others, all on the accepted list. Mokly gives the
    images to no one, so they carry no notice.
  - **Consumers inherit:** none. A move of the runner pin updates this
    record in the same commit.

**Branches and sandboxes (decision 180)**

- An agent branch is a branch that Mokly makes for the agent. It belongs to
  one project. It has a start branch, the member who made it, and one Mokly
  sandbox. Sessions run on it as tabs (decision 180).
- The first message of the New branch dialog, or of the Agent tab's draft on
  a branch that Mokly did not make, makes the agent branch, its first session
  and its sandbox. My call of 2026-12-04: no session or branch record exists
  before that message, and a draft lives in the app only. Reason: decision 180
  makes the first message the start, and an empty record would need its own
  cleanup.
- The branch name is `{login}/{city}-{suffix}`: the member's GitHub login in
  lower case, a city from a fixed list, and four random characters from `a`
  to `z` and `0` to `9`, as Conductive's decision 53 does. The name is unique
  in the project. My call of 2026-12-04, from decision 180: lower case,
  because GitHub logins ignore case and Git branch names do not.
- The sandbox clones the start branch at its newest commit with a Contents
  read token of the repository, as a build does, and makes the agent branch
  there. It then starts `mokly connect` with a one-use code in
  `MOKLY_CONNECT_CODE`. My call of 2026-12-04: the clone uses the
  installation token, because no turn runs yet, and the Git credential route
  answers only while a turn runs, as
  [The GitHub Token Of A Turn](../docs/protocol/cloud/github-app-requests.md#the-github-token-of-a-turn)
  says. Changed on 2026-12-09 by the review of Milestone 45: the reason no
  longer says that the member's token serves turns, because the member's user
  token never enters a sandbox (decision 474 C).
- The stage keeps the screens of the start branch until serve is ready, then
  shows the live screens (decision 180).
- The sandbox runs while a turn runs or a reader shows the branch. After 10
  minutes with neither, it pauses. The next message resumes it. Opening the
  branch does not resume it. My call of 2026-12-04, which keeps the earlier
  10 minutes: a resume only on a message keeps a reader who only looks from
  pausing another member's sandbox. Changed on 2026-12-04 by decision 501 E:
  each running sandbox of a workspace also pauses when the workspace's
  sandbox time ends, and a message then resumes nothing.
- While the sandbox is paused, the stage shows the newest publication of the
  agent branch, or of its start branch when the agent branch has none, and the
  pill says Paused. My call of 2026-12-04. Reason: a paused sandbox serves no
  screens, and the branch's own publication is the newest pushed state.
  Replaced on 2026-12-10 for publication updates by the session screens
  call for View latest. The pill still says Paused.
- A workspace runs at most two unpaused branch sandboxes (decision 154 B). A
  start or a resume past the limit pauses the sandbox that has been idle
  longest. When both run a turn, the API refuses with `agent-sandbox-limit`
  (decision 150 D).
- A lost sandbox frees its place at once. The next message starts a new
  sandbox from the branch as pushed, and the log says that the edits that
  were not pushed are lost (decision 151 A).
- No session and no branch ends. Decisions 175 C and 180 replaced the session
  end of decision 31 C.
- A deployment setting caps the running branch sandboxes of each `mkc-api`
  process, as `MKC_BUILDS_PER_PROCESS` does for builds.
- A reconciler in `mkc-api` destroys each sandbox that no agent branch holds,
  like the build sandbox reconciliation.

**Sessions**

- A session is one runner thread in its branch's sandbox. It has a starter
  and, after its first turn, a title. A message during a turn steers the
  running turn, and Stop interrupts it, as the runner supports.
- Every reader with member access can read every session of the project.
  Owners, admins and members start agent branches and add sessions to any
  agent branch of the project. Only a session's starter sends its messages
  and stops its turns. Reviewers start nothing. My call of 2026-12-04: any
  member can add a session to another member's branch, as a Conductive
  workspace is shared, and the starter rule stays, so that each turn's
  login and Git token are its starter's.
- A small model names each session tab from its first message (my call in
  decision 180). Until then, the tab says Untitled.
- The × of a tab hides it for that reader only. The session history at the
  row's end lists every session of the branch and shows a hidden one again
  (decision 175 C).
- A turn stops after 2 hours (decision 42 B).
- The agent's web tools stay off, because the task is a source edit.
- Claude only in v1 (decision 180). The composer offers the Claude models
  and efforts that the runner's pin offers, with Opus at High first, as the
  approved drafts show. My call of 2026-12-04.
- The base instructions of a session say nothing about commits or pushes
  (decision 174 C).

**GitHub access in the sandbox (decision 180)**

- The sandbox has `git` and `gh`. In a turn, both get the turn's own GitHub
  token through the runner's Git credential helper, which calls `mkc-api`'s
  Git credential route with the turn token, as Conductive's
  `docs/protocol/github-tokens.md` does. The route makes that token from the
  turn starter's GitHub App user token. Outside a turn, `git` and `gh` get no
  GitHub access. Changed on 2026-12-08 by decision 474 C: the turn gets a
  token of its own, and the starter's user token never enters a sandbox.
- So `mkc-api` keeps each member's GitHub App user token and its refresh
  token, encrypted, from the GitHub sign-in or the connection of a GitHub
  account. This changes the rule of `github-app.md` that provider tokens are
  discarded after use, as decision 180 requires.
- The author and committer of each commit is the turn starter: the display
  name of the GitHub account, or its login, and its GitHub no-reply address,
  through the runner's `commitAuthor`, as Conductive's decision 231 does.
- The GitHub App keeps Contents write and Pull requests write. A user token
  can push only where the App and the member both can write.
- A member without a connected GitHub account sees no + and no Agent tab. A
  start from such a member gets `permission-denied`, as a reviewer's start
  does. My call of 2026-12-04, because the panel never offers that start, so
  no reader needs its own reason.
- A project with no linked repository, or no installation of the App on it,
  shows no + and no Agent tab (decision 152 A). A start on such a project
  gets `permission-denied`, as decision 1200 E says.
- Open pull request opens the agent branch's pull request into its start
  branch with the token of the member who presses it (decision 177 B). Each
  member who can add a session can press it. It shows once the branch
  is on GitHub, as the App's `push` events report. My call of 2026-12-04:
  the start branch is the base, because the New branch dialog has no target
  choice. A pull request carries only the pushed commits (decision 174 C).

**The Mokly MCP server (decision 176 A)**

- The sandbox's Mokly MCP server lists the catalogue's entries, renders a
  screen to a picture, and reads serve's build errors (decision 176 A).
- My call of 2026-12-04: `mokly connect` runs it and registers it with its
  embedded runner, so every agent process of the sandbox gets it and
  `mkc-api` sends no `mcpServers`. Reason: `connect` knows the port of serve,
  and the API does not. The plan `mokly-connect` makes the registration.
- My calls of 2026-12-09, from Milestone 33, under rule 185:
  - `mokly mcp` is a hidden command, as `connect` is, so the top-level help
    and the guides that `origin/main` ships stay the same. It runs on Linux
    and macOS, as `connect` does. On Windows `mcp` is not a command, so
    `mokly mcp` keeps its `cli-invalid` failure there.
  - The server is the new crate `mokly-mcp`, and the CLI composes it. It
    implements the MCP stdio protocol itself, as the agent runner and
    Conductive do. Not chosen: the `rmcp` crate, a second MCP stack beside
    the runner's for three tools.
  - The tools are `list_entries`, with an optional `query`, and
    `render_entry`, with `path`, `viewport`, `colorScheme` and `fullPage`.
    "Entry", not "screen", because both tools take every kind of entry.
  - The server reads serve's catalogue index at each call and keeps no
    catalogue state. It accepts only the index format version of its own
    build, and it ignores unknown fields, as the viewer does, because the
    serve of the checkout can be another Mokly release.
  - A picture comes from headless Chromium, which loads the view's document
    from serve as the viewer's frame shows it: page scripts off, the frame
    sizes of the viewer, desktop 1280 × 800 and mobile 390 × 844, a
    component's content box laid out at the desktop size, a device scale
    factor of 1, and the view's colour scheme. `fullPage` takes up to
    4,000 pixels of height. The render sidecar renders the document inside
    serve. It returns HTML only, so a browser makes the picture.
  - The server finds Chromium through `MOKLY_BROWSER`, then a Chromium name
    on the absolute entries of `PATH`, then, on macOS, the Chrome and
    Chromium app bundles. Mokly bundles no browser. The branch sandbox
    template installs one (Milestone 9).
  - Each picture starts its own browser with a private profile folder. The
    server drives it over a DevTools pipe, not a port, so no other local
    process can drive it, and it exits when the server dies. It runs without
    Chromium's sandbox, as Playwright's default does, because serve already
    runs the checkout's code as the same user.
  - Without a valid `MOKLY_SERVE_ORIGIN`, the server still starts and lists
    its tools, and each call answers an error that names the variable,
    because `connect` leaves the variable out when it cannot open the origin.
  - The `initialize` answer gives MCP instructions that tell the agent to
    check each screen edit with the tools before it ends a turn, the purpose
    of decision 176 A.
  - When serve cannot render a document, the tool error names the check of
    the guide "Validate a catalogue", because the agent cannot read the
    terminal of serve. The options check of decision 2200 found the first
    text, which pointed to that terminal.
  - The browser gets its DevTools pipe on descriptors 3 and 4 through a new
    function of `mokly-platform`, which holds the only `unsafe`, so that the
    new crate keeps the workspace lints that forbid `unsafe`.
  - The dependency record of the new crate:
    - **Dependency:** the workspace crate `mokly-mcp`, and the `io-std`
      feature of `tokio` in `mokly-cli`.
    - **Need:** the MCP stdio protocol and the reads of serve. The standard
      library has no HTTP client, and the runner's MCP code is private to
      `runner-core`.
    - **Candidates:** `rmcp`, the official Rust SDK, lost: it adds a second
      MCP stack and its own dependencies for three tools, and the runner and
      Conductive write the same protocol themselves.
    - **Signals:** none, because no external crate is new.
    - **Brings:** `mokly-cli` from 439 to 440 packages, the new crate only.
      `mokly-mcp` has 154 packages, each of them already in the build of
      `mokly-cli`. No native library.
    - **Artifact needs:** Chromium on the machine for `render_entry`, found
      at each call. Without it, that tool answers a tool error.
    - **Licence:** MIT, as the other Mokly crates. No new notice.
    - **Consumers inherit:** none.
  - The dependency record of the `process` feature of `rustix` in
    `mokly-cli`, from commit `1c47a0045`. My call of 2026-12-11, after the
    check of review finding 3606, measured as the record of the receiver
    store under "The shared runner" says:
    - **Dependency:** the `process` feature of `rustix` 1.1, a crate that
      `mokly-cli` already declares with `system` and `fs`.
    - **Need:** `mokly mcp` reads the effective user ID with
      `rustix::process::geteuid`, because Chromium refuses its sandbox
      when it runs as root. The standard library has no call for the
      effective user ID, and `libc::geteuid` needs `unsafe`, which the
      workspace lints forbid.
    - **Candidates:** `nix`, left out, because it is a second crate for
      the Unix API.
    - **Signals:** `rustix` 1.1.6 of the Bytecode Alliance is locked,
      released 2026-10-27, about 1.6 billion downloads. Its advisory
      RUSTSEC-2026-0486 is fixed in 1.1.6.
    - **Brings:** none. The build of `mokly-cli` grows from 439 to 440
      packages against `origin/main`, the crate `mokly-mcp` of the record
      above only. The feature adds no package and no native library.
    - **Artifact needs:** none.
    - **Licence:** Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT,
      already in the shipped binary. No new notice.
    - **Consumers inherit:** none.
- My calls of 2026-12-09, from review round 1 of Milestone 33. They replace
  parts of the calls above, which stay as the record:
  - A component always shows its desktop view, as its frame in the viewer
    does, and `viewport` has no effect on it. Its picture lays out at the
    desktop frame for the measurement of its content box, and then again at
    its own frame, twice the box's offset plus its size on each axis, rounded
    up, as the viewer sizes a component's frame. It replaces "a component's
    content box laid out at the desktop size", because a member never sees a
    component's mobile document, and the frame keeps the margin around the
    content (findings 2201 and 2241).
  - A page or a document without a viewport lays out at the widest reading
    frame of the viewer, 760 × 800, in place of the desktop frame, because the
    viewer shows a page and a document in a reading frame of at most 760
    pixels (the check of finding 2201).
  - The browser turns scripts off in each of its renderer processes from
    their start, with `scriptEnabled=false` in its Blink settings, and keeps
    the page setting as a second guard. Reason: with the page setting alone,
    a frame in another process, such as a frame from another site or a
    sandboxed `srcdoc` frame, ran its scripts (finding 2202 and its check).
  - The JSON text of one `list_entries` answer holds at most 50,000
    characters. Past that, the answer keeps the first entries in path order
    that fit and adds `omitted` and `hint`. Reason: the list of the example
    catalogue alone is about 60,000 characters, and Claude Code refuses or
    sets aside a tool result past its limit (finding 2205). Not chosen: one
    budget for every tool answer, because one tool only has a growing answer
    now.
  - On SIGTERM, SIGINT or SIGHUP, the server ends as at the end of its input,
    so each browser ends and each profile folder goes. A failed standard
    input ends it with status 1, as a failed standard output does. Reason: an
    MCP client can end a slow server with a signal (the check of finding
    2204).
- My calls of 2026-12-09, from review round 2 of Milestone 33. They replace
  parts of the calls above, which stay as the record:
  - The picture browser runs in Chromium's own sandbox. When a browser with
    the sandbox stops before its first answer, the server starts it again
    without the sandbox. When that browser answers, each later browser of
    the run starts without the sandbox. As root, each browser starts without
    it. The server writes one warning with the cause to standard error. A
    browser that also fails without the sandbox turns nothing off, because
    its cause is not the sandbox. It replaces "It runs without Chromium's
    sandbox, as Playwright's default does". Reason: a document can load
    images, fonts and frames from other sites, and the sandbox keeps their
    parsers away from the rights of the server's user. Serve runs the
    checkout's code, not content from other sites (finding 2250 and its
    check). Not chosen: a refusal of the picture without the sandbox,
    because the sandbox cannot start as root and on many hosts.
  - The browser gets only the variables of the server's environment that it
    needs, such as `HOME`, `PATH` and the locale, font and proxy variables,
    so that content from other sites cannot read a credential of the agent
    (the check of finding 2275).
  - The error of a browser that stops before it answers names the `:FATAL:`
    line of its error output, because Chromium ends that output with a long
    stack trace (the probe of check 2250).
  - `mokly mcp` writes each warning of the `mokly_` crates to standard error
    through the warning layer of `connect`, which both commands now share,
    because the server otherwise drops them (finding 2253). The warning of a
    browser without the sandbox is one sentence with its cause, as each
    warning in the list of `mokly-connect.md` is.
- The orchestrator's call of 2026-12-09 under rule 185, for item 2279 of the
  review of Milestone 33, which Cal can reverse: a picture browser without
  Chromium's sandbox loads only the serve origin. Its proxy is a dead address,
  loopback port 0, where no socket can listen, and only the serve origin
  bypasses that proxy. Review finding 2282 moved it from port 1, where a
  container or macOS lets another user listen. The answer line of its picture
  ends with " · without content from other sites". Reason: a renderer without the sandbox parses each image,
  font and frame that it loads with the rights of the server's user, and in
  the branch sandbox that user holds the tokens of the turn. Cost: on a host
  where the sandbox cannot start, an image, a font or a frame from another
  site is missing from the picture. Not chosen:
  - Change nothing, because the exposure then stays on each host where the
    sandbox cannot start.
  - A refusal unless a setting allows the browser without the sandbox,
    because pictures then fail on such a host.
  - A bound on the age of the Chromium pin of the template, because it
    protects only the branch sandbox, and only against known bugs.
  - A separate user as root, because its tests need a root host, and it does
    nothing for a host where the server does not run as root.
- The orchestrator's call of 2026-12-09 under rule 185, for item 2285 of the
  review of item 2279, which Cal can reverse: **A**. The section "Serve
  Origin" of `mokly-mcp.md` states that the server trusts the process that
  answers on the serve origin, and that a `MOKLY_SERVE_ORIGIN` that a person
  sets must name a port that only the user of the server holds. Reason: under
  `connect`, the command holds the port of its origin for its whole run. The
  follow-up item
  [mcp-serve-port-taken-while-serve-is-down.md](./follow-ups/mcp-serve-port-taken-while-serve-is-down.md)
  keeps the wider fix D, decide after merge.
- My calls of 2026-12-10, for the tool part of decision 2200 F:
  - The tool is `build_errors`, with no arguments, because the agent asks one
    question: whether serve has taken its edits, and what failed.
  - It reads the build state about four times each second, and it answers
    when serve stays settled for one second, or after 60 seconds. Reason:
    serve counts a change only after its watcher reports the change, so a read
    right after an edit can show the state before the edit. Not chosen: one
    read, because it can report a success for an edit that serve has not
    taken.
  - A 503 means that serve is not ready, and the tool reads on, because
    `connect` answers 503 while serve restarts.
  - The answer is the build state as JSON with `settled`, within the
    50,000-character bound of `list_entries`, so that the agent reads the
    fields of the page of the route.
  - A 404 is a tool error that names the shipped check, never an answer with
    no errors.
  - The failed rebuild line ends with the first line of the first diagnostic,
    so that no mark follows the words of serve. A failed read of the build
    state adds no line to `list_entries` or `render_entry`, because their own
    answer stays true.
  - The `initialize` instructions name `build_errors`.
- My calls of 2026-12-10, from the two review rounds of the tool part. They
  replace parts of the calls above, which stay as the record:
  - A read confirms the quiet second only when it starts at least one second
    after the first settled answer, because serve takes its state when it
    handles a read, and a slow answer can carry an older state (finding
    2320).
  - One deadline bounds the whole wait for serve, also while a read still
    runs (finding 2323). A reply that the tool received before the deadline
    still counts, so the answer can come a moment after 60 seconds, while the
    tool decodes that reply and writes its answer. Reason: the reply holds a
    state that serve took before the limit, and in the release build the
    delay is a few milliseconds for a realistic state. Not chosen: a decode in
    a separate job that the deadline can stop, because it turns a true success
    into `settled: false`, still writes the answer after the limit, and adds a
    job boundary to each read (finding 2325).
  - Each diagnostic text that a tool answer shows holds at most 8,000
    characters, and a longer text ends with " … {n} more characters", so that
    one long error leaves room for the others (finding 2321). The 8,000
    characters include the mark, so a cut never makes a text longer (finding
    2327). The failure line uses the same bound, so a cut line ends with that
    mark. The hint of a cut answer says to wait when the cut leaves out only
    pending views (finding 2321).
  - When a cut answer holds no rebuild diagnostic and no failed view, its hint
    names the strict build, because a later error never passes an earlier
    one, so the answer holds no error to fix. Not chosen: a skip of a failed
    view that can never fit, because only a declared path that no buildable
    catalogue holds reaches the case, and the skip still needs this hint when
    no error fits (finding 2326).
  - The picture page says that the rebuild line flags an old picture only
    while serve reports the rebuild of the edit, because one read after the
    picture cannot prove that serve took the edit (finding 2328).
  - The rebuild line follows the newest rebuild: the failure line only when
    it failed, and a line that says that it has not finished while it waits
    or runs, because an older failure that a waiting rebuild can repair would
    otherwise read as the result of the repair (finding 2322). The failure
    line keeps the words of decision 2200 F.
  - Each tool refuses arguments that are not a JSON object, such as an array,
    while the tools are not on `origin/main`, because a refusal after the
    merge would change shipped behaviour (finding 2324).

**Logins (decisions 4, 14 and 15 D)**

- v1 connects Claude only (decision 180). A personal login is a Claude
  subscription token, an Anthropic API key, or an own endpoint. It lives in
  the You section of settings.
- A workspace login is an API key or an own endpoint. An admin sets it in the
  Workspace section. A subscription cannot be a workspace login, because the
  vendors' consumer terms forbid sharing an account. Conductive has the same
  rule.
- Each turn picks its login when it starts: the starter's personal login,
  then the workspace login, then Mokly credits (decision 14). A turn keeps
  its login until it ends.
- Mokly's own API keys are hidden logins of the gateway. They are API keys,
  never subscriptions.
- Logins are stored encrypted and never reach a sandbox. Narrowed on
  2026-12-11 by decision 3650 D: Mokly sends no login into a sandbox, and an
  own endpoint that sends its key back in a successful answer can expose that
  key to code in the branch sandbox, as an accepted risk.
- My calls of 2026-12-02, from the mockups: two panes hold the logins, both
  titled Agents, one in the You section and one in the Workspace section.
  Each lists Claude with the kind of its login and a row menu with Replace
  and Remove, or with Connect. Connect opens a modal with a switch of the
  kinds that the pane offers, as Conductive's Connect form does. The settings
  rail names each group by its section, so that assistive technology tells
  the two Agents links apart. Changed on 2026-12-04 by decision 180: the
  Codex row is later work.

- My calls of 2026-12-04, from Milestone 6:
  - One table holds the personal and the workspace logins, one for each
    owner and agent. Each login is sealed with AES-256-GCM. The associated
    data binds the login ID, the owner and the kind, so a copied row never
    opens as another login. Reason: Conductive's org logins have the same
    rule, and Milestone 32 can seal GitHub tokens the same way.
  - The keys come from one optional setting, a list of key IDs and keys. The
    first key seals, and every listed key opens. Without the setting, the API
    starts, and the login routes answer `operation-unavailable`. Decision 402
    asks where the deployed key comes from.
  - The routes are `GET /v1/account/agent-logins`, `PUT` and `DELETE
/v1/account/agent-logins/{agent}`, and the same three under
    `/v1/workspaces/{workspaceId}`. A read gives the agent and the kind only.
    They need no new reason code.
  - No write decrypts a stored secret, so no edit can write back a token that
    it read earlier, as the agent-runner store guarantees require.
  - An own endpoint needs an `https` address with a DNS host name that has a
    dot, and no IP address, `localhost`, user name, password, query or
    fragment. Development also takes `http` on a loopback address. A key has
    no prefix check, so a new vendor prefix breaks nothing.
  - The login order of decision 14 is a store read. Milestone 11 calls it.
- My calls of 2026-12-05, from the answers to decisions 400 to 403:
  - A subscription token follows the key rule, 1 to 4096 visible ASCII
    characters with no prefix check. The workspace route has its own body
    schema without the subscription, so the generated app types show the
    rule, and a subscription body there gets `validation-failed`. No new
    reason code.
  - The mark keeps the time and the cause, `unauthorized` or
    `refresh-rejected`, and a read gives only `state`, `ready` or
    `refused`. A mark applies once and only to its login ID, so a late
    report for a replaced login marks nothing.
  - The panel line shows for a skipped workspace login too, because the
    text of option C says that the panel shows a line when a turn skips a
    marked login.
  - The key secret's purpose is `secret-keys`, not a login name, because
    Milestone 32 seals GitHub tokens with the same keys. A pull request
    preview keeps its own generated key in its Secret `preview-sign-in`,
    which only the API reads.
- The dependency record of `base64` in `mkc-config`, from commit
  `bfe2477ba` of 2026-12-04. My call of 2026-12-11, after the check of
  review finding 3606, measured as the record of the receiver store under
  "The shared runner" says:
  - **Dependency:** `base64` 0.23.1, a crate.
  - **Need:** `mkc-config` decodes each key of `MKC_SECRET_KEYS` from
    base64url. The standard library has no base64 decoder, and `mkc-api`
    already declares the same version.
  - **Candidates:** none, because the dependency is already in the lock
    and in the build of `mkc-config`.
  - **Signals:** already in the build. Its one RustSec advisory,
    RUSTSEC-2017-0004, is fixed from 0.5.2.
  - **Brings:** none. The build of `mkc-config` keeps its 165 packages,
    because one of its dependencies already built `base64` 0.23.1. No
    native library.
  - **Artifact needs:** none.
  - **Licence:** MIT OR Apache-2.0, already in the build.
  - **Consumers inherit:** none.

**Usage (decisions 11, 13 and 17)**

My calls of 2026-12-02, from the brainstorm of that day:

- A Mokly credit is US dollars at the provider's list price, with no markup.
- The gateway meters each answer on Mokly credits from the provider's usage
  numbers in that answer. It keeps nothing else. `runner-sidecar` has a
  usage sink for this, on the gateway's task tracker (Milestone 18).
- The runner reports no usage, because the agent's code can reach the
  runner.
- When a pool and its overage limit are spent, the revocation store refuses
  the next request, and `mkc-api` stops the turn with its own reason.
  Replaced on 2026-12-08 by my call of Milestone 46: the request hooks refuse
  it, and the revocation store checks only the turn row.
- Every model and fast mode costs its list price. A model with no known
  price costs the highest price of its agent.
- Minutes come from `mkc-api`'s records of unpaused branch sandboxes, per
  second. Paused time and builds use no minutes. Changed on 2026-12-04 by
  decision 180: the minutes count branch sandboxes, not sessions.
- A Team pool resets at the start of each billing period, and a Free pool
  on the first of each calendar month at midnight UTC. Neither rolls over.
  A Team pool grows when an Editor seat is added and does not shrink within
  the period. A trialing workspace gets the Team pool. My call of
  2026-12-03, which replaces the calendar month for Team: a Team workspace
  gets the pool of each period that it paid for, as Amp's paid tiers do,
  and decision 45 A then needs no split month. Replaced on 2026-12-05 by my
  call 505 F below: a Team pool follows the Editor count, so it can also
  shrink within the period. Narrowed the same day by my call 550 D below: a
  trialing workspace gets no paid overage.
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

My calls of 2026-12-04, from Milestone 19:

- The ledger keeps exact amounts in nanocents, 1e-11 US dollars, and token
  prices in millicents per million tokens, so each sub-cent price stays
  exact. Reason: the overage reports only whole cents (item 143 A).
- The price table holds the Claude list prices of 2026-12-04 from
  Anthropic's pricing page, with fast mode, US-only inference at 1.1 times,
  web searches at 1 US cent each and the two prompt tiers of Haiku 5.5. A
  model name matches its longest known prefix, alone or with a date.
- Usage of a period is the sum of the ledger entries in its window, so the
  Free pool after a downgrade counts the minutes of that calendar month with
  no special case (decision 45 A).
- A Team pool takes the larger of its stored amount and the Editor count at
  each charge or read. A seat added and removed between two of those leaves
  no trace. Reason: the seat worker has no hook for the pool. Replaced on
  2026-12-05 by my call 505 F below: the pool takes the Editor count at each
  charge or read, and it keeps no stored largest amount.
- A Team workspace without a current Stripe period, such as the preview
  Team workspace, uses the calendar month and gets no overage.
- An overage report that Stripe has not taken within its 24-hour identifier
  window, or whose time is past Stripe's 35-day limit, ends as failed with
  an error log, and its cents are not billed. Reason: a resend after the
  window could bill them twice. Changed on 2026-12-05 by decision 502 F: the
  24 hours count from the first attempt whose outcome is unknown, and an
  operator command sends again each stopped report that cannot bill twice.
- The site states four pool facts and no overage minute price, because no
  site page shows that price.

My calls of 2026-12-05, from the Milestone 19 review, under decision 181 C.
Cal can reverse each one.

- Overage needs a confirmed metered item: the workspace's live subscription
  holds an item on the verified overage price and its meter, which Mokly read
  back from Stripe. Without it, the workspace has no overage room and stops
  at its pool, as for a failed price check (decision 41 A). The charge, the
  availability checks and the pool read share this one rule. Reason: Stripe
  bills overage only through that item, so a cent counted without it is never
  billed (review 504 B).
- A Team trial gets no paid overage, and it keeps the Team pool. Reason:
  Stripe does not bill usage during a trial, so Mokly would absorb each cent
  (review 550 D). This narrows my call of 2026-12-02 "A trialing workspace
  gets the Team pool", and it replaces nothing of Cal's.
- A Team pool follows the Editor count at each read or charge, and it no
  longer keeps its largest size within the period. A removed Editor lowers
  the pool, also below the use of the period, and a charge keeps the split
  that it stored. Reason: no stored growth can then miss a seat change, and a
  brief seat adds its share only while it exists (review 505 F). This
  reverses my call of 2026-12-02 that the pool does not shrink within the
  period, and my call of 2026-12-04 that it keeps the larger of its stored
  amount and the Editor count.
- When an owner deletes a Team workspace, new overage stops, the due reports
  get one more send, and the cancel asks Stripe for a final invoice now, with
  no proration. That invoice bills the overage that Stripe holds, and Mokly
  absorbs the overage that is still unsent. Reason: the immediate cancel
  otherwise drops the period's overage, and the owner still leaves at once
  (review 551 F). Its option D, a cancel at the period end, stays for Cal,
  because D reverses the immediate cancel. Changed on 2026-12-11 by decision
  3753 A: that invoice also bills the seat changes of the period that no
  earlier invoice billed, and "no proration" means no credit for the
  remaining days. Whether the invoice bills the overage with `prorate=false`
  waits for the test-mode check of Milestone 17.
- An overage report that the worker cannot send before the invoice of its
  period closes ends as a typed `missed-invoice` failure with an error log,
  and Mokly absorbs its cents. A configured finalization grace, one hour by
  default, sets that close. A report that a temporary failure stopped can be
  sent again safely with an operator command, as decision 502 F says.
  Reason: Stripe accepts a late event but leaves it off both invoices, so the
  report would look sent (review 554 E).
- A live subscription whose metered item is on another meter or price moves
  to the verified overage price at once, in Stripe's flexible billing mode,
  which Checkout now sets. A subscription in the classic mode keeps no
  overage room and moves at its renewal. Until Mokly reads the moved item
  back, the first call keeps the workspace at its pool. Reason: Stripe sends
  each event to the current meter only, so an item on an old meter bills no
  overage (review 553 E).

My calls of 2026-12-05, from the docs of decisions 500 and 501:

- The Team spent notice says "Sessions resume on {date}", with the day on
  which the billing period renews, and "This workspace used its {minutes}
  session minutes.", with no month. An owner gets **Open billing**, and
  everyone else reads "Ask an owner to raise the overage limit.". Reason: it
  follows the Free notice, its headline already names the renewal day, and a
  Team line never names a calendar month (item 142 A).
- A reader who can start sees the spent notice before a send in the Agent
  tab, in a draft tab of the tab row's +, and in the New branch dialog.
  Milestone 43 draws where it stands in each. Reason: the spent fact of
  decision 500 E serves each place where a message would start sandbox time.
- The spent notice comes before the no-login notice of Agent logins. Reason:
  decision 501 E puts the minutes refusal first, and a login brings back no
  sandbox time.
- A turn that Mokly stops because the workspace's sandbox time ended ends
  with "This turn stopped when the session minutes ran out.", and a turn
  that Mokly stops because its Mokly credits are spent ends with "This turn
  stopped when the Mokly credits ran out.", in place of "You stopped this
  turn.". Reason: each stop by Mokly says why, as the 2-hour stop of
  decision 42 B does. A design call of 2026-12-05 under decision 181 C.
- The member sentence of the Team spent notice stays "Ask an owner to raise
  the overage limit." also in the rare cases where a higher limit brings
  back nothing: a trial, a missing metered item, or a failed price check.
  Reason: the headline already gives the right date, and Billing names the
  cause to owners (`plans/follow-ups/agent-pool-read-hides-unavailable-overage.md`).
  A design call of 2026-12-05 under decision 181 C.

My calls of 2026-12-08, from Milestones 43, 44 and 20, under decision 181 C.
Cal can reverse each one.

- The agent pool of the billing read, and the answer of the limit write, carry
  the overage minute price as `overageMinuteMillicents`: the catalogue amount
  on every Team pool, also in a trial or while overage is unavailable, and null
  on Free. The pane formats it in the limit field's helper. Reason: the helper
  names the price, and the read's contract says that the client never types a
  price. The work became Milestone 44, and Milestone 20 depends on it, because
  no work of Milestone 20 had started, so no part of it needed a milestone of
  its own after the backend work.
- The Team spent notice is the screen `credits/team-spent` beside the Free
  `credits/spent`, with a `reader` variant, as `credits/limit` is drawn. The
  owner's **Open billing** takes the primary tone, as the Free notice's one
  action does, and opens Billing at the pool, at its limit. Reason: each spent
  notice has one way on, and the drawings of the two plans then match.
- On a spent pool, the bar's + still opens the New branch dialog. The dialog
  keeps its top row, and the spent notice stands in place of its field and its
  foot, because the clip, the model menu and **Create** act only on a message.
  Reason: `agent-usage-notices.md` puts the notice in the dialog, and a
  hidden + would not say why no branch starts. `viewer-chrome-agent.md` states
  it.
- A draft tab on a spent pool keeps its body, "Claude works on {branch}, in
  the same sandbox as the other sessions of this branch.", over the notice.
  Reason: the body says where the session runs, and the notice says when.
- After a stop at spent minutes, the spent notice takes the composer's place
  and the pill says Paused. After a stop at spent Mokly credits, the notice of
  the next turn takes it: for Team at its limit with no login, the notice of
  `credits/limit`. Reason: the log note says why the turn stopped, and the
  notice says what the reader can do next.
- The New branch dialog, the draft tab and the minutes stop draw the Team
  owner's notice only. Reason: the Free and the member forms use the same
  notice part, and `credits/spent` and `credits/team-spent/reader` draw their
  words.
- Billing's Resets fact reads the UTC day on Free, the first of the month
  wherever the reader is, and the reader's own day on Team, as Renews does.
  Reason: a Free pool resets at midnight UTC on the first, as `billing.md`
  says, and a Team pool when its billing period renews.
- The pane formats the minute price from the whole millicents with at least
  three decimals, "$0.003", and a read with no price leaves the helper "US
  dollars a month.". A Team fact whose amount the read does not carry is left
  out. Reason: the pane never states a price or an amount of its own.
- The Overage fact reads "{spent} of your {limit} limit" when the limit is
  above zero and the overage reaches it, and "{spent} until {date}" otherwise.
  Reason: at a zero limit the words of a reached limit would name a limit that
  the owner never set.
- Save limit sends only a whole number of US dollars in the write's range that
  differs from the saved limit, and the field owns a `validation-failed`
  refusal, as the other settings forms do. A value that the app's resource
  hook stores with `set` now ends each read in flight, so the saved pool stays
  on screen. Reason: option B of [`plans/follow-ups/resource-set-loses-to-older-read.md`](https://github.com/mokly-ai/mokly/blob/416dbb94c62291c9772605c8d73d73dc457df5a7/plans/follow-ups/resource-set-loses-to-older-read.md?plain=1#L19),
  which this branch fixes and deletes.
- An owner can type the overage limit in the usual forms of a whole amount: a
  leading `$`, commas between groups of three digits, and a final `.00`. Other
  text leaves Save limit disabled, and the helper names the rule: "Whole US
  dollars a month. Overage costs {price} a minute and the list price of
  credits.". A successful save drops the field's draft, so the field shows the
  saved number. Reason: review finding 1400 of 2026-12-08. No comma or dot that
  could change the amount is read, so no typing saves a limit 100 times too
  high, and the helper explains the rest without a new drawn state.

My calls of 2026-12-02, from the mockups of Milestone 1:

- The screens call the sandbox minutes of a pool "session minutes".
  Reason: "sandbox" is an internal noun, which stays out of primary copy.
- While a turn runs on Mokly credits, one line over the composer says what
  is left this period. Low credits and overage take the warning ink, and on
  Free the line names the member's own trial credit. A notice takes the
  composer's place when no login can run the next turn, or when a Free
  workspace's minutes are spent. Changed on 2026-12-04 by decisions 500 E
  and 501 E: a Team workspace that gets no new sandbox time gets a notice of
  its own, the spent notice comes before the no-login notice, and a reader
  who can start sees it before a send.
- Billing shows the pool under the plan in every Billing drawing: the
  session minutes, the Mokly credits and the overage of the period, the reset
  day, and the owner's overage limit field. An admin reads the limit as a
  fact. The pool comes with the billing read, so the pane's waits draw it
  as bars.
- Save limit's write follows the other settings saves. While it runs, the
  control reads Saving…, screen readers hear "Saving the overage limit…", and
  the field keeps the typed limit and waits disabled. A refusal while Mokly
  is busy draws the registered write-failure fragment, with Try again.
- The pricing page states the pools in an Agents group of its comparison
  table, and its plan frames stay as they are.
- `docs/mockups/src/fixtures/agent-usage.ts` holds the amounts of decision 17
  in one object, `poolAmounts`. The pricing page's test copy repeats them as
  literals.

My calls of 2026-12-02, from the mockups of Milestone 23, as items 121 A and
142 A changed them on 2026-12-04:

- When a Team workspace's Mokly credits and overage limit are both spent,
  and no login of the member's own or of the workspace's can run the next
  turn, the panel shows the no-login notice of Agent logins. Its line says
  "This workspace is at its overage limit until {date}.", with the date on
  which the billing period renews (item 121 A). The Team credit lines and
  Billing's overage line name the period by the same rule (item 142 A).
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

**Connected machines (decision 12, narrowed by decision 180)**

- The plan `mokly-connect` builds the link. Mokly's branch sandboxes run
  `mokly connect`, so this plan builds no separate runner listener and no
  sandbox port path. In v1 only Mokly sandboxes run it (decision 180).
- The session host reaches each branch's serve through the link. The link
  forwards only to the serve that `mokly connect` started, on loopback.
- The session host runs on the catalogue domain, because the screens are
  user content. It reaches serve through the internal screen route of
  `mokly-connect`. My call of 2026-12-02, from that plan.
- Commands reach the replica that holds a link through a Postgres notice.
  My call of 2026-12-02, from the recommendation of `mokly-connect`.

**The panel (decisions 30 C and 180)**

My calls of 2026-12-04, from the drafts that Cal approved that day
(`drafts/agents-panel-v3/` on branch `calummoore/agents-panel-v3-drafts`).
The screens keep Mokly's colours, fonts and capitalisation, and take
Conductive's layout, positions and icons (decision 180).

- The bar has no Agent control. A + joined to the branch selector opens the
  New branch dialog. It shows to owners, admins and members with a connected
  GitHub account, on a project that Mokly can push to.
- The New branch dialog's top row holds the branch control, "→ new branch
  {name}", and the project. Its field takes the first message, its foot holds
  the model menu, and **Create** sends. The branch control's Start from list
  has a search field, then the shown branch with "This branch", then the
  default branch with "Default", then the rest by their newest commit. My call
  of 2026-12-04: the list holds the branches that the bar's branch selector
  lists.
- The Agent tab is the panel. Its head is the tab row: one tab for each
  session that the reader has not hidden, with its icon, title and ×, then +
  and the session history at the row's end, as Conductive's `tab-row.md`
  says. The + of the row opens a draft tab, Untitled, on the same branch and
  sandbox, whose body says that Claude works on the branch in the same
  sandbox as the branch's other sessions.
- Under the tab row, the branch line gives "From {start branch}" and the
  count of commits, "No commits yet" before the first, and **Open pull
  request** at its end once the branch is on GitHub, then a link to the pull
  request (decision 177 B).
- On a branch that Mokly did not make, the Agent tab shows a draft: the
  composer, with a line that the first message makes a new branch from the
  shown branch. My call of 2026-12-04, from decision 180's "draft with no
  branch". Reason: it starts the same way as the dialog, from the branch on
  screen.
- The log shows the member's message, the steps as a collapsed group with
  their count and icons, the reply, the time of the turn and a chip for each
  changed file. While a turn runs, the group opens and ends with Working and
  the time, and the composer says "Steer Claude while it works" with **Stop**.
- While the sandbox starts, the log shows **Starting the sandbox** with its
  steps: the branch made, the clone, the dependencies, and the live screens.
  The pill says Starting, and the stage keeps the start branch's screens
  dimmed, with a note that names them.
- The pill names the shown branch and says Live while the stage shows the
  live screens, Starting while the sandbox starts, and Paused while it is
  paused. The stage's tag row adds Live.
- The right panel grows from 312px to 440px while the Agent tab shows (my
  call in decision 180). `@mokly/viewer` gains a width for the host tab
  (Milestone 36).
- My call of 2026-12-04, for Milestone 36: `hostTab.width` is an optional
  number of CSS pixels. While the host tab is current, the right panel takes
  it at and above the 73.75rem panel step, and 28px less below the step, as
  Inspect narrows from 312px to 284px. So the app passes 440, and the panel
  is 412px below the step. The canvas's end inset follows the panel, and the
  compact layout's sheet ignores the width. Without it, or with a value that
  is not a finite positive number, the panel keeps Inspect's width, as a
  `panelTab` that names no tab shows Inspect. The viewer gives the width to the layout's root as a
  custom property, as it gives the catalogue's width, because the canvas's
  inset cannot read a value from the panel inside it. Reason: one number
  keeps the tab 128px wider than Inspect on each side of the step, as
  `viewer-chrome-agent.md` requires, and the host chooses it, as it chooses
  the width of `sidePanel`. Left out: a fixed wider panel for every host
  tab, because a host could not keep Inspect's width, and a named size such
  as `"wide"`, because it offers one size only and hides the number that
  the host's own screens size against.
- The composer's field says "Message Claude". It names the field, so the
  field needs no other label. Changed on 2026-12-04 from the call of
  Milestone 26 that the field has no placeholder, because the approved
  drafts show it.

My calls of 2026-12-03 that stay in force:

- Every ready viewer drawing lists the Agent tab last in the right panel's
  strip, after Inspect and Changes, for a reader who has it.
- The host tab's body holds the host's content in a host slot of the right
  panel, as the Changes tab's `changesStart` slot holds the cloud's check.
  The drawings name the slot `hostTab`.
- Until Milestone 13 draws with the package's host tab parts, the drawings
  depict the strip, the dock and the tab's body in
  `docs/mockups/src/screens/product/viewer/host-tab.tsx`, with the package's
  classes.
- On a phone the tab opens in the right panel's sheet. While the sheet is
  closed, the dock names the Agent tab.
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
- The drawings of Free sessions use a public project, because decision 16
  refuses sessions on a private project on Free.
- The calls of Milestone 25 on `PanelStripTab`, `CanvasDockHostTab`, the
  host tab's body, `panelTab` and the compact pill, as that milestone
  records them.

**The Milestone 4 routes, reworked (Milestone 30)**

My calls of 2026-12-04:

- `mkc-db` gains `agent_branches`: the project, the name, the start branch,
  the member who made it, and the time. The name is unique in the project.
  A session row loses the branch name, the start commit, the start
  publication and the end fields, and gains its agent branch and a nullable
  title. The event kinds are `message` and `stop`. A new forward migration
  makes the change, because the Milestone 4 migrations merged into the plan
  branch. Reason: decision 180 moves the branch and the sandbox from the
  session to the agent branch, and no session ends.
- `POST /v1/projects/{projectId}/agent-branches` takes the start branch and
  the first message, as `startBranch` and `message`. In one transaction it
  makes the agent branch, its first session with the agent `claude`, and the
  message with its `message` event. It answers 201 with the branch and the
  session, as `branch` and `session`.
- `POST /v1/projects/{projectId}/agent-branches/{branchId}/sessions` takes
  `{message}` and adds a session with its first message. It answers 201 with
  the session.
- `GET /v1/projects/{projectId}/agent-branches/{branchId}` reads the agent
  branch. `GET /v1/projects/{projectId}/agent-sessions?branch={name}` lists
  the sessions of the agent branch of that name, newest first, and an empty
  page for any other branch. The read, events, send and stop routes stay.
  The end route goes.
- Both starts check, in order: sign-in, CSRF, the body, member access, the
  role, the Free rule of decision 16, and the caller's GitHub account. The
  check of the project's repository (decision 152 A) and the limit
  (decisions 150 D and 154 B) come with the sandbox milestones, because they
  need its records.
- The message text rule of decision 158 B applies to every message: blank
  text is refused, and the shared 16 KiB body limit is the only size rule.

**Calls from the docs of Milestone 30**

My calls of 2026-12-04, from the questions of the docs implementor:

- The New branch dialog shows the name before Create, as the approved draft
  does. The app reads a proposed free name from the API when the dialog
  opens, and the start takes that name back. The API keeps it when it still
  has the form of the branch name rule and is free, and else makes a new one.
  Milestone 35 adds the proposal and the field. Until then, the start makes
  the name. Reason: the name rule and the city list stay in the API.
- A member whose GitHub account is linked but whose token Mokly does not
  hold, or can no longer refresh, sees the + and the Agent tab. The Agent tab
  and the dialog then ask the member to sign in with GitHub again. Reason:
  members who signed in before Milestone 32 must find the way back.
- The branch selector lists every agent branch of the project, also one that
  is not on GitHub yet. Reason: other members read its sessions there.
- A start branch that no longer exists fails the clone step of the start,
  and the log says so. The API adds no refusal for it. Reason: the Start from
  list offers only branches that exist, so the case is rare.
- Open pull request opens a pull request that is ready for review. Its title
  is the title of the branch's first session. The branch line links to any
  open pull request of the agent branch, also one that Claude opens with
  `gh`.
- A lost sandbox of a branch that was never pushed starts again from the
  newest commit of its start branch. While a sandbox is lost, the pill says
  Paused. While a sandbox resumes or starts again, it says Starting until
  serve is ready.
- A private project on Free shows no +. Its Agent tab shows the Team card of
  decision 16 B.
- On a phone, the + stays joined to the branch selector in the compact bar.
- When the shown branch is the default branch, Start from shows one row for
  it, with "Default" and the check.
- A reviewer's Agent tab on a branch that Mokly did not make shows an empty
  state, with no composer.
- The composer stays ready while the sandbox starts. A message sent then is
  stored and joins the first turn when the runner is ready. Reason: the
  approved draft of the start shows a ready composer, and the stored events
  already reach the runner later.
- Milestone 5 sends an `agent-branch` notice when an agent branch changes.
- The Start from list holds only the branches of the selector that are on
  GitHub, because a start needs a branch that exists.
- While a sandbox is lost, the stage shows what it shows for a paused
  sandbox, as the pill does. While a paused or lost sandbox resumes or starts
  again, the stage keeps that publication until serve is ready.

**Calls from the mockups of Milestone 30**

My calls of 2026-12-04, from the problems that the drawings showed:

- The chip of a changed file at a turn's foot opens that file's diff inline,
  under the turn. Reason: the panel must show a diff for each changed file,
  and the earlier drawings kept the diff beside its turn.
- The cloud's own bar, which shows while a branch has no ready publication,
  also draws the + joined to its branch selector. Reason: decision 180 joins
  the + to the branch selector, and a start needs no publication.
- Below 73.75rem, where the package's right panel is 284px, the Agent tab is
  412px wide. Reason: the tab stays 128px wider than Inspect at every width.
- The branch selector drawings list the agent branch with its state.
- The New branch dialog's field says "Message Claude", as the Agent tab's
  composer does.
- The sign-in notice says "Your GitHub sign-in has ended", with **Sign in
  with GitHub**. Call 2300 of Milestone 48 replaced the earlier title, which
  repeated the button.
- A reviewer on a branch that Mokly did not make reads "No sessions on this
  branch".
- Only the shown session tab draws its ×, as the drafts do. Other tabs
  shorten first.
- The session history lists every session of the branch, newest first, with
  its starter. A hidden session also says Hidden.
- Start from shows each branch's detail under its name, as the registered
  list draws a checked row.
- On a phone, the New branch dialog is a bottom sheet with Close.
- Open pull request is a secondary button. The branch line never shortens
  the start branch's name, and a longer name wraps. The commits and the pull
  request stand on their own row under it. Call 2302 of Milestone 48 replaced
  the earlier tooltip, which a phone does not show.
- The Paused pill shows the short SHA of the publication on the stage.
- The limit refusal shows on a message to a paused branch. The composer keeps
  the message, and the refusal's rows are not links.
- The panel's overage line keeps its words, because it names no period.

My calls of 2026-12-04, from the second round of the mockups:

- When the bar names no branch of the repository, such as on a pull request
  from a fork, on "This build" or on "This project", the New branch dialog
  starts from the default branch. Reason: the default branch always exists,
  and it is the next row of Start from in any case.
- The chip of the file whose diff is open keeps the look of a closed chip.
  It reports its pressed state to assistive technology, and the open diff's
  head names the file. Reason: the registered Button draws no pressed look,
  and the diff already says which file is open.
- The open diff is the screen `agent/diff` beside the canonical drawing,
  because a screen holds at most four variants.
- The cloud's own bar shows no + for a reviewer or on a private project on
  Free. A member who cannot publish gets it.
- The agent branch's row in the branch selector has the state dot of its
  sandbox and no short SHA.
- Below 73.75rem the canvas keeps the fit of Mokly's 1280px frame, as it does
  beside Inspect.
- A turn's steps group lists one line for each tool call and each message,
  in order, and its counts and icons come from that list, as Conductive's
  work fold does (review finding 211 of Milestone 30). A message line has Conductive's
  message glyph and the message's words in the secondary ink, cut with an
  ellipsis.

**Calls from the mockups of Milestone 38 (decision 403 C)**

My calls of 2026-12-05, from the drawings of a refused login:

- A refused row keeps Claude and the kind of its login, and a warning badge,
  "Stopped working", with its dot stands beside Claude. Reason: the GitHub
  accounts pane draws a suspended account the same way, and the word, not
  the colour alone, gives the state.
- **Replace** stands at the end of a refused row, where **Connect** stands on
  a row with no login, and on a phone under the kind, because the badge
  leaves no room. The row menu keeps Replace and Remove. Reason:
  `settings-dialog.md` gives every connected row that menu, and the GitHub
  row also keeps Manage on GitHub in its menu beside Resume on GitHub.
- Replace opens the pane's Connect modal, "Connect Claude", on the kind of
  the stored login. Reason: decision 403 C clears the mark with a new
  connect, and a replace stores a new login under a new ID.
- A member or a reviewer reads a refused workspace login with the badge and
  no control, as the member drawing reads every row.
- The panel's line stands over the composer, in the look of the credit line,
  with the warning glyph. It says "Your Claude login stopped working" or
  "This workspace’s Claude login stopped working". Reason: decision 403 C
  calls it a line, and the credit line is the panel's line about what pays
  for a turn.
- **Replace** ends the line of the starter's own login and opens the
  starter's Agents pane. The workspace login's line has no Replace, for any
  reader. Reason: the starter can always replace their own login, and
  decision 403 C clears the workspace login's mark in the workspace Agents
  pane, where owners and admins act. Changed on 2026-12-05 by review finding
  801, from a Replace that showed to owners and admins only, which needed a
  drawing for each role.
- Only the session's starter has the line, as only the starter has the
  composer and the credit line.
- The line stands while the login that the starter's next turn tries first
  is refused, so it also explains the failed turn that marked the login. It
  goes once the owner replaces or removes that login. When both logins are
  refused, it names the starter's own login, which the order tries first.
- When the turn runs on Mokly credits, the credit line stands under the
  line, nearest the composer. The line names no payer, because the copy
  contract narrates no fallback.
- When no login can run the next turn, the no-login notice takes the
  composer's place as for no login, and no line stands over it, as no
  credit line does. Its Connect Claude opens the pane, where the row shows
  the mark and Replace.
- On a phone the line wraps where it must, and the sheet keeps its compact
  height, because the line stops no message.

**Calls from the login panes (Milestone 7)**

My calls of 2026-12-05, from the work on the panes in `packages/app`:

- The panes use the parts of the other settings panes: the app's own
  components and settings parts over `@firna/ui`, as `packages/app/README.md`
  says. Reason: `@mokly/ui` holds only the parts of the Browse shell, the app
  imports none of them, and the drawings draw the panes with the settings
  parts. The words "from `@mokly/ui` parts" came from the first plan of
  2026-11-26.
- Remove asks its question in a modal over the row, as every other Remove of
  the settings dialog does, with Remove and Cancel. Reason: a removed login
  ends each running turn on it (decision 401 D), a consequence that the
  reader must agree to, and a write sent from a closed menu has no control
  beside which its failure can stand. Left out: Conductive's Remove with no
  question, because Mokly's settings ask before each removal.
- A deployment without the key that seals logins answers each read with
  `operation-unavailable`. The panes then say that logins open soon, where
  the logins would be, with no Try again, as Billing says "Billing opens
  soon.". Reason: nothing failed and nothing was refused, so a retry cannot
  help.
- Milestone 40 draws these writes before the panes build them, because no
  drawing shows them and every other settings modal draws its write in
  progress and its refusal.
- Every Replace, the one in the row menu included, opens the Connect modal on
  the kind of the stored login, as the Replace of a refused row does. Reason:
  each Replace stores a new login under a new ID, the same write as a new
  connect.

My calls of 2026-12-05, from the drawings of Milestone 40:

- Connect's write is drawn once, over the member's pane. Reason: both panes
  open the same modal and send it with the same Connect.
- While Connect's write runs, the pasted value, the kinds of login and Cancel
  wait disabled, as the app's token create holds its modal.
- The drawn refusal of Connect is a refusal while Mokly is busy, with Try
  again, as the other settings refusals are drawn. A refused pasted value,
  `validation-failed`, shows its cause on the one field of the subscription
  and API key forms, as the token create does, and above Connect on the
  endpoint form, as Create project does. Reason: the API does not say which
  value of an endpoint it refused.
- After a refusal, the pasted value stays in its field, unmarked, as the
  password section of sign-in keeps the password.
- The words: "Remove your Claude login?" and "Remove {workspace}’s Claude
  login?", "Turns that run on it stop.", **Remove** and **Cancel**,
  **Connecting…** and **Removing…**, heard as "Connecting Claude" and
  "Removing Claude login", and "Logins open soon.".
- "Logins open soon." takes the place of the whole Logins section, its
  heading and its line included, as Billing's notice takes the place of its
  whole body.
- Remove's label is plain Remove, as GitHub's Remove is, and no drawing shows
  a refused Remove, as none shows a refused GitHub Remove. The write-failure
  rules of the settings dialog apply to it.
- While Connect's write runs, neither Escape nor a press outside closes the
  modal, as every settings modal with a write keeps its write. Found by the
  docs of Milestone 41.
- The subscription token, the API key and the endpoint's key use a new
  `secret` field type, masked, with no saved password offered and no
  keyboard rewrite. Reason: the `password` type tells the browser that the
  field holds the reader's Mokly password, so a password manager can fill it
  into a key field or save a pasted key as that password. Left out: the
  value in plain text, because a pasted secret stays masked. Found by
  Milestone 7.
- The endpoint's address uses the `identifier` type, as the slug fields do,
  so that a phone keyboard never capitalizes or corrects it. Found by
  Milestone 7.

**Session live notices (Milestone 5)**

My calls of 2026-12-05. The protocol pages name the three kinds but not
their `id`, their `sequence` or the writes that send them, so these calls
follow the build notices of the live channel. No client reads these kinds
yet.

- An `agent-branch` notice goes out for each new agent branch and for each
  change to a column that the branch read shows. Its `id` is the branch ID.
  Its `sequence` is always 0, because a branch has no sequence of its own.
- An `agent-session` notice goes out for each new session and for each
  change to a session column that the session read shows, other than the
  last sequence. Its `id` is the session ID, and its `sequence` is the
  session's last sequence, as a `build` notice carries the log sequence.
- An `agent-event` notice goes out for each new event. Its `id` is the
  session ID, and its `sequence` is the event's sequence, as a `build-log`
  notice carries the build ID and the chunk's sequence.
- An event append sends only its `agent-event` notice, which carries the
  session's new last sequence. Reason: a turn writes many events, and one
  notice for each event is enough, as a log append sends only `build-log`.
- A stored message has no notice of its own. Reason: the reads show it only
  in its `message` event, which the same transaction adds, and no write
  changes a stored message.
- A change to the name of an agent branch sends no `agent-session` notice,
  though the session read shows the name. A reader of the session sees the
  new name on its next read, by the live channel's rule for a field from
  another record. No write changes a name.
- A delete sends no notice, as for builds.
- The Postgres test commits the store's own writes and a rolled-back write,
  reads the notices through the relay listener, and ends its read at a fence
  notice after the last write. Reason: it proves the notices of each
  Milestone 4 write, which a raw SQL test beside the build notice test does
  not.

**Calls from the model gateway (Milestone 8)**

My calls of 2026-12-06, under decision 181 C. Cal can reverse each one.

- The API serves the gateway router under the path `/gateway` of its own
  listener, beside the REST routes and outside their layers. A Service
  `api-gateway` with a 3600-second timeout serves that path, as `api-live`
  serves the live channel. A turn's gateway URL is
  `{API origin}/gateway/v1/model/claude`. Reason: the live channel already
  runs this way, and a second port would add a container port, a health
  check and a network rule for no gain.
- A new table `agent_turns` holds each turn: its session, the login ID of
  its token, the SHA-256 digest of its token, its start, its expiry, and the
  times of the token's revocation and of the turn's end. The revocation
  store lets a token start a request only when its turn row exists with the
  same digest, no revocation and no end. A revocation writes the turn row,
  so each replica sees it after the commit. Milestone 11 writes the end.
  Reason: each turn has one token, so the turn row serves as the deny list,
  and the check of a running turn reads the same row.
- A turn token expires 2 hours 10 minutes after its turn starts. Reason:
  "a little after" the 2-hour cap of decision 42 B. The 10 minutes cover the
  stop of a turn at the cap, and the end record and the revocation close the
  token sooner.
- The API derives an Ed25519 signing key from each key of `MKC_SECRET_KEYS`
  with HKDF-SHA256 under a turn-token label, with the key's ID as `kid`. The
  first key signs, and the gateway checks the first two. Reason: the key
  list already rotates with the earlier key kept second, so a rotation stops
  no running turn, and no second secret, Helm value or operator step is
  needed (decision 402 A). Left out: a separate signing secret, because it
  repeats the provisioning of decision 402 A for the same rotation.
- No stored login of this milestone rotates, because API keys, own
  endpoints and setup tokens never refresh (decision 400 A). So the login
  store gives no rotation right, names no login for renewal, and holds no
  GitHub login. Milestone 32 builds the rotation lock and the
  compare-and-write save with the first login that rotates, the members'
  GitHub tokens. Reason: a lock with no rotating login has no caller.
- Mokly's own keys, the hidden logins of Mokly credits, come with the usage
  sink in the open TODO of this milestone. Reason: only a metered turn may
  use them, and the meter needs Milestone 19. Until then the gateway serves
  personal and workspace logins only.
- A refusal report for an ID that names no stored login marks nothing.
- The login store opens each stored login at each read, with the key ring
  of the login routes, and keeps no copy. A login with a refusal mark still
  serves the turn that picked it, because a turn keeps its login until it
  ends (decision 14).

My calls of 2026-12-08, from the last TODO of this milestone, under decision
181 C. Cal can reverse each one.

- Each stable environment has one Mokly key: an Anthropic API key in the
  Secret Manager ID `mkc-{environment}-anthropic-api-key`. Helm mounts it
  into the API with CSI while `moklyCredits.enabled` is true, and the API
  reads it at startup as `MKC_ANTHROPIC_API_KEY`. A pull request preview and
  local development have no Mokly key, so they serve no Mokly credits.
  Reason: the task asked for the shape of the other `mkc-` secrets, with
  names for `main-preview` and production, and decision 1100 did not choose
  a second key (its option C).
- A turn on Mokly credits names the fixed login ID `mokly-claude` in its
  token. A stored login has a UUID, so it never takes that ID. A new Mokly
  key keeps the ID, and the gateway reads the key at each request, so a
  running turn goes on with the new key. Reason: a Mokly key gets no mark
  (decision 1100 A), so it needs no new ID at each replace, as decision 401
  D gives the logins of members.
- The usage sink meters only `mokly-claude` (decision 50 B). It charges each
  record in one transaction to the turn's workspace, with the session's
  starter as the payer, and it makes no second attempt. A failed charge logs
  an error, and Mokly absorbs that answer. Reason: only the starter sends
  (`agent-sessions.md`), the gateway calls the sink once for each record,
  and the monthly comparison of `agent-usage.md` finds a lost record.
- The revocation store refuses each request of a turn on Mokly credits
  while the turn's workspace and starter have no Mokly credits. It refuses
  a Git request of that turn too. Reason: the call of 2026-12-02 above puts
  the refusal in the revocation store, which sees no route, and Milestone 11
  stops the turn. Replaced on 2026-12-08 by my call of Milestone 46: the
  start hook refuses these requests. Changed on 2026-12-09 by the review of
  Milestone 45: a turn's Git requests reach the API's own Git credential
  route, not the gateway, so the route applies the rule; at the merge of
  Milestone 46 the route gives a spent turn the start hook's answer.
- The turn issuer takes the login that the order of decision 14 picks. For
  Mokly credits it names `mokly-claude`, and it says whether the gateway
  holds a Mokly key. Reason: Milestone 11 then counts Mokly credits as none
  where no key exists.
- An invalid `MKC_ANTHROPIC_API_KEY` stops the API at startup, as an invalid
  `MKC_SECRET_KEYS` does. A key follows the rule of a stored key: 1 to 4096
  visible ASCII characters. Reason: a rollout with a bad key then fails at
  once, and the earlier pods keep serving. Replaced on 2026-12-08 by the
  call below, after the merge of Milestone 35.
- An invalid `MKC_ANTHROPIC_API_KEY` no longer stops the API. The API starts
  with no Mokly key, so it serves no Mokly credits, and it logs the alert
  line of a refused Mokly key, `mokly key refused`, with the class
  `invalid`, so that the alert of decision 1100 A notifies the operators.
  An absent or empty value configures no key and logs one info line.
  Reason: an optional feature key must not stop the API, as Milestone 35
  decided for the title key, and the always-on rules prefer a warning over
  a failure when the input is recoverable. A pod that restarts with a bad
  key would otherwise stop every API route, not only Mokly credits.
- Review 1600 of this TODO: parallel requests can pass the credits check
  before the first charge lands. My call under rule 185 is option D of the
  finding, which Milestone 46 builds. The protocol pages state the bound
  now, with a status line that links that milestone.
- The alert of a refused Mokly key notifies at most once in 5 minutes and
  closes 30 minutes after the last refusal, as the alert of a stopped
  overage report does.
- The chart refuses `moklyCredits.enabled` in a pull request preview and
  without `agentLogins.enabled`, as it refuses billing in a pull request
  preview. Reason: the flag mounts no key in a preview, and without the key
  list the API serves no gateway, so an operator would turn on Mokly credits
  that cannot work. Neither flag is on `origin/main`, so rule 185 makes this
  a design call.
- The check of a new build sandbox template also refuses the variables
  `MKC_ANTHROPIC_API_KEY` and `MKC_SECRET_KEYS`, as it refuses the API's
  other secrets. Reason: user build code runs in that sandbox. Neither
  variable is on `origin/main`, so rule 185 makes this a design call. After
  the merge of Milestone 35, review round 2 found the title key missing from
  the same list, so the check refuses `MKC_TITLE_KEY` too.
- The dependency record of the gateway's declarations in `mkc-api`, from
  commit `44629e040`. My call of 2026-12-11, after review findings 3606 and
  3656, measured as the record of the receiver store under "The shared
  runner" says:
  - **Dependency:** `runner-sidecar` of `Firna-AI/agent-runner` at the
    workspace pin `ee58a2d`, a crate. Its public API makes `mkc-api` declare
    `ed25519-dalek` 3 with no default features, for the key type of
    `runner_sidecar::token::sign` and of the gateway settings, and
    `async-trait` 0.1, for the store traits of the sidecar that `mkc-api`
    implements. The same commit declares `runner-protocol` at the same pin,
    for the protocol types that the receiver and the link use in `mkc-api`.
    `sha2` 0.11 moves from a test dependency to a normal one, for the digest
    of each turn token. Corrected on 2026-12-11 after review finding 4155:
    `sha2` does not move. `crates/mkc-api/Cargo.toml` declares it as a normal
    dependency, `sha2 = "0.11.2"`, and keeps its test declaration,
    `sha2 = "0.11.0"`, under `[dev-dependencies]`. Both use the default
    features, so the test declaration adds nothing.
  - **Need:** decision 6 puts the gateway in `mkc-api`, and the sidecar
    router is the gateway of the shared runner of decision 8 A. The
    standard library has no Ed25519 and no SHA-256, and the workspace does
    not write its own cryptography.
  - **Candidates:** a re-export of the `ed25519_dalek` types from
    `runner-sidecar`, left out: it hides a real dependency of `mkc-api` and
    needs an agent-runner change. `ring::digest` in place of `sha2`, left
    out: the API build still builds `sha2` through `ed25519-dalek`,
    `runner-sidecar`, `mkc-auth` and other crates.
  - **Signals:** `ed25519-dalek` 3.0.0 of the `dalek-cryptography`
    organisation, released 2026-07-06, about 317 million downloads. Its
    RustSec advisory RUSTSEC-2022-0093 is fixed from 2.0, and the advisories
    RUSTSEC-2024-0344 and RUSTSEC-2026-0620 of `curve25519-dalek` are fixed
    in the locked 5.1.0. The runner crates come from the shared runner
    repository.
  - **Brings:** the API build grows from 362 to 382 packages against
    `origin/main`. These declarations bring 10 of them: `runner-sidecar`,
    `ed25519-dalek`, `ed25519`, `signature` 3.0.0 beside 2.2.0,
    `curve25519-dalek`, `curve25519-dalek-derive`, `rustc_version`, a build
    dependency, `toml` 1.2.3 beside 0.9.12, `toml_datetime` 1.1.3 beside
    0.7.5, and `toml_writer`. `runner-protocol`, `async-trait` and `sha2`
    add none. No package links a native library. The catalogue server has
    `mkc-api` only as a test dependency, so it builds none of the 10.
  - **Artifact needs:** none. The API image runs on Mokly's own cluster.
  - **Licence:** BSD-3-Clause for `ed25519-dalek` and `curve25519-dalek`,
    MIT for `runner-sidecar`, and MIT OR Apache-2.0 for the others, all on
    the accepted list. Mokly gives the image to no one, so it carries no
    notice.
  - **Consumers inherit:** none. A move of the runner pin updates this
    record in the same commit.

**Calls from GitHub access (Milestone 32)**

My calls of 2026-12-08, under decision 181 C. Cal can reverse each one. The
last call comes from the review of Milestone 32 on the same day. A grant is a
member's GitHub App user token with its refresh token and expiry.

- A new table holds one kept grant for each member. A row holds the grant's
  ID, the member, the linked GitHub account, and the sealed tokens and their
  expiry. It also holds the time of its newest tokens, a refusal mark and a
  rotation lease. The keys of `MKC_SECRET_KEYS` seal the tokens with
  AES-256-GCM. The associated data binds the grant ID, the member and the
  GitHub account. Reason: the agent logins use the same key ring, as decision
  402 A says. A copied row then never opens as another member's grant.
- GitHub sign-in and the connection of a GitHub account keep the grant. The
  installation flow keeps none, as `github-sign-in.md` says. The API keeps a
  grant only when GitHub answers with a refresh token and an expiry. It also
  keeps one only when the key ring is set. Otherwise the sign-in succeeds and
  keeps no grant. Reason: the gateway carries only a grant that it can
  refresh. A deployment without the key must keep GitHub sign-in.
- Each kept grant gets a new ID, and the same transaction deletes the
  member's older grant. A turn whose row names the older grant then names
  none, so its later Git requests get no GitHub token. The next turn names
  the new grant. Reason: agent-runner decision 420 C. A late refusal report
  then never marks a newer grant, as decision 401 D does for model logins.
  Changed on 2026-12-08 by the calls of Milestone 45: the turn's row names the
  grant, and the turn token names none.
- A refusal report for a GitHub login marks the grant. A marked grant reads
  as no login, takes no rotation right and is named for no renewal. The
  member's token then reads as not usable. Reason: GitHub refused the refresh
  token, so the grant can never refresh again. Only a new sign-in helps.
- The rotation right is a lease on the grant's row. The lease is a random
  holder ID and an end 5 minutes after the take. A wait reads the row again
  after a delay that grows to at most 1 second. The gateway's own 60-second
  limit stops the wait. A stopped wait gives back any lease that it took. The
  save compares the stored tokens and the holder, and writes. It does so in
  one transaction under a row lock. Reason: the store's transactions hold no
  connection across a refresh. A lease outlives a short database outage, so a
  failed save keeps its right. An outage longer than the lease can end in a
  refusal mark, as
  `plans/follow-ups/github-lease-take-over-skips-a-live-holder.md` says.
- The renewal list names each unmarked grant whose newest tokens are older
  than 30 days. Reason: each use refreshes a busy grant. An idle grant then
  refreshes about once a month, well inside GitHub's six-month refresh token.
  The gateway's 30-second renewal loop then reads few rows.
- A GitHub login carries the App's client ID and secret from the GitHub
  settings. In development, it also carries the token URL of
  `MKC_GITHUB_WEB_ORIGIN`. Without GitHub settings, the store holds no GitHub
  login. Reason: only the App that issued a grant can refresh it.
- The turn issuer reads the starter's unmarked grant in the turn's
  transaction. It names the route `{API origin}/gateway/v1/git/credential` as
  `gitCredentialUrl`. Without such a grant, the credential names no route.
  Reason: the route then answers only for the starter's own grant, and only
  while the turn runs. Changed on 2026-12-08 by the calls of Milestone 45: the
  turn's row names the grant, the token names no GitHub login, and the API
  serves the route itself.
- The commit author's name is the GitHub display name without its outer
  white space. The login replaces a missing display name, or one that Git
  cannot use by the runner's `CommitAuthor` rule. The email is
  `{id}+{login}@users.noreply.github.com`. The API keeps the display name
  with the GitHub identity at each sign-in, connection or installation, as it
  keeps the login. Reason: Conductive's decision 231. The API reads GitHub's
  profile only in an OAuth callback.
- The session read's `user` gains `githubTokenUsable`. It is true while the
  API holds an unmarked grant of the member. Reason: the app already reads
  `githubConnected` there, and the sign-in notice needs only this fact.
- `GET /v1/projects/{projectId}/start-branches`, operation
  `listStartBranches`, serves the Start from list to readers with member
  access. It lists the default branch of the project's linked repository
  first. Then come the repository's other branches that the API observed and
  GitHub did not delete. They come newest commit first, then by name, and
  the branches with no commit date come last. Each row has `name`, `default`
  and a nullable `committedAt`, the committer date of the branch's head
  commit. An optional `search` keeps the names that contain its text,
  ignoring case. A project with no linked repository gets an empty page.
  Reason: a start needs a branch that exists, and the default branch always
  exists. A server search finds a branch beyond the first page.
- Cal's answer 1232 E of 2026-12-08: the API keeps the committer date of each
  branch's head commit in `github_branches.committed_at`, from the branch
  read that each push, build request and setup build already makes. The
  Start from list orders and labels its rows by it, as Conductive does. A
  row saved before the column has no date and comes last. `updated_at` keeps
  its observation meaning for the build guard and `listBranches`. Reason: a
  build request on an unchanged branch records a new observation, so the
  observation time moved an old branch to the top. Not chosen: **A**, reword
  the list to "newest observation first". **B** and **C**, keep `updated_at`
  on an unchanged head. **D**, a column with the time of the newest head
  change. **F**, a read of GitHub's branches when the dialog opens.
- One repository access rule says whether Mokly can use a project's
  repository. The rule holds for a linked repository that an installation
  still selects. That installation is connected, not suspended and bound to
  the project's workspace. `github-app.md` states the rule in its section
  "Repository Access". Builds call the rule after their own settings check.
  The project read gains `repositoryConnected`, the result of the rule. The
  app shows the + and the Agent tab of decision 152 A only while it is true.
  Reason: the app has no other read of this fact, and `buildsAvailable` also
  needs the build settings. One rule keeps the panel and builds in agreement.
  The options check of decision 1200 found this call.
- Each start checks the rule after the caller's GitHub account and before
  the pool. A project that fails the rule gets `permission-denied`, as
  decision 1200 E says. The sandbox start of Milestone 9 takes the clone's
  installation from the rule. Reason: like the GitHub account check, the rule
  refuses a start that the panel never offers. So it answers before a refusal
  that a member can act on. I changed this call on 2026-12-08, after
  decision 1200 E.
- In a deployment without the key that seals agent logins, the app shows
  neither the + nor the Agent tab. `GET /v1/configuration` reports such a deployment as
  `agentLogins: false`. Reason: no turn can run there. A sign-in there keeps
  no token, so the sign-in notice would never clear.

**Calls from Open pull request (Milestone 34)**

My calls of 2026-12-08, under decision 181 C. Cal can reverse each one.

- The branch read gives `onGitHub`. It is true while the newest tip that the
  `push` handler stored for the branch's name, in the project's linked
  repository, names a commit. A push that deletes the branch makes it false.
  Reason: the push handler already stores each tip and each deletion, so the
  agent branch needs no record of its own. A deleted branch takes no pull
  request.
- The branch read gives `pullRequest`, or null. It holds `number`, `state`
  and `url`. `state` is `open`, `closed` or `merged`, as the viewer's pull
  request reads say. The pull request has the agent branch as its head in the
  linked repository, never in a fork. An open pull request comes first: the
  one into the start branch, then the newest. Without one, the newest pull
  request comes. Reason: the TODO asks for a state, so the read keeps a
  merged pull request too. The panel still links a pull request only while
  it is open.
- The `push` and `pull_request` handlers send an `agent-branch` notice for
  each agent branch whose read their write changes. The route's record of a
  new pull request does too. A rename of the repository changes `url` only at
  the next read, by the live channel's rule for a field from another record.
  Reason: the panel then shows Open pull request and the link with no read of
  its own.
- The route is
  `POST /v1/projects/{projectId}/agent-branches/{branchId}/pull-request`,
  operation `openAgentBranchPullRequest`. It takes no body, because the
  branch gives the head, the base and the title. It answers 201 with the pull
  request, in the shape of `pullRequest`.
- The route checks, in this order: a signed-in reader, CSRF, the empty body,
  member access, the role that a start needs, the branch, the repository
  access rule, and the reader's kept grant. Then GitHub decides. Reason: "each
  member who can add a session" names the roles. A pull request uses no
  sandbox time and no credits, so the Free rule and the pool do not apply.
  `github-app.md` already says that a removed repository takes no new
  provider operation.
- The route asks the gateway for a fresh token of the reader's kept grant.
  The gateway refreshes it under the same rotation right as the Git requests
  of a turn. Mokly adds no refresh of its own. Reason: GitHub spends a
  refresh token at its first use, so a second refresh path can race the
  gateway and lose the grant. `Firna-AI/agent-runner` gains
  `Gateway::github_token` for this, under Cal's go-ahead of 2026-12-01 for
  the changes that Mokly needs.
- The pull request goes from the agent branch into its start branch. It is
  ready for review, and it has no body. Its title is the title of the
  branch's first session. Until that session has a title, the title is the
  first line of text in its first message, cut to 256 characters, GitHub's
  limit. Reason: the first message names the change, and Milestone 35 adds
  the titles.
- The route stores the new pull request from GitHub's answer in the record
  that the `pull_request` handler writes. Reason: the branch read then shows
  it at once, and GitHub's event later refreshes the same record.
- When GitHub opened the pull request but the store write fails, the route
  still answers 201 with the pull request. Reason: the pull request exists,
  GitHub's event stores it later, and a second press would only meet
  GitHub's refusal of a second pull request.
- Without the GitHub settings or the key ring, the route answers
  `operation-unavailable`, as each GitHub operation does without its
  settings.
- My calls of 2026-12-08 for design call 1500 F:
  - Three new reasons, each `failed-precondition`, 400, with no data:
    `github-sign-in-required` for a reader whose GitHub token Mokly cannot
    use or GitHub refuses, `pull-request-no-commits` for a branch that
    GitHub does not have or that has no commit that its base lacks, and
    `start-branch-missing` for a start branch that GitHub no longer has.
    Reason: each reason asks one action of the member.
  - The role and the repository access rule keep `permission-denied`. A
    GitHub 403 to the reader's token gives `permission-denied` too, and so
    does a GitHub 404 to the create or to a read of pull requests. Reason:
    at this route the branch exists, so such a 404 says that the token
    cannot reach the repository. A 404 of the compare read gives
    `internal-error`. Reason: GitHub answers it when the agent branch and
    its base share no history, and the earlier calls of the press already
    reached the repository.
  - GitHub's refusal of the create, HTTP 422, is a typed outcome of the
    create call, not a new provider error. It says whether GitHub named the
    head, the base, or neither. Reason: other callers keep the
    classification of an unhandled 4xx.
  - GitHub names the head: `pull-request-no-commits`, with no other read.
  - GitHub names the base: the route reads GitHub's closed pull requests
    whose head is the start branch, and takes the newest merged one whose
    head and base repositories are the linked repository. When one exists,
    the route opens once more into its base. Without one, or when GitHub
    also refuses that base, the answer is `start-branch-missing`. Reason:
    GitHub is the source of truth at the press, and one retry keeps the
    route bounded.
  - GitHub names neither: the route reads GitHub's open pull requests from
    the agent branch into the base. When one exists, the route stores it and
    answers it with 200. Else it reads GitHub's compare of the base with the
    branch, with one commit per page. `ahead_by` 0 gives
    `pull-request-no-commits`, and any other result `internal-error`.
    Reason: the API reads no GitHub message text.
  - Each GitHub read of the route uses the reader's token, as the create
    does, and a 401 to it gives `github-sign-in-required`.
  - A token source that gives no token gives `github-sign-in-required` when
    the grant is gone or marked, and `unavailable` otherwise.
  - When GitHub names both branches, the head wins, because no pull request
    opens without its head. Any other shape of GitHub's error list counts as
    naming neither branch. A body that does not decode also names neither
    branch, with a warning.
  - The merged pull request with the highest number gives the base, and the
    open pull request with the highest number is the 200 answer. Each list
    reads one page of 100, newest first.
  - A GitHub 401 to the reader's token at this route gives
    `github-sign-in-required` and marks no grant. Reason: the answer already
    asks for a new sign-in, and a mark there could lock out a member whose
    token the gateway refreshes at the same moment. The gateway marks a grant
    whose refresh GitHub refuses.
  - `mkc-github` gains `tracing` for the warning of a 422 body that does not
    decode. It keeps the default features, as the other crates of the
    workspace declare it: Cargo unifies the features, so turning them off in
    one manifest removes nothing from the build. The record:
    - **Dependency:** `tracing` 0.1.44, a crate.
    - **Need:** a warning when GitHub's 422 body does not decode. The
      workspace already uses `tracing` for diagnostics, as the `rust` skill
      asks.
    - **Candidates:** none, because the dependency is already in the lock.
    - **Signals:** already used by about 25 crates of the workspace.
    - **Brings:** no new package and no native library.
    - **Artifact needs:** none.
    - **Licence:** MIT, already in the build.
    - **Consumers inherit:** none.
  - `RetryingHttp` of `mkc-github` passes each answer that is not a rate
    limit through with its status and its body, and each caller classifies
    it. Reason: the transport dropped the body of a 422 before the create
    could read it. Every caller already classified the answer, so no shipped
    behaviour changes.

**Calls from the mockups of Open pull request (Milestone 47)**

My calls of 2026-12-09, under rule 185. Cal can reverse each one.

- A 201 and a 200 answer look the same: the branch line links the pull
  request in place of Open pull request. One drawing, `agent/pull-request`,
  shows both. Reason: the member gets the same outcome, and the copy rules
  ask for no narration of what Mokly found.
- After a refusal, Open pull request stays, and one quiet line stands under
  the branch line, in the tab's head. It is not a notice in the composer's
  place. Reason: a refusal stops only the pull request, and any member who
  can add a session can press, also one who is not the starter, whose place
  of the composer says who runs the session.
- `github-sign-in-required` gives the line "Sign in with GitHub again to open
  the pull request", with **Sign in with GitHub**. The composer stays.
  Reason: the route marks no grant, so the next turn can still use the
  token, and the notice "to send a message" would name the wrong step.
- `pull-request-no-commits` gives "This branch has no new commits on GitHub.
  Ask Claude to commit and push its changes." Reason: Claude commits and
  pushes when the member asks or by its own default (decision 174 C), and the
  reason covers both a branch that GitHub lacks and a branch with no commit
  that its base lacks.
- `start-branch-missing` gives "{start branch} is no longer on GitHub.
  Restore it to open the pull request." Reason: the route already moved to
  the base of a merged pull request, so only a restored branch helps.
- `permission-denied` gives "Your GitHub account cannot open pull requests
  in {repository}. Ask a repository admin for access." Reason: at this route
  the reason means that GitHub refused the member.
- Any other refusal, such as `rate-limited`, `unavailable` or
  `internal-error`, gives "Unable to open the pull request. Try again." in
  the same line. It has no drawing of its own, because only its words
  differ. Reason: each of these answers can pass on a second press.
- The line stays until the next press, or until the branch line links a pull
  request. Reason: the press is the member's only way to try again, and a
  linked pull request ends the question.
- The drawings show no state for a merged pull request. After a merge, the
  line offers Open pull request again, and a press without a new commit
  gets the line of `pull-request-no-commits` after a merge commit. After a
  squash or a rebase merge, GitHub opens a second pull request of the merged
  changes instead. Design call 1500 F chose this over option G, so the
  mockups add no TODO for it.

My calls of 2026-12-09 from the review of Milestone 47 replace the calls
above on the place, the shape and the words of a refusal. Cal can reverse
each one. The review's findings 1 to 6 give the reasons in full.

- A refused press reports its cause by the Write failure rule of
  `folio-chrome.md`, with the whole branch line as the control: the cause
  directly above the branch line as an alert, and Details with the request
  reference beneath it. It replaces the quiet line under the branch line.
  Reason: that merged rule reports each refused write beside its control,
  as an alert, with a reference (finding 1).
- `permission-denied` and every other reason say the shared copy of their
  reason, as `web-api-client.md` requires: "You don’t have permission to do
  that." in place of the words that named the repository, and, for example,
  "Mokly is busy. Try again in a moment." in place of "Unable to open the
  pull request. Try again.". Open pull request reads Try again only after a
  reason that the same press can overcome. That state has its own drawing,
  `agent/pull-request/failed`, because its control differs. Reason: the
  merged rule says that forms do not invent their own sentences (finding 1).
- `start-branch-missing` says "The start branch is no longer on GitHub.
  Restore it to open the pull request.", and names no branch. Reason: a
  catalogue sentence of a reason with no data names no branch, and the
  branch line under it names the start branch (findings 1 and 4).
- `pull-request-no-commits` says "This branch has no new commits on GitHub.
  Ask Claude to push a change." Reason: the step then helps also after a
  merge with no edit that waits (finding 5).
- `github-sign-in-required` takes the link exception of Write failure: "Sign
  in with GitHub again to open the pull request.", with its words "Sign in
  with GitHub" as the link, above the branch line, and no button. Reason:
  the words then do not repeat a button, and the press cannot succeed
  unchanged (findings 1 and 3).
- While the API cannot use the reader's GitHub token, the branch line offers
  no Open pull request. The sign-in notice is the tab's one sign-in prompt.
  Reason: a press then can only fail, and the tab would ask twice for one
  sign-in (finding 2).

**Calls from the mockups of Milestone 48**

My calls of 2026-12-09, under rule 185, numbered for Cal from 2300. Cal can
reverse each one. None of this is on `origin/main`.

- 2300: the sign-in notice says "Your GitHub sign-in has ended", and the
  no-login notice says "Keep going with your own Claude login". Each keeps
  its one button, **Sign in with GitHub** or **Connect Claude**, and the
  no-login notice keeps its line of why. Reason: `product-copy.md` treats a
  title and its button as one message, so the title states the fact or the
  way on, and the button the action. The words "to send a message" also
  named the wrong step for a reader who does not run the session (2305).
- 2301: while its request runs, Open pull request keeps its place and says
  "Opening…" with the busy spinner, and a screen reader hears "Opening the
  pull request". The new screen `agent/pull-request/opening` draws it,
  because the `agent/pull-request` drawing already has five. Reason: the
  Write in progress rule of `folio-chrome.md`.
- 2302: the branch line never shortens the start branch's name, on any
  viewport, and a name wider than the line wraps. The commits and what the
  line offers of the pull request stand on their own row under the name, at
  the line's end. Reason: a phone shows no tooltip, and a title attribute
  reaches no keyboard or screen reader either. The row of its own replaced a
  row that wrapped only when needed, after review finding 2306: there,
  "Opening…", a link or a new commit count moved the button and the log.
- 2303: the refusal at the workspace's limit takes the Write failure rule,
  with the composer as the control: the cause "Two branches are running
  turns in this workspace. Try again when a turn ends." directly above it as
  an alert, the composer with the message, and Details with the reference
  beneath it. The rows of the running branches stand above the fragment, so
  that nothing parts the cause from the composer (review finding 2307). Send
  keeps its arrow and is named Try again, because the same send passes once
  a turn ends. Reason: the merged rule reports each refused write beside its
  control, with a reference. This call also answers where the limit refusal
  stands, which the Milestone 13 TODO on the lines over the composer asked.
- 2304: the New branch dialog shows the sign-in notice in place of its field
  and its foot, as it shows the spent notice, in the new variant
  `agent/new-branch/sign-in`. The branch control then leads nowhere, because
  each drawing of Start from holds the field.
- 2305: in a session that another member runs, the sign-in notice stands
  over the line "{starter} runs this session.". The line stays. Reason: the
  reader still adds sessions and opens the pull request with the token, and
  without the notice the missing Open pull request has no reason. The
  notice does not take the line's place, because the line says why no
  composer shows. The new variant `agent/sign-in/reader` draws it.
- 2310: the sign-in notice also takes the composer's place in a draft tab,
  where the branch line offers no Open pull request, and on a branch that
  Mokly did not make, where it also takes the place of the line "Starts a
  new branch from {branch}". Reason: that line says what the composer's
  message does, and the first members whom the notice is for meet it there,
  because no agent branch exists at launch (review finding 2309). The
  variants `agent/draft/sign-in` and `agent/sign-in/default-branch` draw it.
- 2311: the limit refusal stands around the composer, under the line for a
  skipped login and the credit line, as `viewer-chrome-agent.md` now says.
  Reason: those lines belong to the last turn, and the refusal to the send
  (review finding 2308).

**Calls from Milestone 35 (decision 175 C)**

My calls of 2026-12-08, under decision 181 C. Cal can reverse each one.

- One row of `agent_hidden_tabs` means that one reader hid one session's
  tab. The row goes with its session and with the reader's account. Reason:
  decision 175 C hides a tab for that reader only.
- `PUT .../agent-sessions/{sessionId}/hidden` hides the reader's tab and
  `DELETE` on the same path shows it again. Both answer 204 and repeat
  safely. Reason: the mark exists or not, as a GitHub star does, and the
  agent login routes use the same verbs for a record of one reader.
- Every reader with member access hides and shows tabs, reviewers included.
  The routes check no role and no GitHub account. Reason: a hidden tab
  changes only the reader's own view, and every member reads every session.
- Each session read gives `hidden` for its reader: the list, the read and
  both starts. Reason: the tab row and the session history need it beside
  each session, in one read.
- A hide or a show sends no live notice. Another window of the same reader
  sees it at its next read. Reason: each notice goes to every member of the
  project, and the change is the reader's alone.
- A hidden tab stays hidden when its session gets new events, and only the
  reader's show brings it back. Reason: decision 175 C makes the session
  history the way back.
- `GET .../agent-branches/name-suggestion` answers `{name}`, as the slug
  suggestions of workspaces and projects take the same path form. It needs
  member access and a connected GitHub account, because the name holds the
  reader's login. It checks no role and no plan, because the name reveals
  nothing and the start checks both.
- A name is free when no agent branch of the project has it, as the start
  already checks. Neither the suggestion nor the start reads the repository's
  branches, because the random suffix makes a clash with a pushed branch
  rare. The suggestion reserves nothing.
- The start body takes an optional `name`. The start keeps it when it has
  the form of the name rule with the caller's login and is free, and else
  makes a new name with no refusal. Reason: the calls from the docs of
  Milestone 30 say that the API keeps the name or makes a new one.
- The title call is a narrow call from the API, not a call through the
  gateway, because the gateway refuses each request that does not come from
  Claude Code with 403 `model_client_not_allowed`. Under options B, C, F
  and I of decision 1300, it is one Anthropic Messages request for Claude
  Haiku 5.5 with thinking off, over raw HTTP, because Rust has no official
  SDK. The answer to decision 1300 picks the login and the moment. Found by
  the options check of decision 1300, which corrected my first call.

**Calls from the session titles of Milestone 35 (decision 1300 I)**

My calls of 2026-12-08, under decision 181 C. Cal can reverse each one.

- The title key is the optional setting `MKC_TITLE_KEY`, from the secret
  `mkc-{environment}-title-key`, which the Helm flag `sessionTitles.enabled`
  mounts in the stable releases only. The flag stays false until an operator
  adds the value, because the secret mount fails without a version. PR
  previews never get the key, so they use the fallback. Reason: Cal asked for
  a setting and a secret like `MKC_SECRET_KEYS`.
- An invalid key value logs one warning at start, and the API runs with the
  fallback only. Reason: an optional feature key must not stop the API.
- A title worker in each API replica claims the oldest session with no title
  in Postgres for 2 minutes, makes its title, and writes it. It polls every
  30 seconds, and a start wakes the worker of its own replica at once.
  Reason: the title shows within seconds, a crash or a deploy loses no
  title, and two replicas never call the model twice for one session.
- The call sends the first 4,000 characters of the first message, with
  effort low, 64 output tokens at most, and no sampling parameters, under
  API version `2026-10-21`. Reason: a short name needs no more, and the
  decision priced the call on 4,000 characters.
- Up to 3 tries of 20 seconds each. Only a timeout, a lost connection, or
  HTTP 408, 409, 429 or 5xx tries again, after 1 and then 2 seconds, or the
  `retry-after` of the answer, at most 10 seconds. A refusal gives the
  fallback at once. Reason: the retryable classes of the Messages API.
- The model's answer loses its quotes, its Markdown marks and a leading
  "Title:" label, each underscore becomes a space, and it is cut to 60
  characters. An empty answer counts as a failed try. Reason: small models
  wrap or label a name, as Conductive found.
- The fallback is the first line with text of the first message, with each
  run of white space as one space, cut to 60 characters, with no ellipsis.
  Reason: the words of decision 1300 I.
- A title is written only while the session has none, so it never changes,
  and the write sends the session's live notice. Reason: the notice rule
  already covers the title.
- One warning for each fallback after a failed call or a refusal, with the
  cause and the session, never the key or the message. With no key, one
  line at start. Reason: decision 1300 I logs one warning, and a missing key
  must not log once for each session.
- A failing title key gets no alert of its own. Each fallback after a failed
  call logs its warning with the cause, such as HTTP 401, and the session
  still gets its title. Reason: decision 1100 A alerts on the Mokly keys of
  the login store, and the title key is not one of them; a failing title key
  lowers only the quality of a title.
- The Privacy Policy and `site-legal.md` now name Anthropic, which receives
  the first message of each session for its title, and the policy's
  effective date moves to 2026-12-08. Stripe and E2B stay in
  `plans/follow-ups/legal-pages-omit-two-providers.md` for Cal. Reason:
  Cal asked to include that item where this change makes it apply, and only
  the Anthropic part comes from the title call.
- Replaced on 2026-12-11 by review finding 3952 D: the Privacy Policy keeps
  its text and its date of `origin/main` while production makes no title
  call. The legal TODOs of Milestone 17 and of "Post-merge follow-up" carry
  the title text, with its real scope, to the switch-on that starts the
  calls.
- The dependency record of the title model crate, from commit `04df38c81`.
  My call of 2026-12-11, after review finding 3606, measured as the record
  of the receiver store under "The shared runner" says:
  - **Dependency:** the workspace crate `mkc-title-model`, which `mkc-api`
    declares. It declares `reqwest` 0.13 with `blocking`, `serde`,
    `serde_json`, `thiserror`, `unimock`, `url` and `internal-error`, each a
    crate that `mkc-api` already declares, and `tiny_http` 0.12 as its test
    server. Corrected on 2026-12-11 after review finding 4155: `mkc-api`
    declares `reqwest` only as a test dependency. Its normal build gets
    `reqwest` through other crates, such as `mkc-github`,
    `mkc-email-postmark`, `mkc-billing-stripe` and `mkc-file-store-gcs`.
  - **Need:** one call of the Messages API for each title. The standard
    library has no HTTPS client.
  - **Candidates:** the blocking `reqwest` client and `tiny_http`, chosen,
    because `mkc-github`, `mkc-email-postmark`, `mkc-billing-stripe`,
    `mkc-file-store-gcs` and the API tests already use them. A second HTTP
    client or test server, left out.
  - **Signals:** each crate is already in the lock at the same version.
    `tiny_http` 0.12.0 had its last release on 2022-10-06. Its one RustSec
    advisory, RUSTSEC-2020-0031, is fixed from 0.8.0, and it runs in tests
    only.
  - **Brings:** the build of the new crate has 130 packages, each of them
    already in the API build, where the `blocking` feature of `reqwest` was
    already on. So the API build gains only `mkc-title-model`. No native
    library. Corrected on 2026-12-11 after review finding 4155: the build of
    the new crate builds one native library, AWS-LC, bundled. The default
    TLS features of `reqwest` 0.13.5 bring `rustls` with `aws-lc-rs` 1.18.2
    and `aws-lc-sys` 0.46.0, whose build script compiles the AWS-LC C source
    that it carries into the binary. "No native library" holds only for the
    gain of the API build, which already built AWS-LC on `origin/main`.
  - **Artifact needs:** none.
  - **Licence:** AGPL-3.0-only for the new crate, as for each `mkc-` crate.
    MIT OR Apache-2.0 for `tiny_http`, in test builds only.
  - **Consumers inherit:** none.

**Calls from Milestone 45 (decisions 473 A and 474 C)**

My calls of 2026-12-08, under decision 181 C. Cal can reverse each one. A
scoped token is a token from GitHub's
`POST /applications/{client_id}/token/scoped`.

- The API makes each turn's scoped token in a Git credential route of its
  own. It serves that route at `/gateway/v1/git/credential`, in front of the
  embedded gateway, which keeps every other path under `/gateway`. The turn
  token names no GitHub login, and the turn's row names the starter's grant.
  The route takes the starter's fresh user token from the gateway, through
  the token source of Milestone 34, so only the gateway refreshes a grant.
  Reason: the scoped token needs the repository of the branch, one copy that
  every replica shares, and a revoke that the API's turn rows drive.
  agent-runner has none of these, and by its docs its Git route answers the
  login's own token. So agent-runner does not change. Left out: the scoped
  token in agent-runner's Git route, which needs a new store trait, new
  claims and a provider call at turn revoke. Also left out: the scoped token
  in the login store, which would refresh a grant outside the gateway.
- The route finds the turn's row by the SHA-256 digest of the bearer token.
  The row must have no revocation, no end and a later expiry. Reason: only
  the issuer writes a digest, so a match proves a token that the API signed.
  `runner-sidecar` exposes no check of a token, and a copy of its format
  would drift. The route answers as the gateway's Git route does: 200 with
  `token` and `Cache-Control: no-store`, 204 for a turn with no grant, 401
  `turn_token_invalid`, and 403 `login_unavailable` when it makes no token.
  A turn on Mokly credits whose credits are spent gets 401
  `turn_token_invalid` before any call to the gateway or to GitHub, by the
  rule that the gateway's turn check uses (Milestone 8). Reason: one rule
  decides both, so a spent turn gets no GitHub token either.
- Replaced on 2026-12-09 at the merge of Milestone 46: a spent turn gets 403
  `request_refused` from the route, the answer that the gateway's start hook
  gives such a turn, and the route still answers before any call to the
  gateway or to GitHub. Reason: Milestone 46 moved the refusal of a spent
  turn from the revocation store, which answered 401 `turn_token_invalid`,
  to the start hook, so the route keeps one rule and one answer with the
  model route, as the Milestone 46 TODO asks ("keep that route in step").
- Replaced on 2026-12-11 by the fix of review finding 3654 of Milestone 22:
  the route reads no Mokly credits, so a spent turn still gets its GitHub
  token, and the start hook stops the turn with the `credits` cause at its
  next model request. Reason: a GitHub token spends no credit, so the
  refusal saved none, it did not stop the turn, and it kept a second copy
  of the credit rule.
- At each Git request, the route reads the starter's fresh user token. It
  answers the turn's kept scoped token while that token comes from the same
  user token, has more than 1 minute left before GitHub's `expires_at`, and
  opens with the key ring. Otherwise it makes a new scoped token, keeps it,
  and retires the old one for its revoke. A kept token that the key ring
  cannot open also logs an error. A scoped token with no `expires_at` stays
  kept until the user token changes. Reason: this handles the unknown
  lifetime of a scoped token, and a refresh of the user token that can end
  it, either way. The gateway refreshes a user token 1 minute before its
  expiry, so the same margin gives one new scoped token for each refresh. A
  new token for a kept token that does not open, rather than a refusal,
  keeps Git working for the rest of the turn. Changed on 2026-12-09 by the
  review of Milestone 45: the open condition.
- The route asks GitHub with `target_id`, the account of the installation
  that the repository access rule gives, `repository_ids` with the linked
  repository, and the three permissions of 474 C. It applies the rule at each
  request. When the rule fails, the turn gets no token, its kept token is
  retired, and the log names the cause. Reason: decision 1200 E keeps one
  rule for each use of a project's repository.
- When GitHub refuses the scoped call, the turn gets no token. The route asks
  only for the three permissions of 474 C, and it never answers the user
  token. GitHub answers 404 for a user token that it refuses, and the route
  logs that with a fixed text. Reason: the user token never enters a sandbox
  (474 C), and an installation that lacks a permission is an operator's
  setup step, which the log shows.
- A new table holds each scoped token of a turn. The keys of
  `MKC_SECRET_KEYS` seal the token, and the associated data binds the
  token's row and its turn. A row keeps the digest of the user token that
  made it, GitHub's expiry, and the time of its retirement. A retirement
  marks a token that its turn no longer keeps, so the revoke loop revokes it.
  A turn keeps at most one token that is not retired, by a unique index. The
  revoke loop deletes each row when it settles its token, so no closed row
  and no close reason exist. Reason: as for the grants (decision 402 A), and
  a turn can have more than one token in its life.
- A token row outlives its turn. Its turn ID has no foreign key, so a
  deletion of the turn's session, project or workspace leaves the row, and
  the revoke loop still revokes the token. Reason: only the sealed token in
  the row can revoke the token at GitHub, and a cascade dropped each open
  token of a deleted project unrevoked. Left out: a revoke at the deletion,
  which tries once and misses each later deletion path, and a refused
  deletion, which adds a refusal to a shipped operation.
- The GitHub call and the write of its row run in one task that a closed
  request does not stop. When the write fails, the task revokes the new token
  at once and logs it. When the turn ended during the call, the new row is
  retired at once. When another request of the same turn kept a token first,
  the later token is retired, and the route answers the earlier one. When the
  key ring cannot open the earlier token, the route answers 403
  `login_unavailable`, and the later token stays retired for its revoke.
  Reason: no working token without a row. The 403 needs no new store write,
  because only an operator error reaches it, and the next request replaces
  the earlier token by the kept-token rule. Changed on 2026-12-09 by the
  review of Milestone 45: the earlier token that does not open.
- A loop of the API revokes each scoped token that is retired, or whose turn
  has a revocation, an end or a passed expiry, or no longer exists. A kept
  token of a running turn stays until its turn stops. The loop runs every 5
  seconds, takes up to 20 rows with a claim of 1 minute, and calls GitHub
  outside the transaction. It deletes a token's row when it settles the
  token. GitHub's 204 or 404 settles the token. Each other answer is retried
  after 5 seconds, then after twice the last delay, up to 5 minutes, with a
  warning. A due token past GitHub's expiry is settled with no call, and the
  loop logs an error with a fixed text only when an earlier revoke failed. A
  due token with no expiry is settled 8 hours after its creation, always with
  an error with a fixed text. Reason: the rule of Milestone 45, and GitHub's
  user tokens live 8 hours.
- My call of 2026-12-09: the revoke loop delays each seal that it cannot
  open, for example when its key is missing from this replica's key ring, or
  when the row was copied to another row or turn. It logs a warning with a
  fixed text, adds 1 to the attempts, and uses the same backoff as a failed
  revoke. It deletes such a row at the token's expiry, with the error of an
  earlier failed try, or 8 hours after its creation when GitHub gave no
  expiry, always with its error. Reason: another replica may hold the key,
  so that replica can still revoke the token.
- No page gets a status line for Milestone 45. This change builds the
  behaviour of 473 A and 474 C. The check of GitHub's answers, which Cal's
  answer 1790 D moved to Milestone 17, states no behaviour. The status lines that link Milestone 11 stay.

**Calls from the credit holds (Milestone 46)**

My calls of 2026-12-08, under rule 185: no hold or Mokly credit turn is on
`origin/main`. Cal can reverse each one. The findings of the parallel test and
the design notes are in `.context/m46/`.

- The start hook gets the request ID, the turn token's claims, the route and
  the body itself, not typed fields for the model and `max_tokens`. The end
  hook gets the request ID, the status of the answer, and whether a usage
  record follows, and each usage record carries its request ID. Reason: a
  sound largest cost needs more price inputs than the model and `max_tokens`
  (fast mode, US-only inference, cache writes, images and documents), and
  agent-runner already decided for raw usage that the backend owns the price
  inputs. This replaces the shape that the first TODO of this milestone
  named, which only an unmerged branch held.
- The largest cost is the list price of the body's model for `max_tokens` of
  output and for each input token at the highest input price of the model
  (the 1-hour cache write), with fast mode and US-only inference when the
  body asks for them, and the highest price of the Claude models for an
  unknown model. The input is the body's bytes without the whitespace
  between its JSON values and without the inline data of its images, plus
  5,000 tokens for each image and 10,000 tokens for each request (the
  whitespace rule from the check of review 1900). Reason: each token of text
  takes at least one byte, and no model reads the whitespace between values,
  so padding cannot hold every credit of a workspace; a real
  screenshot has about 100 times more bytes than tokens, while a crafted
  small image can have more tokens than bytes, so neither side of an image
  follows its bytes; the allowance covers the provider's prompts of tool use.
- On Mokly credits the start hook refuses (403 `request_refused`) a request
  whose cost the body does not bound: a PDF, a document from a URL or a
  file, a `container_upload`, a tool type of the provider other than bash,
  text editor, computer, memory and tool search, an MCP server, a container,
  and a body that is not a readable Claude message request. Reason: the
  provider adds input or fees outside the body, so a crafted request with a
  small hold would bring back the unbounded cost of finding 1600. A session
  whose conversation contains such an input, such as a PDF that Claude's Read
  tool sent, can go on with a personal or a workspace login. Review 1902
  found that cost, and `plans/follow-ups/pdf-reads-end-mokly-credit-sessions.md`
  asked Cal whether a hold of the model's whole context replaces the refusal
  before Mokly credits are turned on; the next call replaced this one and
  deleted that item. Left out: a hold of the model's whole
  context, because its size is not known for every model, and a hold of 1
  million tokens would take a whole trial credit for one request.
- Replaced on 2026-12-09 (reviews 1902 and 1905, option H of each check):
  the input of the largest cost is at most the context of the body's model,
  from the provider's models overview of 2026-12-09 (1 million tokens, and
  200,000 for Claude Opus 4.5 and Claude Haiku 4.5; the largest context for
  an unknown model). An input whose tokens the body does not bound, a PDF, a
  document from a URL or a file, a block type that the reader does not name
  or a content object, makes the input the whole context, in place of 403.
  The start hook still refuses a request that starts paid work at the
  provider (a provider tool, an MCP server, a container, a
  `container_upload`, and a context edit other than the two clearing edits),
  a body above 32 MiB, and a body with a top-level field or a message field
  that the reader does not name. Reason: the provider refuses an input above
  the context, so the context bounds the tokens of every input, and a session
  with a PDF in its conversation goes on; the old reasons fail, because the
  context of each model is now known, and a body of about 1 MB already held
  more than a whole context. An unknown top-level field, such as `thread` or
  `fallbacks`, can make the provider bill a history that the body does not
  hold or a second model, so it refuses; three recorded runs of Claude Code
  2.1.318 send no field that the reader does not name. The decision of the
  rule in the review's round 2 was a design call, not a question, because the
  decision test of the shared skills at `47be22c` names an agent's design
  call on the branch no user choice.
- Spent credits refuse each request of the turn with 403
  `request_refused`, and the API stops the turn (Milestone 11). When the
  payer's other holds leave no credit, the request gets 429
  `request_busy`, which Claude Code retries with its backoff, and the turn
  goes on. Reason: a held credit comes back when its request ends, and a
  stop there would end turns that still have credits. A store failure gets
  503 `request_check_unavailable`.
- The start hook, not the revocation store, refuses the requests of a turn
  on spent credits, its Git and `count_tokens` requests included (review
  1606). The revocation store checks only the turn row. Reason: one place
  holds the Mokly credit policy, the hold reads the credits in its own
  transaction, and the revocation store keeps its agent-runner contract.
  The refusal changes from 401 `turn_token_invalid` to 403
  `request_refused`.
- Replaced in part on 2026-12-11 by the fix of review finding 3654 of
  Milestone 22: no Git request reaches the start hook, because the API's own
  Git credential route answers it, and that route no longer refuses a spent
  turn. The start hook still refuses the model and `count_tokens` requests of
  a spent turn.
- A new table `agent_credit_holds` keys each hold by the request ID and
  names the workspace, the payer, the turn, whether the hold takes the trial
  credit, the amount, the start and the expiry. A Team hold takes the
  workspace's pool and overage room, and a Free hold the payer's trial credit
  in each Free workspace. The hold transaction locks the workspace row, and
  on Free the trial row, as a charge does, and the store retries its
  serialization conflicts. A hold keeps no foreign key to the turn, so a
  project delete keeps it. Reason: the record of a late answer must still
  find its payer.
- Replaced on 2026-12-09 by Milestone 49 (1907 D and 1911 A): each hold also
  records the credits that it takes, and it keeps no foreign key to the
  workspace either, so a workspace delete keeps it. The calls from the
  credits under running holds give the reasons.
- A hold keeps the whole largest cost of its request, and a request starts
  only while the payer's other holds leave a credit. Reason: review 1900
  found that a hold of only the credits that are left gives room back when
  another hold ends early, so a second request could start past the
  credits; with whole holds, an end or a charge never raises the sum of the
  holds, so the requests that run at once pass the credits by less than one
  request in any order. Option E of its check, chosen over C, a marker on
  each capped hold, because E needs no extra column and keeps each hold
  equal to its request's largest cost. Cost: while one request whose largest
  cost passes the credits runs, the payer's other requests wait.
- The reader of the body counts as it parses and keeps no list of blocks, so
  its memory depends on the nesting depth of the body (review 1901).
- Replaced on 2026-12-09 (review 1906, option F of its check): one read keeps
  the nesting depth of the body and one copy of its longest string or key
  with an escape, which `serde_json` decodes, and the start hook refuses a
  body above 32 MiB before it reads it, so one read takes at most about twice
  32 MiB. Reason: the old bound left out the copy and the stack of skipped
  values; the provider takes no body above 32 MB, so the limit refuses no
  request that it takes. A byte scanner, the check's wider fix, is not
  planned: with the limit, a read takes less than the body buffer of up to
  100 MB that the gateway already keeps.
- `mkc-billing` takes `stats_alloc` as a test dependency for the heap test of
  the reader. The record:
  - **Dependency:** `stats_alloc` 0.1.10, a crate, as a dev-dependency.
  - **Need:** a count of the bytes that one read allocates. The standard
    library has no such count, and `mkc-mokly-contract` already uses this
    crate for the same test.
  - **Candidates:** none, because the dependency is already in the lock.
  - **Signals:** last release and last commit 2022-03-30, one owner, about
    22.7 million downloads and 179 dependents, not archived, no RustSec
    advisory. The stronger reason for a crate with no release in two years:
    its job is small and stable (it wraps the system allocator and counts),
    the workspace already uses it the same way, and it is only in test
    builds.
  - **Brings:** none. `crate-growth.sh` of the shared skills at `47be22c`
    counts no change in the build graph of any crate of the workspace, 0 of
    51, because a dev-dependency is in no build graph.
  - **Artifact needs:** none.
  - **Licence:** MIT, as its manifest declares; it is in test builds only, so
    no notice is needed.
  - **Consumers inherit:** none.
- The request hooks of agent-runner pull request #29 add `uuid` to
  `runner-sidecar`. The record:
  - **Dependency:** `uuid` 1.29.3, a crate, with no default features and
    `v4`.
  - **Need:** a random ID for each request of the gateway. The standard
    library has no UUID, and 16 crates of the Mokly workspace already use
    `uuid` at the same version.
  - **Candidates:** none, because the dependency is already in the Mokly
    lock at the same version.
  - **Signals:** maintained by the `uuid-rs` organisation; the version is the
    one that the Mokly workspace already locks.
  - **Brings:** `crate-growth.sh` at `47be22c`: in agent-runner, the build
    graph of `runner-sidecar` grows from 163 to 164 packages, `uuid` 1.29.3,
    and the other 10 crates are unchanged; in Mokly, the pin move changes no
    build graph, 0 of 51 crates, because `mkc-api` already builds `uuid`.
    No native library.
  - **Artifact needs:** none.
  - **Licence:** Apache-2.0 or MIT, already in the build.
  - **Consumers inherit:** none.
- A hold stops counting 2 hours after its request starts. Its row stays one
  more day, so that a late record still finds its payer, and each new hold of
  the workspace prunes the older rows. Reason: 2 hours covers the longest
  answer, and an API pod that is killed with answers in flight loses their
  records (`plans/follow-ups/api-pod-stop-cuts-model-answers.md`).
- Replaced on 2026-12-09 by Milestone 49 (1911 A): each new hold prunes the
  expired rows of its workspace and of its payer, so that the rows of a
  deleted workspace go too.
- Each usage record charges the payer of its request's hold and deletes the
  hold in the same transaction. A record with no hold charges the turn's
  payer, as before. The end hook deletes the hold only when no usage record
  follows. Each replica keeps the IDs of its held requests in memory, so the
  end of a request with no hold makes no database call.
- Replaced on 2026-12-09 by Milestone 49 (1907 D): each usage record charges
  the credits that its request's hold took, at the time of the request's
  start, and deletes the hold in the same transaction.
- The gateway gets the hooks only when it holds a Mokly key. Reason: no
  other turn takes a hold, and each hook call is a task of the gateway.

**Calls from the credits under running holds (Milestone 49)**

The orchestrator settled review findings 1907 and 1911 of Milestone 46 on
2026-12-09 under rule 185: 1907 D, each held answer charges the credits and
the period that its hold took, with the request's start as the time of its
entry, and the overage room that a hold counted stays its own; 1911 A, the
holds outlive a workspace delete, a trial hold's answer then spends the
payer's trial credit, and a pool hold's answer is absorbed. My calls of
2026-12-09 build them, under the same rule. Cal can reverse each one.

- A pool hold records its Team period (the start, the end, and whether
  Stripe or the calendar gives it), the pool's credits for the Editor seats of
  that moment, and the overage limit that it counted, which is zero when the
  workspace had no overage room. A trial hold records none of them, and a
  check of the table keeps the two kinds apart. Reason: after a return to
  Free, neither the plan nor the subscription names the period any more, and
  neither the Editor count nor the limit keeps a history. Left out: finding
  the period again from the saved Stripe periods at the request's start,
  because a Team period from the calendar has no Stripe row, and both a
  Free and a Team period can cover one moment.
- The charge of a held answer reads the saved row of its period, whose end
  Stripe can move, and the Editor seats of now, as each charge does. The
  pool's credits and the overage limit that the hold counted are floors: the
  answer takes the larger of the counted limit and the limit of now, the
  limit of now only while Stripe can bill the period's overage at the
  request's start. Reason: an answer then never charges less than its hold
  counted, and credits that grew since also pay. Cost: when an owner raises
  the limit and lowers it again while requests run, the answers whose holds
  counted the higher limit can spend the overage room first, and Mokly
  absorbs the answers whose holds counted only the lower limit. The owner
  pays more overage than Mokly then absorbs.
- Replaced on 2026-12-09 (review 1920, option D of its check, and the
  problem of the same cause that its check found): a new billing period ends
  each earlier saved Stripe pool of the workspace that runs past its start,
  at that start, where `save_billing_subscription` writes Stripe's dates. The
  held charge then reads a saved row that ends where the next period starts,
  and the limit of now counts only while the hold's period is still the
  subscription's current period. Reason: after Stripe deleted a subscription
  and the owner subscribed again while a request ran, the saved row of the old
  period kept its stale end, so the held answer counted the new period's use,
  and its report sent cents that the new period had already reported; the
  limit of the new subscription would also reach a period that the old one
  paid. Ending the row where the dates are written gives each reader of the
  row the right end, also after a second restart during one hold. Cost: an
  unsent report of the ended period meets its invoice cutoff at the new start
  plus the grace, not at the stale end, and a Team period from the calendar
  keeps its row, so a later period's use there moves only part of a held
  answer's cost from the pool to Mokly.
- The overage stop of a workspace delete still stops the overage of a held
  answer. Reason: the delete cancels the subscription at once, so no invoice
  would bill that overage.
- The entry of a held answer takes the request's start as its time, also for
  a trial hold. Reason: one rule for both kinds, and the time of a trial
  entry changes no pool.
- The pool holds of a workspace keep counting against its pool after a
  renewal, until they end or expire. Reason: a sum by period could miss a hold
  of the running period when Stripe moves the start or the end of the
  period. Cost: after a renewal, a request can wait until the answers of the
  ended period end, at most 2 hours.
- The new migration deletes each pool hold that records no period, so the
  record of its answer charges the turn's payer, as a record with no hold
  does. Reason: Mokly credits are off in both stable overlays, so only a
  local database can hold such a hold, and a hold lives 2 hours.
- `Entitlements::charge_held_model_usage` charges a held answer beside
  `charge_model_usage`, which a record with no hold still uses. It returns
  the split only, because a deleted workspace has no pool to show.
- After a workspace delete, Mokly absorbs a pool hold's answer and logs the
  warning `absorbed a held answer of a deleted workspace` with the
  workspace ID and the amount. Reason: Mokly pays that amount, and the
  monthly comparison of the usage records with the provider's reports must
  find it. A trial hold's answer logs nothing, because it charges its payer.
- The hold table drops its foreign key to the workspace. Each new hold prunes
  the expired rows of its workspace and of its payer in any workspace, and
  an index of every hold by payer replaces the partial index of trial holds.
  Cost: the expired row of a lost answer of a deleted workspace stays when
  its payer makes no later hold.

**Calls from the session sandbox (Milestone 9)**

My calls of 2026-12-09, under rule 185, because no part of the branch sandbox,
the agent session routes or their reasons is on `origin/main`. Cal can reverse
each one. The records:

- One row of the new table `agent_branch_sandboxes` for each sandbox of an
  agent branch. Its ID is also the `sandbox_id` of the connect codes and links,
  the provider's sandbox handle and the machine label. Its state is
  `starting`, `running`, `paused` or `ended`, and an ended row keeps its end
  cause. A branch has at most one row that has not ended. Reason: a lost
  sandbox ends its record, so its code and its link token stop working, and the
  next message makes a new record, so the new sandbox gets a new checkout
  identity, as `connected-machines.md` says.
- The branch read gains `sandbox`: `state`, which is `starting`, `running`,
  `paused`, or `lost` when the newest row ended, and `step`, which is
  `cloning`, `starting-screens`, `installing` or null. A change of either sends
  the branch's `agent-branch` notice. Reason: Milestone 13 lists each branch
  with its state, and draws "Starting the sandbox" with its steps for every
  session of the branch, because the sessions share the sandbox.
- `starting` lasts from the start or the resume until the provider work is done
  and the link is online. A first start and a start after a loss also clone,
  start `connect` and install the dependencies first. `running` then means that
  the sandbox is ready for a turn. Reason: Milestone 11 can then let the first
  turn wait for `running`.
- A new event kind `sandbox` with a `cause` goes to every session of the branch
  when its sandbox ends: `lost`, or the cause of a failed start. A failed start
  names `start-branch-missing`, `clone-failed`, `start-failed`, or the cause of
  the repository access rule: `no-repository`, `repository-not-selected`,
  `installation-missing`, `installation-suspended`,
  `installation-disconnected` or `installation-elsewhere`. The event has no
  actor. Reason: decision 151 A asks for the line of a lost sandbox and
  decision 1200 E for the cause of a refused clone, and a reader of any session
  of the branch must see why its sandbox stopped. The start steps leave no
  event, because the branch read gives them while they run.
- One row of the new table `agent_sandbox_intervals` for each unpaused period
  of a sandbox, with a charge mark. Reason: these are "the API's records of
  unpaused branch sandboxes" of `agent-usage.md`, and the meter then needs no
  state of its own.

The rules:

- A reader shows the branch while the app reports it. The new route `POST
/v1/projects/{projectId}/agent-branches/{branchId}/reader` takes no body,
  needs member access of any role and CSRF, and answers 204. It records the
  time while the branch's sandbox is `starting` or `running`, and it never
  resumes or starts a sandbox. The app reports when it shows the branch and
  once a minute while it shows it. Reason: the API has no other sign of a
  reader, and a report keeps the rule apart from the transport of the live
  screens. A screen request through the link, the live channel and the reads
  were left out, because the live stage holds one event stream open, the live
  channel names no branch, and a read writes nothing.
- The sandbox pauses 10 minutes after the latest of its start or resume, the
  newest event of a session of the branch, the end of the newest turn of the
  branch, and the newest reader report, unless a turn of the branch runs. A
  pass each minute pauses each such sandbox.
- The limit transaction locks the workspace row, counts the workspace's
  `starting` and `running` sandboxes other than the branch's own, and at two
  pauses the sandbox idle longest among those that run no turn and are not
  `starting`. A `starting` sandbox counts as busy, because its message waits to
  join the first turn. With none to pause, the start or the message gets
  `agent-sandbox-limit` with `data: {branches}`. Each row is
  `{branch, session}` for a busy branch that the caller can read: the branch
  read, and the session that runs the turn, or, while the sandbox starts, the
  session whose message started it.
- The meter charges each interval each minute with `charge_sandbox_time`, for
  the whole seconds since its charge mark, and moves the mark in the same
  transaction. The charge of each part takes an interval ID made from the
  interval row and the start of the part. When a charge leaves the workspace
  with no sandbox time, the same transaction pauses each `starting` and
  `running` sandbox of the workspace (decision 501 E). Reason: the pool sees
  running time within a minute, and the ledger stays exact.
- A sandbox is lost when its start or resume fails or stops without an end,
  when its link is not online 3 minutes after the provider work, or when its
  link stays offline for 5 minutes while it runs and the provider reports no
  paused sandbox. A sandbox that the provider paused on its own becomes
  `paused`. The lost record ends, its place and its interval close, every
  session of the branch gets the `sandbox` line, and the provider sandbox is
  destroyed. Reason: a reconnect after a deploy or a resume takes at most
  about 90 seconds, as the delays of the link say.
- The provider's own timeout is 15 minutes, and the API renews it every 5
  minutes for each unpaused sandbox. Reason: when every API replica stops, the
  provider pauses each sandbox within 15 minutes, so no sandbox runs unwatched.
- Provider work runs as one job on the record: create, resume, pause or
  destroy, with a job ID and a lease that any replica can claim. A job that
  ends writes only while its job ID is still the record's. The setting
  `MKC_BRANCH_SANDBOXES_PER_PROCESS`, 1 to 16 and 4 by default, caps the jobs
  that one process runs at once, as the design's cap for each process asks.
- The start job applies the repository access rule in its own transaction and
  ends the record with the rule's cause when it fails. It mints a Contents read
  token of the linked repository on the rule's installation and clones with
  it, from a file outside the work tree that it deletes before `connect`
  starts. A first start clones the start branch and makes the agent branch. A
  start after a loss clones the agent branch when GitHub has it, and else the
  start branch, as `agent-sessions-sandbox.md` says.
- The start job issues the connect code and starts `mokly connect` from
  `/home/user` with `--name {record ID}`, the absolute `--config`
  `/workspace/repo/{configPath}`, `MOKLY_ENDPOINT` set to the exchange URL of
  the API origin, `MOKLY_CONNECT_CODE`, a fixed `PATH` of
  `/usr/local/bin:/usr/bin:/bin` and no `LD_` or `DYLD_` variable, right after
  the clone (item 470 G). Its output goes to a file outside the work tree.
- The start job then installs the dependencies in the lockfile order of the
  cloud builds, with a 10-minute limit. A failed or late install does not fail
  the start, because serve runs from the bundled CLI and Claude can install
  again.
- The exchange reads the sandbox record of its code in its transaction, and
  refuses a code whose record is missing or ended with `connect-code-invalid`.
  The link checks read the record in place of the link's own end.
- The reconciler lists the sandboxes of the branch inventory every 5 minutes
  and destroys each one whose record is missing or ended, or was made by
  another create operation, as the build reconciliation does.
- A deployment without the branch sandbox settings, `MKC_E2B_API_KEY`,
  `MKC_E2B_BRANCH_TEMPLATE` and `MKC_E2B_BRANCH_DEPLOYMENT_ID`, reports
  `branchSandboxes: false` in `GET /v1/configuration`, and the app then shows
  neither the + nor the Agent tab. Both starts and the send route answer 503
  `operation-unavailable` there, from the operation gate. Reason: the
  configuration answer gives one field for each optional configuration of that
  gate, as `rest-api-surface.md` says, and no sandbox can start there. This
  settles the decision that the TODO of this milestone asked for.
- The template is `infra/e2b/branch`: the Debian base and Node of the build
  template, Git, `gh` at a pinned release with its checksum, Claude Code at the
  version of the runner's pin, and `@mokly/mokly` at one exact version, with
  2 vCPUs and 4 GiB, as `agent-usage.md` prices the minute. The user has no
  sudo, as in the build template.

My calls of 2026-12-09 from the build of the records, the provider and the
template, under rule 185. Cal can reverse each one.

- A branch made before the records has no record, so its read says `lost`, and
  its next message starts a sandbox as after a loss. Reason: it needs no
  backfill, and no such branch is on `origin/main`.
- A Node launcher builds the environment of `mokly connect`: it drops each
  `LD_` and `DYLD_` variable and sets `HOME` and the fixed `PATH`. Reason:
  `sandbox-interface` refuses these names in a process request, and the code
  stays out of every argv.
- The provider's create searches for the record's sandbox first, and creates
  one only when it finds none. Reason: the create job is re-entrant with no
  flag of its own.
- The dependency record of the new crate `mkc-branch-sandbox`, from commit
  `03a4bd04a`. My call of 2026-12-11, after the check of review finding
  3606, measured as the record of the receiver store under "The shared
  runner" says:
  - **Dependency:** the workspace crate `mkc-branch-sandbox`, which
    `mkc-api` and `mkc-agent-sandboxes` declare. It declares `semver` 1 and
    `futures-util` 0.3, both with no default features, and `async-trait`,
    `internal-error`, `sandbox-interface`, `thiserror`, `tokio` with `time`,
    `unimock` and `uuid`. Its tests add `tempfile` and more features of
    `tokio`.
  - **Need:** the provider of the branch sandboxes. `semver` reads the Yarn
    version of a checkout, which selects the install command of Yarn 1 or
    of a later Yarn. `futures-util` reads the output stream of a sandbox
    process. The other crates serve the same needs as in the other `mkc-`
    crates.
  - **Candidates:** a hand-written version parser, left out, because
    `semver` is already in the API build.
  - **Signals:** none new. Each external crate is already in the lock and
    in the API build of `origin/main`.
  - **Brings:** the build of the new crate has 75 packages, each of them
    already in the API build of `origin/main`. So the API build gains only
    the crate. No native library.
  - **Artifact needs:** none.
  - **Licence:** AGPL-3.0-only for the crate, as for each `mkc-` crate. The
    external crates are already in the build.
  - **Consumers inherit:** none.
- The template pins `gh` 2.106.1 with its checksum, and its swap is half of its
  memory, 2 GiB. The release script now refuses a memory size that is not a
  positive whole number, which E2B also refuses.
- The checks of the template guard only files and settings that are not on
  `origin/main`: the toolchain check holds the branch template to the base
  image and Node rules of the build template and its Claude Code to the
  runner's pin, the infra tests hold its pins, and the Helm group refuses a
  partial group, a PR preview, a deployment without GitHub, and a deployment
  ID of the builds. `repository-layout.md` states the toolchain rules.
- The template installs Claude Code, whose licence is Anthropic's own, "All
  rights reserved", under Anthropic's terms. Decisions 1 G and 180 put Claude
  Code in the sandbox, and Mokly runs the image and never distributes it, so
  the licence needs no new decision. The records of the two outside tools
  follow, after review 2183 C of 2026-12-09. `@mokly/mokly` 0.27.0 is the
  repository's own MIT CLI, so it needs no record. Its direct packages are in
  the workspace lock.
  - **Dependency:** Claude Code, `@anthropic-ai/claude-code` 2.1.318 from npm,
    with its platform package `@anthropic-ai/claude-code-linux-x64`.
  - **Need:** decisions 1 G and 180: the runner runs `claude`, and offers it
    only at its pin, `runner_agents::CLAUDE_VERSION`.
  - **Candidates:** npm, chosen; Anthropic's native installer, left out,
    because it installs into one user's home and updates itself, which breaks
    the pin rule and the root-owned rule of the template.
  - **Signals:** Anthropic publishes it, with releases most days (2.1.318 on
    2026-11-03, 2.1.340 on 2026-12-08), and npm counted 13,587,066 downloads
    in the week from 2026-12-01 to 2026-12-07. The pin follows the runner,
    not the newest release. On 2026-12-09 the GitHub advisory database and
    OSV listed no advisory that affects 2.1.318 or its `linux-x64` package;
    the newest advisory is fixed in 2.1.251 (review 2201 A).
  - **Brings:** no npm dependency, one prebuilt native platform package, and
    an install script, which the named rebuild runs after an install with
    scripts off.
  - **Artifact needs:** none. The image is run by Mokly and not distributed.
  - **Licence:** Anthropic's own terms, covered by decisions 1 G and 180.
  - **Consumers inherit:** none.
  - **Dependency:** GitHub CLI, `gh` 2.106.1, from GitHub's release archive
    with its SHA-256.
  - **Need:** decision 180: `gh` acts with the turn's GitHub token in the
    sandbox.
  - **Candidates:** the release archive, chosen; GitHub's apt source, left out,
    because it needs GitHub's apt key in the image; Debian's own package, left
    out, because it lags GitHub's releases. The archive pins the bytes as the
    Node archive does.
  - **Signals:** GitHub maintains it (about 48,000 stars, pushed 2026-12-08),
    with regular releases; 2.106.1 of 2026-12-04 is the newest. On 2026-12-09
    the GitHub advisory database and OSV listed no advisory that affects
    2.106.1; the newest advisory is fixed in 2.97.0 (review 2201 A).
  - **Brings:** one static Go binary, no other package.
  - **Artifact needs:** none. **Licence:** MIT. **Consumers inherit:** none.
  - **Brings of the one global npm install:** 39 packages with
    `@mokly/mokly` 0.27.0, as with 0.26.0, counted on 2026-12-09. npm
    installs them with install scripts off, and one rebuild then runs only
    the script of `@anthropic-ai/claude-code` (review 2200 E). The script of
    `esbuild` stays off, because Mokly uses only esbuild's JavaScript API,
    which finds its platform package without it. Both template builds run
    the version check of each tool.

My calls of 2026-12-09 from the build of the routes and the worker, under rule 185. Cal can reverse each one.

- Without the branch sandbox settings, the gate answers both starts and the
  send route before the sign-in, the CSRF and the body checks, as it does for
  the other optional configurations. The reader route has no gate, because it
  writes nothing without a running sandbox.
- With equal idle times, the older record pauses. A refusal at the limit
  changes nothing, and its rows come oldest branch first.
- The send route locks the workspace row for every message, so that its locks
  keep the order of every sandbox write: the workspace row, the records, the
  intervals, then the sessions.
- The worker lives in the new crate `mkc-agent-sandboxes`, apart from
  `mkc-api`, which composes it. Reason: the domain routes and the worker then
  build apart, and the worker needs only the store, the provider, GitHub
  tokens, a connect code issuer and the pool.
- The dependency records of that crate and of the name-based IDs, from
  commits `9851ba955` and `cfb727e0b`. My call of 2026-12-11, after review
  findings 3759 and 3606, measured as the record of the receiver store
  under "The shared runner" says. The crate:
  - **Dependency:** the workspace crate `mkc-agent-sandboxes`, which
    `mkc-api` declares. It declares `async-trait`, `chrono`, `thiserror`,
    `tokio` with `macros`, `rt`, `sync` and `time`, `tracing`, `unimock`,
    `uuid` with `v5`, and the workspace crates `internal-error`, `mkc-auth`,
    `mkc-billing`, `mkc-branch-sandbox`, `mkc-domain`,
    `mkc-github-interface`, `mkc-publications`, `mkc-store-interface` and
    `sandbox-interface`. Its tests add `diesel`, `mkc-db`, `mkc-store-pg`,
    `mkc-test-pg`, the `v7` feature of `uuid` and the `test-util` feature
    of `tokio`.
  - **Need:** the worker of the branch sandboxes, as the call above says.
  - **Candidates:** none, because each external crate is already in the
    lock and in the API build.
  - **Signals:** none new.
  - **Brings:** the build of the new crate has 129 packages, each of them
    already in the API build. So the API build gains only the crate. No
    native library.
  - **Artifact needs:** none.
  - **Licence:** AGPL-3.0-only for the crate, as for each `mkc-` crate.
  - **Consumers inherit:** none.

  The name-based IDs:
  - **Dependency:** the `v5` feature of `uuid` 1.29.3, a crate, in
    `mkc-billing` (commit `cfb727e0b` of 2026-12-04) and in
    `mkc-agent-sandboxes`.
  - **Need:** an ID that a retry derives again. `mkc-billing` derives the
    ID of each slice of a sandbox charge, and the meter of
    `mkc-agent-sandboxes` derives the ID of each meter part from its
    interval and its mark. So a retry of a charge writes the same IDs and
    charges nothing again, as "a retry of a charge keeps its original
    allocation" of `agent-usage.md` asks. `uuid` is already the ID crate
    of the workspace.
  - **Candidates:** own code for the ID, such as `Uuid::new_v8` over a
    hash, left out, because the `dependencies` skill puts an existing
    dependency before own code. `v7` IDs with only the interval row lock
    and the mark move as the guard (option D of finding 3759), left out,
    because it removes the ID guard of review 506.
  - **Signals:** `uuid` of the `uuid-rs` organisation, at the version of
    the workspace. `sha1_smol` 1.0.1, released 2024-07-21, about 262
    million downloads, with no RustSec advisory.
  - **Brings:** `v5` turns on the SHA-1 of `uuid`, which adds `sha1_smol`
    1.0.1, a pure Rust crate with no build script. The build of
    `mkc-billing` grows from 68 to 69 packages, `sha1_smol` only. In both
    cloud images, `runner-receiver` also turns `v5` on, as the record of
    the receiver store says, so the images gain `sha1_smol` once.
  - **Artifact needs:** none.
  - **Licence:** BSD-3-Clause for `sha1_smol`, on the accepted list. Mokly
    gives the images to no one, so they carry no notice.
  - **Consumers inherit:** none.

- A create job resumes the provider sandbox at each claim, because the create
  can adopt a sandbox that an earlier attempt left paused. A gone sandbox
  ends a start with `start-failed` at once. A clone token that GitHub refuses,
  and a check out that fails, end it with `clone-failed` at once. Other
  failures of a job, a failed code issue and a `connect` that did not start
  included, wait for the claim to lapse and try again, at most three times.
  A provider failure inside the check out still ends the start with
  `clone-failed`, as `plans/follow-ups/branch-clone-provider-failure-ends-start.md`
  says.
- The meter charges at most 500 intervals each pass, and a closed interval
  with less than one second left moves its mark with no charge, so no ledger
  entry has 0 seconds. The job loop claims every 2 seconds.
- The words of the log lines of each `sandbox` cause are in
  `agent-sessions-sandbox-ends.md`, "Log Lines", with the product's names for a
  GitHub account and the Mokly app.
- After the review of 2026-12-09: the shared `MKC_E2B_API_KEY` has one owner in
  the settings load, so branch sandboxes run with builds off (review 2180 B);
  `branchSandboxes.template` takes only a build reference with a UUID build ID,
  because the setting is not on `origin/main` (review 2181 D); each unpaused
  period of a sandbox ends no later than its provider timeout, so the meter
  never charges time that the provider paused (review 2144 D); one helper runs
  the sandbox step of the three message routes (review 2100 B); the sandbox
  lock order has one home, the module doc of the store's sandbox queries
  (review 2103 D); and the template takes Git from the build template's Debian
  packages, with the Git version of each release in its record (review 2182 E).
- The lost sandbox and the log lines move to the new page
  `agent-sessions-sandbox-ends.md`, because the merge of Milestone 48 took
  `agent-sessions-sandbox.md` past the cap of 250 lines.
- The notices that readers see of the pools move from `agent-usage.md` to the
  new page `agent-usage-notices.md`, because the merge of Milestone 49 took
  `agent-usage.md` past the cap of 250 lines.
- After review round 2 of 2026-12-09: npm installs the template's packages
  with install scripts off, and one named rebuild runs only Claude Code's
  script, so no script that nobody reviewed runs as root (review 2200 E);
  each template release looks up the open advisories of each pinned tool and
  records them (review 2201 B); and the chart schema states the template
  rule once, in its pattern (review 2205 A).

My calls of 2026-12-09 for the Chromium TODO that Milestone 33 added, under
rule 185. Cal can reverse each one.

- The template installs the `chrome-headless-shell` of Chrome for Testing at
  one exact version, from Google's download bucket, with its SHA-256, as it
  pins `gh`. It unpacks it to `/opt/chrome-headless-shell` and links it into
  `/usr/local/bin`, so the Mokly MCP server finds it on the fixed `PATH` of
  `connect` without `MOKLY_BROWSER`. Debian's packages give the libraries
  that the browser loads.
- The fonts are Debian's DejaVu, Liberation and Noto Color Emoji, with
  `fontconfig`, so that the generic families, the common Windows and macOS
  family names and emoji draw as in a member's frame. CJK fonts are left
  out, because the Noto CJK package alone is larger than the browser.
- The start command stays as it is. A live check on 2026-12-09 found that the
  E2B kernel (6.1.189+ and 6.1.190+) lets `user` make user namespaces on the
  `nosuid` root, and in a proof candidate of this Dockerfile the browser
  started with Chromium's own sandbox: its renderer ran with `Seccomp: 2` in
  its own user, PID and network namespaces. The template therefore needs no
  setuid helper and no change of a kernel setting.
- The template assertion loads one page with `--dump-dom` in a browser with
  the sandbox, as `user`, with a limit of 30 seconds, and it checks the
  browser's release against the pin. Chromium refuses to start without a
  usable sandbox unless `--no-sandbox` is given, so a loaded page proves the
  sandbox.
- Each template release takes the newest Stable version of Chrome for
  Testing, because the browser loads content from other sites and each
  Chrome release fixes security bugs. Its pin does not follow another pin.
  - **Dependency:** Chromium, the `chrome-headless-shell` of Chrome for
    Testing 159.0.8154.59 for `linux64`, a tool, from
    `storage.googleapis.com/chrome-for-testing-public` with its SHA-256.
  - **Need:** Milestone 33: the Mokly MCP server makes its pictures with a
    Chromium that it finds on the machine, and Mokly bundles no browser.
  - **Candidates:** Chrome for Testing, chosen; Debian's
    `chromium-headless-shell`, left out, because trixie had 156 when Chrome
    Stable had 159, its security archive keeps only the newest build, so an
    exact pin breaks at each update, and the server's search list does not
    name it; Playwright's build, left out, because it needs the
    `playwright` package and its own download host; the full Chrome or
    Chromium, left out, because it needs GTK and is larger.
  - **Signals:** the Chrome team publishes Chrome for Testing with each
    Chrome release; 159.0.8154.59 was the Stable version of its
    last-known-good list of 2026-12-08. Chromium's security fixes come with
    each Chrome release, so no fix of a later release was open against it
    when it was pinned.
  - **Brings:** a folder of 282 MB with no install script, and 56 Debian
    packages of 254 MB: the libraries that `ldd` names, with `libgbm1`
    bringing `mesa-libgallium` and `libllvm19`, `unzip`, `fontconfig` and
    the fonts. The local image grew to 2.44 GB.
  - **Artifact needs:** none. The image is run by Mokly and not distributed.
  - **Licence:** BSD-3-Clause of the Chromium project, with the licences of
    its third-party parts in its `LICENSE.headless_shell`; the fonts are
    under the SIL Open Font Licence and the Bitstream Vera licence. No
    notice is owed, because Mokly runs the image and does not distribute it.
  - **Consumers inherit:** none.

My calls of 2026-12-09 from the release pin of `@mokly/mokly` 0.27.0, under
rule 185. Cal can reverse each one.

- The release script gives named folders back to root in the start command,
  and the branch template names `/usr/local`. Reason: the live check of the
  first build of `mokly-branch-v1` failed, because E2B's template build made
  `/usr/local` and every file in it writable by every user, so the workload
  user could replace `node`, `gh`, `claude` and `mokly`. The build template
  names no folder, because root inside a build sandbox is no boundary
  (decided 2026-11-30).
- The first release `mokly-branch-v1` is built and checked, and
  `docs/ops/branch-template-evidence.md` records it. No environment uses it
  yet; the deploy steps of the runbook enable it.

**Calls from the sessions on the link (Milestone 10)**

My calls of 2026-12-09, under rule 185, because no part of the runner channel
of a branch sandbox, the runner records, the command route or the branch read
is on `origin/main`. Cal can reverse each one.

- The API runs `runner-receiver` on each runner channel of a link that its
  replica holds. It accepts the runner with no capability, no extension and no
  backend tool, and it denies each `secret.request` with no message. Reason:
  decision 190 A keeps attachments out, and the shared runner design keeps
  secret runs, backend tools, skills and the other reports off.
- Each runner state row names its sandbox record. The runner store of a
  runner channel reads and writes only the rows of the link's sandbox, so a
  runner ID that a row of another sandbox holds fails the store calls, and
  its channel closes. The session's own `runner_id` goes, because a session is
  a thread of its sandbox's runner (decision 180). Reason: the machine picks
  its checkout ID, which `mokly connect` gives the runner as its ID. Not
  chosen: a refusal of a hello whose runner ID differs from the link's
  checkout ID, because the binding already keeps each sandbox's records apart.
- The runner store runs on the shared pool of the API, in READ COMMITTED
  transactions that lock the runner's state row, with no Postgres session
  lock. Reason: its own pool of 8 sessions for each API pod breaks the
  connection budget of `docs/ops/environment.md`. The row lock orders the
  writers of one runner, because READ COMMITTED reads the newest row after
  the lock wait, where a serializable snapshot fails.
- The commands of a turn wait in the new table `agent_runner_commands`, from
  the transaction of their caller until the API stores the end of their turn.
  Each row holds one `turn`, `message`, `interrupt`, `stop` or `notice`
  command, sealed with the first key of `MKC_SECRET_KEYS` and bound to its
  sandbox and command ID. Its insert notifies the Postgres channel
  `mkc_runner_command` with the sandbox ID. The replica that holds the link
  sends each waiting command once on a runner channel, in queue order, and
  again on each new runner channel. A repeated command ID is idempotent, so
  the insert of a command that waits already changes nothing. Reason: a
  notice holds less than 8,000 bytes and a turn command can hold more, a
  command must wait while the link is down, as `connected-machines.md` says
  of the turn cap, and the runner protocol makes a resent command with the
  same `commandId` change nothing. Sealed, because a turn command carries the
  turn token, and the API keeps only the digest of a turn token elsewhere.
  Not chosen: the command in the notice, because of the size and a link that
  is down; an HTTP request to the internal port of the holder, because
  `connected-machines.md` names a Postgres notice.
- The transaction that stores the first end of a turn deletes the waiting
  commands of that turn, and the end of a sandbox record deletes the waiting
  commands of the sandbox. A `turn` or `stop` that the receiver refuses,
  because the API stored the end of its turn, also leaves the queue. Reason:
  no command of an ended turn can act, so a new runner channel sends again
  only the commands of turns that have not ended. A `message`, `interrupt`
  or `notice` queued after the end of its turn stays until its sandbox
  ends, because the receiver does not refuse it, so Milestone 11 queues those
  only for a turn that runs.
- The relay of the live channel also listens on `mkc_runner_command`, on its
  one listening session, and gives each notice to the command dispatcher of
  its replica. When the relay subscribes again or its receiver lags, and when
  it first subscribes, the dispatcher wakes each runner channel of the
  replica, which reads its waiting commands again. Reason: a third listening
  session for each API pod breaks the connection budget, and a missed notice
  then delays a command only until the next subscription.
- Only a replica with the key ring of `MKC_SECRET_KEYS` opens runner channels,
  because it cannot open a waiting command without it. Without the key ring
  no turn runs, as `agent-sessions.md` says of `agentLogins: false`.
- The branch read's `sandbox` gains `link`: the ID of the current link of the
  branch's current sandbox record and whether the link is online, or null
  when the record has no link. After a `connect-link` notice, the panel reads
  again the branch whose `sandbox.link.id` is the notice's `id`, and each
  branch whose `sandbox.link` is null. Reason: `connected-machines.md` leaves
  the read after a `connect-link` notice to the agents panel, and the link ID
  lets the panel find the branch of a notice. Not chosen: an `agent-branch`
  notice from each write of a link, because that page asks the panel to name
  the read that follows a `connect-link` notice.
- The test of a replica restart runs two replicas of the link listener on one
  database, with a runner on the machine's side that keeps the outbox rules of
  the runner protocol. Reason: the requirement is the API's side of the
  outbox, and the real runner with Claude would test outside code.
- The dependency record of the new direct use, after review finding 2415 A:
  - **Dependency:** `runner-receiver` of `Firna-AI/agent-runner` at the
    workspace pin `ee58a2d`, now also a direct dependency of `mkc-api`.
  - **Need:** `mkc-api` accepts the runner on each runner channel and sends
    its commands with the receiver's `Receiver` and `CommandSender`.
  - **Candidates:** the workspace pin, chosen; a re-export from
    `mkc-store-pg`, left out, because it hides a real dependency of four
    `mkc-api` files.
  - **Signals:** the shared runner repository of decision 8 A, at the pin of
    the other runner crates.
  - **Brings:** no package. The build of `mkc-api` holds the same 381
    packages before and after, because `mkc-store-pg` already built the
    crate; the lock gains one dependency line.
  - **Artifact needs:** none: no build script and no native library.
  - **Licence:** MIT, as decision 8 A chose. **Consumers inherit:** none;
    `mkc-catalogue-server`, which builds `mkc-api`, builds the same packages.
    Corrected on 2026-12-11 after review finding 3656: `mkc-catalogue-server`
    has `mkc-api` only as a test dependency, and it builds `runner-receiver`
    through `mkc-store-pg`, as the record of that crate under "The shared
    runner" says.

My calls of 2026-12-09 from review round 1 of Milestone 10. They replace parts
of the calls above, which stay as the record:

- The replica that holds the link sends the waiting commands of a sandbox in
  three lanes: the note lane for `notice`, the stop lane for `stop` and for
  each command that spends no slot of the runner, and the ordinary lane for
  the rest. Each lane sends in queue order, one command at a time, and the
  lanes run at the same time. A `notice` waits until each earlier waiting
  `turn` of its turn has gone out. It replaces "sends each waiting command
  once on a runner channel, in queue order". Reason: the runner protocol
  orders commands only within a thread, lets a Stop pass earlier commands and
  lets ordinary sends go while a note waits for a slot, so one ordered send
  let a waiting note hold back a Stop (finding 2411 B). Not chosen: every
  send at once in queue order (finding 2411 D), because order within a
  thread would then hang on the poll order of the sends.
- Review finding 2410 was removed by its check: `mokly connect` serves one
  socket at a time, and a new exchange follows only a start that stops the
  earlier `mokly connect`, so a superseded runner channel has no live peer.

My calls of 2026-12-09 from review round 2 of Milestone 10. They replace parts
of the calls above, which stay as the record:

- The replica that holds the link sends each `stop`, and each command that
  spends no slot of the runner, on its own, as soon as it reads the row. It
  sends the other commands in two queues for each runner thread, one for
  notes and one for the rest, each in queue order, one command at a time, and
  all queues at the same time. A `notice` still waits until each earlier
  waiting `turn` of its turn has gone out. It replaces the three lanes of
  round 1. Reason: a Stop or a note that waited inside the receiver held back
  the Stops and notes of other sessions of the branch, while the runner
  protocol lets commands of different threads go on their own and lets a Stop
  pass earlier commands (finding 2416 B). Not chosen: one ordinary lane with a
  note queue for each thread (finding 2416 D), because a later wait of one
  thread in the ordinary class would block the other threads again.
- Review finding 2417 was removed by its check: the shared receiver confirms
  an event only after it stores it, its own tests prove that, and the
  receipt rollback test proves Mokly's store half.

**Calls from the turns (Milestone 11)**

My calls of 2026-12-09, under rule 185, because no turn, no send or stop
behaviour and no session event of the agent sessions is on `origin/main`. Cal
can reverse each one. The four TODOs of Milestone 11 that asked to propose a
decision are settled here: calls 15, 16, 17 and 19.

Turn records and messages:

1. Each turn row names the sandbox record that runs it, its model and its
   effort, and a stop cause: `member`, `time-limit`, `minutes` or `credits`.
   The first stop that the starter or Mokly asks sets the cause, and a later
   stop keeps it. Reason: the end of a turn says why it stopped, and a stop
   must reach the runner of the record that runs the turn.
2. Each stored message keeps the model and the effort of the composer, the
   turn that took it, and the time of its drop. A message waits while no turn
   took it and nothing dropped it. Reason: a message sent while the sandbox
   starts joins the first turn later, and a Stop drops the messages that wait.

Start, steer and stop:

3. A message steers the running turn of its session with a `message` command
   while that turn has no stop cause. Else the message starts a turn when the
   branch's sandbox runs and no earlier turn of the session still waits for
   its end from the runner. Else it waits. Reason: the runner refuses a second
   turn of one thread with `thread_busy`, and a Stop drops a message that
   reaches its turn, as agent-runner's turn rules say.
4. A turn starts with every waiting message of its session, oldest first: the
   first in the `turn` command, the rest as `message` commands of the same
   turn, queued in the same transaction. The turn takes the model and the
   effort of its first message. A message that steers keeps the choice of the
   running turn. Reason: the runner takes the choice in the `turn` command,
   and the order of the member's messages stays.
5. A dispatch pass of each API replica starts the turns of waiting messages:
   when a sandbox becomes `running`, when a turn ends, and every 2 seconds. It
   locks the workspace row and the record, as the send route does. Reason: the
   first turn waits for `running`, as the calls of Milestone 9 say, and a pass
   also covers a crash between the record's start and the turn.
6. An earlier turn of the session still waits for its end from the runner
   while a command of that turn waits in the runner command queue. Reason:
   the queue keeps each command of a turn until the runner's end of the turn
   or the end of its record (Milestone 10), so no other record is needed.
7. A sandbox is busy also while a message of its branch waits for a turn. This
   changes the busy rule of the calls of Milestone 9. Reason: the limit of two
   and the idle pause must not pause a sandbox between its start and its first
   turn, because only a message resumes a sandbox.
8. Stop queues a `stop` for the running turn and sets the cause `member` when
   the turn has none. Stop also drops the waiting messages of the session. The
   `stop` event is stored only when the Stop stopped a turn or dropped a
   message. Reason: work that a Stop ended must not run later, as the runner's
   turn rules say.
9. The command IDs are `turn-{turnId}`, `message-{messageId}-{turnId}` and
   `stop-{turnId}`. Reason: the runner ignores a repeated command ID in one
   process, so a message that waits again gets a new ID with its next turn.
10. When the runner answers a `message` with the warning `turn_not_running`,
    the message waits again, and the next turn takes it. Reason: a message can
    reach the runner just after the end of its turn, as agent-runner's
    steering rules say.
11. Every `turn` command carries the base instructions. The runner keeps those
    of the first turn of each thread and ignores the later ones. Reason: a new
    sandbox after a loss has a new runner, whose first turn of the session must
    give the instructions again.
12. The base instructions are a fixed text. They say that Claude works in a
    Mokly branch sandbox, that the member sees the screens of the checkout live
    while Claude edits them, and that Claude checks each changed entry with the
    Mokly MCP server before it ends its turn. They say nothing about commits,
    pushes or pull requests (decision 174 C), and they hold no member data.
13. The start bodies and the send body take the composer's choice as optional
    `model` and `effort`. `model` is `opus`, `sonnet` or `haiku`, the model
    aliases of Claude Code at the runner's pin. `effort` is `low`, `medium`,
    `high`, `xhigh` or `max`. An absent value is `opus` or `high`, because the
    composer offers Opus at High first. Fast mode stays off. Reason: the runner
    gives the model name to Claude Code as it is, and an alias names the newest
    model of its tier that the pinned Claude Code knows. Left out: the effort
    `none`, which leaves the effort to Claude Code, and `ultra`, which turns on
    a Claude Code mode that the composer does not offer.
14. The commit author of a turn comes from the starter's GitHub identity, by
    the rule of the calls of Milestone 32. A starter without a GitHub identity
    gets no commit author, and Git uses its own settings.

Logins and refusals:

15. After the starter check, the send route checks the role that a start
    needs (`permission-denied`), the Free rule (`plan-required`), the pool
    (`agent-minutes-spent`), the login of a message that starts a turn
    (`agent-login-required`), and then the limit of two. Stop checks only the
    starter. Reason: a message spends sandbox time and model use as a start
    does, so a starter whose role fell to reviewer, or a project that became
    private on a Free workspace, runs no new turn, as a start of theirs would
    get. A Stop spends nothing and only ends work. A turn that already runs
    goes on until it ends. This settles the TODO that asked the question.
16. A message that starts a turn, the first message of a start included, picks
    its login by decision 14 A at its send. When the order gives Mokly credits
    and the deployment holds no Mokly key, or the payer has no Mokly credits,
    the message gets the new reason `agent-login-required`,
    `failed-precondition` 400, with `{plan, creditsSpent, resetsAt}`.
    `creditsSpent` is true when the deployment serves Mokly credits and the
    payer's are spent. `resetsAt` is the renewal of the Team period when the
    Team credits are spent, and null otherwise. A message that steers a
    running turn picks no login. Reason: a code of its own, as the minutes
    refusal has, whose data gives the facts of the no-login notice: the used
    trial credit on Free, and the overage limit until the renewal on Team. Not
    chosen: `permission-denied`, because the member can act; `plan-required`,
    because the app reads it as the Team card; no refusal and a failed turn,
    because the turn would start a sandbox that no login can use. This settles
    the TODO that asked for the reason code.
17. The minutes refusal comes before the login refusal (decision 501 E), also
    in both starts.
18. The dispatch pass picks the login again when the turn starts. When no
    login can run then, because the deployment holds no Mokly key, the pass
    stores a `turn` event and a `turn-end` event with the state `failed` and
    the error code `login-required`, with no turn row, and the waiting messages
    belong to that turn. A turn on spent credits starts, and the credits stop
    below ends it. Reason: only a login removed in the seconds between a send
    and the sandbox's start meets this, and the next message gets the refusal.
19. A Claude subscription at its usage limit is not a refused login. The
    provider's 429 is not a refusal that lasts until the owner acts, so the
    gateway reports no refusal, and Mokly marks nothing. The turn ends as
    Claude Code ends it. The log shows Claude's reply, or the failed turn with
    the runner's error, and the next turn picks the same subscription. Reason:
    decision 14 A keeps a member's own login first, so Mokly pays for no model
    use while the member has a login, and decision 403 C marks only a refusal
    that lasts until the owner acts. Not chosen: a skip of the subscription
    until its reset, because it needs a new refusal class in agent-runner and
    moves the member's turns to the workspace login or Mokly credits; a line
    over the composer, because the pinned gateway reports no usage limit. This
    settles the TODO that asked the question.

Receipts to session events:

20. A projector in each API replica turns each stored receipt into session
    events, in the order of the receipts of each runner, with a cursor for each
    runner. It runs when a receipt of its replica commits and every 5 seconds,
    and a row lock with `SKIP LOCKED` on the cursor keeps two replicas off one
    runner. Reason: the receipt history is the receiver's durable source for
    the backend, a projection failure then stops neither the runner nor its
    confirms, and a crash after a receipt's commit loses no event.
21. Each receipt gets a number from an identity column. The runner store writes
    the receipts of one runner under its state row lock, so the number orders
    them as they commit.
22. The new session event kinds are `turn`, `text`, `reply`, `tool`,
    `subagent` and `turn-end`:
    - `turn`: a turn started, with `turnId`, `model`, `effort` and the
      `messageIds` of the messages that started it. The API stores it when it
      queues the `turn` command.
    - `text`: a part of a reply as it streams, with `turnId`, `thread`,
      `messageId` and `text`.
    - `reply`: a whole reply, with `turnId`, `thread`, `messageId`, `text` and
      `answers`, the member messages that it answers.
    - `tool`: a step, with `turnId`, `thread` and `tool`: `id`, `name`,
      `kind`, `target` and `state`.
    - `subagent`: a subagent started, with `turnId`, `thread`, `parentThread`
      and `description`.
    - `turn-end`: a turn ended, with `turnId`, `thread`, `state` (`finished`,
      `stopped` or `failed`), `cause`, `durationMs`, `files`,
      `omittedFileCount`, `filesUnavailable`, `error` and `endReason`.
      `cause` is the stop cause, `sandbox` for a turn whose record ended, or
      null.
    - `thread` is null for the session's own thread and names the child
      thread of a subagent. The events keep no tool detail and no thinking.
      Reason: the panel shows each step by its kind and its target, the reply
      as it streams, and the end with its time and its files. The receipts
      keep the rest.
23. Consecutive `assistant.delta` events of one reply in one projector batch
    become one `text` event, and consecutive updates of one tool one `tool`
    event. A batch starts about 200 milliseconds after its wake. Reason: Claude
    Code sends a delta for every few tokens, and one event for each delta
    would write hundreds of events and notices for each reply.
24. The projector maps each child thread to its session at `thread.started`,
    by its parent thread. An event of a thread that maps to no session of the
    record's branch is dropped with a warning. Reason: a subagent shows as a
    read-only child thread under its session, and the runner of one sandbox
    must never write to the sessions of another branch.
25. At the receipt that the receiver names as the first end of a turn, the
    projector records the end of the turn row and stores the `turn-end` event
    in one transaction. A refused end gets the state `failed` with the error
    code `end-refused`. Reason: the gateway refuses the requests of an ended
    turn, and the log ends the turn once.
26. The API ends a turn itself, with the same event, when its runner cannot
    report the end: when its record ends, with the cause `sandbox`; when the
    sandbox time of its workspace ends, with `minutes`; and when its token
    expired with no end, with `time-limit` unless it has a cause. A later end
    from the runner then changes nothing. Reason: the log and the composer must
    not show a running turn in a paused or lost sandbox.
27. A projector batch locks the turn rows that it ends, then the session rows
    that it writes, each in ID order, before it changes them. Every new turn
    write takes turn rows after the waiting commands and before the session
    rows, and message rows after the session rows. Reason: the lock order of
    the sandbox transactions then covers the turn writes too.

Stops by Mokly:

28. A pass each minute sets `time-limit` and queues a `stop` for each turn that
    started 2 hours ago or more and has no stop cause (decision 42 B). The stop
    waits while the link is down, and the expiry of the turn token ends the
    model requests of the turn.
29. When the gateway's start hook refuses a request of a turn on Mokly credits
    because the credits are spent, the API sets `credits` and queues a `stop`
    for the turn. A refusal for another cause, such as a body whose cost has no
    bound, stops nothing. Reason: the start hook of Milestone 46 is the one
    place that learns at a request that the credits are spent.
30. In the transaction of the meter that pauses the sandboxes of a workspace
    with no sandbox time, the API sets `minutes`, queues a `stop` and ends
    each running turn of those sandboxes, and drops the waiting messages of
    their sessions. Reason: decision 501 E stops each running turn, the pause
    stops the runner, and the queued stop ends the turn on the runner when the
    sandbox resumes.
31. In the transaction that ends a record, the API ends each running turn of
    the record with the cause `sandbox`, before the `sandbox` event, and drops
    the waiting messages of the branch's sessions. Reason: the runner is gone,
    and the next message starts a new sandbox with only that message (decision
    151 A).

File reports:

32. A turn's changed files come with its `turn-end` event, from the runner's
    `turn.completed`. The branch read gives `commits`, the `unpushedCommits` of
    the newest changes report of the branch's current sandbox. The checkout
    sets the start branch as the base of the agent branch, as
    `branch.{name}.gh-merge-base`, and keeps no remote branch other than the
    start branch, so the count is the branch's commits that its start branch
    lacks. A restart clones the start branch and fetches the agent branch into
    its local branch. Mokly stores no tree report and no changed-file list of
    the branch. Reason: the runner counts the commits that no remote branch
    holds only when a base is set, and a push from such a checkout makes no
    remote branch of the agent branch (checked with Git on 2026-12-09). The
    panel shows only the turn's files and the count. Accepted cost: a fetch of
    the agent branch into a remote branch lowers the count until the next
    sandbox, and a restart whose start branch is gone counts only the commits
    since the restart.
33. The diffs of the changed files move to Milestone 50. Reason: a diff is a
    request and an answer through the link to the replica that holds it, on
    the internal route that Milestone 12 changes at the same time, and the
    runner gives a diff only as a reply, never as a receipt. The task of
    Milestone 11 asked to keep to the turn path.

The session read and the deployment:

34. The session read gives `activity`: `idle`, `waiting`, `running` or
    `stopping`. A new event of the session comes with each change of it, except
    a message that waits again after `turn_not_running`, which the next turn's
    event follows. Reason: the composer shows Stop and "Steer Claude while it
    works" from one read.
35. Both starts and the send route also need the key ring of
    `MKC_SECRET_KEYS`, and `branchSandboxes` is true only with it. Reason:
    without the key ring no runner channel opens and no turn token is signed,
    so a start would make a branch whose turns never run.

From the docs of the turns, the same day:

36. A turn that ends with a stop cause shows the line of that cause, also when
    its state is `failed`. "Claude couldn’t finish this turn" shows only for a
    failed turn with no cause. Reason: a stop by the member or by Mokly can end
    the agent with a failure, and the line must say why the turn stopped.
37. `commits` is 0 until the first changes report of the branch's sandbox, so
    the branch line says "No commits yet". Reason: a new branch has no commit
    of its own, and a restart's first report comes within seconds.

From the report of work item A of Milestone 11, the same day:

38. At the first end of a turn from the runner, each message of the turn that
    the end does not name in its `userMessageIds` waits again when the state is
    `finished`, and is dropped when the state is `stopped` or `failed`. Reason:
    the transaction that stores the end deletes the turn's waiting commands,
    also a steer that the replica had not sent yet, and the runner then sends
    no `turn_not_running` for it. A stopped turn drops its waiting messages, as
    the runner does. A failed turn does not run its messages again, so that a
    failure cannot start itself again in a loop.
39. The migration of the turns drops each message that it finds, because no
    turn ran a message before it. Reason: the next start of a sandbox must not
    run the old messages of a preview database. This replaces the first
    migration of work item A, which kept the messages after the last Stop
    waiting. The migration is on this branch only.
40. A steer that the API queues between the runner's end of its turn and the
    projection of that end stays in the queue, because the end's delete came
    first. So the projector deletes the waiting commands of the turn again in
    the transaction of the end, and deletes the row of a `message` that the
    runner answered with `turn_not_running`. Call 6 then looks for a waiting
    `turn` command of an earlier turn only. Reason: a leftover `message` row of
    an ended turn would hold every later turn of its session until the sandbox
    ends, and the runner would answer it again on each new channel.
41. The `cause` of every `turn-end` event is the turn's first stop cause when
    it has one, also when the API ends the turn. Only a turn with no stop cause
    gets the cause of the API's own end: `sandbox`, `minutes` or `time-limit`.
    Reason: call 1 keeps the first stop cause, and a member who pressed Stop
    just before the sandbox ended reads "You stopped this turn.".
42. The migration of the receipt numbers starts the cursor of each runner at
    its newest stored receipt, so the projector projects only the receipts that
    commit after the migration. The receipts stored before it stay, and no
    projection reads them. Reason: the receipts of several streams of one
    runner carry no order of their commits, so a replay could reorder session
    events and set a stale commit count, and no environment ran a turn before
    this milestone. Not chosen: a replay in event number order within each
    stream, and a replay only for runners with one stream. Work item B asked
    this on 2026-12-09; rule 185 makes it a design call, because no receipt
    projection is on `origin/main`.
43. When the API ends a turn at spent minutes or at the expiry of its token,
    the turn's waiting commands stay in the queue, with its `stop`. Reason:
    the waiting `turn` command is what call 6 reads as a turn that the runner
    has not ended, so the next turn of the session starts only after the
    runner's end, with no `thread_busy`. A `turn` that the runner gets again
    after the `stop` starts nothing, by the runner's turn records, and the
    gateway refuses each request of an ended turn. Only the end of a record
    deletes its commands, because its runner is gone.

From review round 1 of Milestone 11, on 2026-12-10. They replace parts of
the calls above, which stay as the record:

44. Every end by Mokly goes through one finalizer, in the transaction of the
    meter, of the end of a record or of the expiry pass: it locks the runner
    state rows of the records, queues the runner's `stop` for each open turn
    of a record that has not ended, projects every stored receipt of those
    runners inside a savepoint, and only then ends each turn that is still
    open, with the first stop cause, and settles its messages. A failed
    catch-up rolls back to the savepoint with a warning, and the end goes on.
    It replaces the ends of calls 26, 30 and 31 and the expiry end of call 28,
    which wrote the end at once. Reason: findings 2500 and 2503. A reply or a
    runner end that Mokly had stored but not projected was lost behind the
    end, and an end at expiry sent the runner no `stop`.
45. One store operation settles a message that a turn took but did not run:
    it waits again only when the turn has no stop cause, its record has not
    ended, and the runner finished the turn or refused the message as too
    late; else it is dropped. It replaces the rule of call 38 and the wait of
    call 10. Reason: finding 2501. A message sent before a Stop could run
    after it, when the runner's end of the turn came before the Stop.
46. The child threads of a runner are keyed by a SHA-256 digest over the
    runner, stream and thread IDs, each with its length, and keep their IDs
    as bytes. It replaces the storage of call 24. Reason: finding 2502. An
    accepted ID with a NUL, or one too long for an index key, stopped the
    projection of its runner for good.
47. A stop cause that Mokly sets, a waiting message that is dropped, and a
    message that waits again each send the session's `agent-session` notice
    from a database trigger, and a turn with no end after its token expired
    reads `stopping`. It replaces the rule of call 34 that each change of
    `activity` comes with a new event. Reason: finding 2504. The stops at
    the cap and at spent credits changed `activity` with no event or notice.
48. The pinned runner counts the commits that no remote branch holds whenever
    `HEAD` has a commit, not only when a base is set, as the check of finding
    2506 found. The base of call 32 stays, because `gh pr create` takes it as
    its default base. This corrects the reason of call 32.
49. The session read's `activity` changes only when a write commits. A turn
    with no end reads `running`, or `stopping` with a stop cause, also after
    its token expired, until the expiry pass writes its end and queues its
    `stop`, within a minute. It replaces the expiry part of call 47, and the
    read no longer looks at the token's expiry. Reason: each change of
    `activity` comes with an event or a notice, and a change on the clock has
    neither. The fix round of finding 2504 asked this on 2026-12-10; rule 185
    makes it a design call.

From review round 2 of Milestone 11, on 2026-12-10:

50. Each path of a turn's changed files is the runner's display copy when
    the runner gives one, and the real path otherwise, through one function
    that the diff read of Milestone 50 also uses for `path` and
    `baseBranch`. The receipts keep the real paths for file commands.
    Reason: finding 2507. The runner masks a secret in a path only in its
    display copy, and the log gave the real paths to every reader of the
    session.
51. Every start of a turn takes an admission that only the shared check of
    the starter's current role and of the Free rule makes: the message
    route, the session start on a running sandbox, and the dispatch pass.
    When the dispatch pass cannot make it, because the starter's role fell
    below member, the starter left the workspace or the grant, or a Free
    workspace's project became private, it stores a `turn` event and a
    failed `turn-end` with the code `permission-denied` or `plan-required`
    and no turn row, as call 18 does, and the waiting messages belong to
    that turn. It extends call 15 to the dispatch pass. Reason: in finding
    2508, a message that waited could start a turn after its starter lost
    the rights that call 15 checks at the send.
52. A message steers a running turn only while the turn's token has not
    expired. Else it waits, and the next turn takes it after the end of the
    expired turn. It narrows call 3. Reason: a turn whose token expired
    cannot reach the model, so a message that steered it would not run. The
    check of finding 2509 found that the turns page said otherwise; rule 185
    makes it a design call.

**Calls from the session screens (Milestone 12)**

My calls of 2026-12-10, under rule 185 and inside decisions 2 F and 200 F.
No part of the session host, the agent branch read or the `live` prop is on
`origin/main`. The viewer types are additive after the 2642 A correction
below. Cal can reverse each call.
`plans/desktop-local-mode.md` is on no branch that this plan merges, so the
calls take the design of its Milestone 5 from decision 200 F and the protocol
pages.

- The session host is the catalogue server, on the host
  `s-{agent branch ID}.{catalogue domain}`: one host for each agent branch.
  Reason: the wildcard host rule of the catalogue domain sends every such host
  to the catalogue server, and the network policy already admits it to the
  internal screen port. One host for each branch, not for each sandbox or
  link, so the app keeps one origin while the sandbox pauses, resumes or
  starts again.
- For each request, the catalogue server reads the branch's unpaused sandbox,
  its current link and the replica that holds that link from
  Postgres, and sends the request to the internal screen route of that
  replica. The new service crate `mkc-session-host` holds the screen access
  service and the client of the internal screen route with its allow-list
  request, which move out of `mkc-api`. Reason: both binaries use them, and the
  allow list of `connected-machines.md` must have one copy.
- A screen grant gives the cookie, as a private catalogue does.
  `POST /v1/projects/{projectId}/agent-branches/{branchId}/screen-grants` needs
  a signed-in reader, CSRF, an empty body, member access and the branch, else
  `not-found`, and answers 201 with `grant`, `exchangeUrl` and `screensUrl`, the
  root of the session host. A grant is 256 random bits for one use within 60
  seconds, and the new table `screen_grants` keeps its SHA-256, the branch and
  the user. The app posts it to `/_access` on the session host, which answers
  204 with `__Host-mkc_screens={capability}; Path=/; Secure; HttpOnly;
SameSite=None; Partitioned; Max-Age=300`. The HMAC capability binds the
  branch, the user and the expiry under its own prefix, with the catalogue
  signing key, so a catalogue cookie never passes as a screen cookie and the
  reverse. Every request checks the MAC, the branch, the time and member
  access again. Reason: decision 2 F chose a partitioned cookie from a grant
  exchange, and the private catalogue rule already solved the rest.
- A request without a valid cookie gets 401 and the clearing cookie, so the
  app starts the exchange. An unknown branch gets 404. A branch whose sandbox
  has no online link gets 503 `unavailable`. Reason: the answers of a private
  catalogue, and a paused sandbox is not a refusal.
- The session host takes GET and HEAD except at `/_access`. It takes POST for
  grant exchange and for the render route, with the latter limited to 64 KiB.
  Its CORS layer answers each preflight with credentials for admitted origins and
  admits `Content-Type` and `X-Mokly-Render-Token`. No preflight reaches the
  sandbox. Publication hosts keep their exact headers. Reason: the render call
  needs the token field, and a reader's preflight carries no cookie.
- The session host gives back serve's status, its body and only these fields
  of serve: `Content-Type`, `Content-Encoding`, `Content-Length`, `ETag`,
  `Last-Modified`, `Retry-After`, and same-origin `Location` URLs. It adds
  the catalogue CSP, `nosniff`, the referrer and permissions
  policies, `Vary` and `Cache-Control: no-store`. Reason: the CLI of the
  checkout can serve, so serve's answer is user content. An allow list keeps
  every cookie, CORS grant and cache rule of serve out of the browser, as the
  request allow list keeps the reader's fields out of the sandbox, and
  `no-store` keeps private screens out of each shared cache.
- The catalogue's backend of the stable environments keeps a request open for
  up to 3,600 seconds, as the API's streaming backends do. Reason: serve's event
  stream stays open, and the load balancer's 30 seconds would end it twice a
  minute.
- Replaced on 2026-12-10, the same day: only the exact path `/mokly-viewer/events` of
  the catalogue domain gets the 3,600 seconds, through a Service of its own in
  the stable environments and an Ingress without buffering in PR previews.
  Other paths keep 30 seconds in stable environments and the main preview
  Ingress's 300-second read limit in PR previews. Reason: a longer limit for
  the whole backend changes what every publication host does, and a
  publication answers that path with 404 at once, so the narrow route changes
  nothing that `main` ships.
- Review round 1, 2600 C. Resolve redirects against the validated session
  request URL and serialize same-origin results as absolute URLs. This gives
  the host and browser the same interpretation.
- Review round 1, 2602 B and 2607 B. Admit session requests before routing and
  CORS. Refuse service worker scripts because one origin serves all sandboxes
  and revisions of the branch.
- Review round 1, 2604 C. Check screen grant expiry with the database clock
  after the delete acquires the row lock. A connection wait or retry cannot
  extend a grant.
- Review round 2, 2613 E, on 2026-12-10. The migration creates an API-owned
  function that consumes one screen grant. The catalogue role calls it.
  The normal migration already runs on every stable upgrade. A separate
  permission job could fail and hold each stable release. The function
  needs no operator grant and checks the live deadline after the delete
  locks the row.
- The dependency record for Milestone 12, updated on 2026-12-10 for 2609 B
  and 2616 B:
  - **Dependency:** `mkc-api` and `mkc-catalogue-server` depend on the
    workspace crate `mkc-session-host`. That crate reuses `hex` 0.4.3 for the
    cookie signing key and signatures and `http` 1.5.0 for HTTP types. It takes
    the `client-legacy` feature of `hyper-util` 0.1.21 from `mkc-api`. The
    catalogue server moves `tower` 0.5.3 with `util` and `http-body-util`
    0.1.5 from test to normal dependencies. It uses `http-body` 1.1.0
    directly in tests.
  - **Need:** Put screen access, the replica client and its request filter
    in one crate for both binaries. The catalogue router uses Tower's
    `oneshot` to dispatch to the selected host router. Its tests make
    streaming frames with `http-body`. The replica client and
    `HostLink::screen` use compatible boxed bodies from `http-body-util`.
  - **Candidates:** Importing the body aliases from `mokly-link` would
    bring the link build into the catalogue server. A separate crate for
    the aliases would add another crate for two types. The existing body
    utility supplies both types.
  - **Signals:** None. The Rust dependencies use existing locked external
    releases.
  - **Brings:** Measured with `crate-growth.sh f83fcdcda`. The catalogue
    build grows from 323 to 324 packages and the API from 381 to 382.
    The sole addition in both is `mkc-session-host`. Its 86-package graph
    includes 85 packages that both builds already had. The normal-only
    counts move from 313 to 314 and from 370 to 371, respectively. The
    existing packages keep their features. The build gains no native library.
  - **Artifact needs:** None.
  - **Licence:** `mkc-session-host` is AGPL-3.0-only. The existing external
    crates in this record use MIT or offer MIT as a choice. There is no new
    notice.
  - **Consumers inherit:** The API still enables the Hyper client through
    `mkc-session-host`. No build gains a feature or raises its toolchain floor.
- The viewer gains `credentials` and `live`. `credentials` is `"omit"`, the
  default, or `"include"`. An embedded viewer sends every read of its artifact
  origin with it: the index URL, detail URLs, the deployment file, comparisons,
  removed previews, and the live routes. `serveLiveSource({ origin })` makes
  the `live` value of a serve on another origin. `live` needs a URL `index` on
  that origin. Reason: decision 2 F names one documented credential option for
  the package's reads, and one option keeps the reads of one origin under one
  policy. The standalone shell keeps `same-origin`. Replaced on 2026-12-10
  for the `credentials` option and the app's live detail source.
- Review round 1, 2660 E with F and 2663 B, on 2026-12-10. The stage obtains
  and exchanges a screen grant. It confirms the cookie with a credentialed
  index read before it mounts the viewer. A 401 on confirmation shows the
  blocked state. The stage passes the index URL, `serveLiveSource({ origin })`,
  the origin's frame adapter and the host transport. The viewer reads live
  details itself. It resolves removed details against the comparison generation
  of the index that checks them. Replaced on 2026-12-10 for the confirmation
  method by 2679 A.
- Review round 2, 2642 A, on 2026-12-10. Keep the existing publication
  props and transport types. Add `MoklyLiveViewerProps`, `ViewerLiveRead`
  and `ViewerLiveTransport` for a live source. The `MoklyViewer` overloads
  accept live props, either source, then publication props. This lets a host
  spread data from either source, and keeps the props inferred by
  `ComponentProps<typeof MoklyViewer>` compatible with publication hosts.
  The app uses the live types for its live mount and the shared transport factory.
- The live transport uses the private publication transport code. It includes
  the screen cookie and carries the request method, headers and body. A 401
  renews the cookie and repeats the request once. Concurrent reads share an
  exchange in flight. Private publications keep their existing transport.
- With `live`, the embedded viewer follows serve as the standalone shell does:
  it reads the live descriptor, follows the event stream, adopts each
  revision in place, edits props through the render route and asks serve for
  comparisons. The event stream opens again after it closes, 1 second later
  and then twice as late each time, up to 30 seconds. A message of another
  `deploymentId` makes the viewer read the index again and mount the new
  catalogue, as the standalone shell's full page load does. Reason: a host
  cannot replace a URL `index` that keeps its address, and the load balancer,
  a serve restart or a renewed cookie can each end the stream.
- The branch read's `sandbox.link` gains `serve`: `starting`, `ready`,
  `stopped`, or null before the first serve line. Reason: the stage shows the
  live screens once serve is ready, and a `connect-link` notice already
  follows each change of the serve state.
- The app reads the agent branch of a branch address through the session list
  of the branch's name and the branch read, and it reads again on the
  branch's `agent-branch` notice and on the `connect-link` notices that
  `agent-sessions.md` names. The address of an agent branch stays on the
  branch, rather than a redirect to a publication. The stage shows the live
  screens while the sandbox starts or runs, its link is online and serve is
  ready. Otherwise it shows the newest ready publication of the agent branch,
  else of its start branch, else the card of a branch with nothing published.
  Reason: decision 180 and `viewer-chrome-agent.md`, and Milestone 13 then adds
  its container to the same reads. Replaced on 2026-12-10 for branch
  discovery and alias resolution by 2673 A with E and 2677 C. Replaced on
  2026-12-10 for the link of a `running` sandbox that is not online by call
  2760 of Milestone 13: the stage then keeps what it shows.
- Review round 2, 2673 A with E and 2677 C, on 2026-12-10. Start the session
  lookup and the ordinary branch read together. A session list that fails or
  names no agent branch uses ordinary alias resolution. Member access lets
  the list identify an agent branch. Once the list names one, the alias
  stays on the branch and keeps any error from its branch read.
- Replaced on 2026-12-11 by the review of Milestone 22, findings 3601, 3850,
  3901 and 3903: the session lookup starts only after a configuration
  answer with `branchSandboxes: true`, and a branch address waits while that
  answer is pending. Where the answer is off or failed, a branch address
  makes only the ordinary branch read. Reason: with agents off, ordinary
  navigation depends on no agent read. "Calls from the review of Milestone
  22" holds the call.
- While the visible stage is off live screens, read both publication
  candidates every 60 seconds. On a poll, notice, or resync, keep the shown
  publication and offer View latest at the branch address. Switch as soon as a
  card gains a ready publication or live screens start or stop. Reason: keep
  the reader's place as `viewer-address-state.md` says. Replaced on
  2026-12-10 for the poll condition by 2674 A. Replaced on 2026-12-10 for
  live screens that stop while the link of a `running` sandbox is not
  online by call 2760 of Milestone 13.
- Review round 2, 2674 A, on 2026-12-10. Read the branch every 60 seconds
  while the tab is visible and either the notice socket is down or live
  screens are absent. A successful read can release the reconnect guard.
- Review round 2, 2676 A, on 2026-12-10. A mounted app screen test presses
  View latest. It checks that the new publication opens at the branch
  address and keeps the selection.
- Keep the last good stage and the notice subscription after a failed
  background read. Retry on a capped backoff while the tab is visible. Use the
  error card for a failed first read. Reason: the next successful read can
  restore updates without losing the reader's place.
- With neither publication candidate ready, use the agent branch's Viewer
  builds order. Resolve again on the branch when its build publishes. Reason:
  an unpublished agent branch shows the same build state as a branch alias.
- While the live screens show, the app renews the screen cookie every 4
  minutes, and it mounts the viewer again after the viewer reports a
  `catalogue` error. Reason: the cookie lives 5 minutes, and the event stream
  keeps no credential of its own. Replaced on 2026-12-10 by 2660 E with F.
- While the live screens show, the app renews the screen cookie every four
  minutes and when the page becomes visible again. These renewals share an
  exchange in flight with transport reads. A `catalogue` error keeps the
  package's unavailable state and Try again. The viewer reloads a replacement
  Serve deployment with the same selection. Replaced on 2026-12-10 for
  renewal timing and refusal by 2672 D with 2675 E.
- Review round 2, 2672 D with 2675 E, on 2026-12-10. Schedule a renewal for
  four minutes after the last exchange. Skip it while the page is hidden.
  The live transport waits for visibility after a 401 and uses the visit's
  abort signal. When the reader returns, renew a due cookie or wait for the
  remaining interval. Visibility gating keeps hidden tabs from extending
  sign-in. Keep the viewer mounted when a renewal fails. Retry while visible
  after one second and double the delay up to 60 seconds. A success resets
  the delay. A retryable access failure before mounting shows “Live screens
  couldn’t open” and “Try again”.
- Review round 2, 2678 C, on 2026-12-10. Keep offline links with a null Serve
  state in busy-branch details. Drop the reason's data if a link has a
  missing or unknown Serve state.
- Review round 2, 2679 A, on 2026-12-10. Confirm the screen cookie with a
  credentialed HEAD of the index so the app uses only the status. Cancel the
  response body when a grant exchange fails.
- Milestone 12 builds the stage's source. Milestone 13 draws the dimmed start
  branch screens with their note, the Live tag and the pill's states. Reason:
  those are screens of the agents panel drawings, and Milestone 12 has no
  `ui` tag.
- Private publications keep their reads in this milestone. Reason: the
  follow-up item `private-catalogues-lose-changes-and-blocked-cookie-access.md`
  owns that change, and the transport now gives its option B.

**Calls from the agents panel (Milestone 13)**

My calls of 2026-12-09, under rule 185, numbered for Cal from 2700. Cal can
reverse each one. None of this is on `origin/main`.

- 2701: the Agent tab's parts live in `@mokly/ui`: the tab's column, the
  session tab row, the branch line, the log with its turns, changed files and
  diff, the start steps, the composer's frame, and the frames of the notices
  and of the lines over the composer. Each part takes every word and every
  glyph as a prop. A control that the drawings draw with a registered
  component, such as a button, the message field or the write-failure
  fragment, comes in as a slot, so the app passes its own `Action`, Firna
  field and `WriteFailure`, and the drawings pass the registered ones. The
  parts draw the elements that have no registered control themselves: a
  session's tab, a turn's fold, a file's chip and the diff, with props in,
  callbacks out and a static depiction for the drawings. Reason: `AGENTS.md`
  keeps every element and every stylesheet of the shell in `@mokly/ui`, and
  the app's writes, busy words and refusals follow the app's own controls and
  checks. Left out: parts in the app with Folio sheets, because the plan and
  the brief put them in `@mokly/ui`. Parts that draw their own buttons, because
  the app's write rules and the parity checks read the app's controls.
- 2702: the drawings draw the Agent tab from the same `@mokly/ui` parts, as
  they draw the rest of the right panel, and the drawing sheets of those parts
  go. Reason: one source of markup and style keeps the drawings and the app
  aligned.
- 2703: the New branch dialog stays an app panel, as the switcher and History
  are, and its sheet joins the Folio sheets that the app loads. It composes
  the package's composer frame for its field and foot. Reason: the dialog is
  cloud chrome over the viewer, not a part of the shell.
- 2704: while the viewer shows an agent branch in a visible tab, the app
  follows the branch read for the pill and the tab. While the Agent tab shows
  a session, it also follows the session list and that session's events. It
  reads them on each `agent-branch`, `agent-session` and `agent-event` notice
  of the branch, and on each resync. It also polls every 30 seconds with an
  open live socket and every three seconds without one. A hidden tab pauses
  the reads, and the app reads at once when the tab shows again. Reason: the
  build card's poll rule, which `live-channel.md` asks each kind to give.
  Replaced on 2026-12-10 for the pill by call 2761: the pill takes the
  stage's read, and this follow serves the Agent tab and the reader report.
- 2705: the app reports the reader of the shown agent branch when the branch
  shows and once a minute while it shows, only in a visible tab. A hidden tab
  sends no report, and the app reports at once when the tab shows again.
  Reason: a reader of a hidden tab does not watch the screens, so the sandbox
  can pause 10 minutes after the tab hides.
- 2706: the pill says Starting for a `starting` sandbox, Live for a `running`
  sandbox with an online link, and Paused for a `paused` or `lost` sandbox.
  While the link of a `running` sandbox is offline, the pill says Starting,
  the stage keeps the screens that it shows until the link is back or the
  sandbox is lost, and its tag row drops Live. Reason: the link of a running
  sandbox comes back within about 90 seconds after a deploy or a resume, and
  Starting already means "until serve is ready". A switch to the newest
  publication would flash for each reconnect, and Live would say that the
  screens follow the sandbox while they do not. The stage part waits for the
  live stage of Milestone 12.
- 2707: only a session's starter reads the credit line, as only the starter
  has the composer and the line of a skipped login. The credit line stays
  under a finished turn that ran on Mokly credits, until a turn of the session
  runs on another login. The line of a skipped login stands over the
  composer of each draft too, the draft tab and the draft on a branch that
  Mokly did not make, for its reader. Reason: the lines then do not move the
  composer at each turn, and a draft's first message starts a turn that
  skips the refused login, so Replace helps before the send.
- 2708: the Billing pane's agent pool gets an address: the settings address
  of Billing with the optional key `settingsSection=pool`. The pane then
  scrolls the pool into view and moves the focus to its heading. Other panes
  ignore the key, and every existing address keeps its meaning. An owner's
  Open billing opens that address. Reason: decision 61 B opens Billing at the
  pool, and an optional key changes no shipped address.
- 2709: the bar counts New branch's + in its switch width and its narrowing
  widths only while it draws the +. A reader without the + keeps the widths
  that `origin/main` ships. Reason: no shipped output changes for a reader who
  cannot start a branch.
- 2710: the branch selector needs a route that lists the agent branches of a
  project with their sandboxes, and the credit line needs the credit facts of
  a turn that its starter can read. No route gives either, so Milestones 60
  and 61 add them, and Milestone 62 moves the two TODOs there.
- 2711: when the spent notice and the sign-in notice both apply, the spent
  notice shows. Reason: a sign-in then still cannot start a turn, and the
  no-login notice already yields to the spent notice. This settles the
  follow-up item `agent-notice-order-spent-and-sign-in.md`, which asked for a
  design call of this milestone.
- 2712: the row of the branch line under the start branch keeps one height
  for Open pull request, its working word and the pull request link. A taller
  link's touch area reaches outside the row's box. This applies the follow-up
  item `agent-branch-line-grows-with-pull-request-link.md`.
- 2713: on a phone, the Agent tab's sheet opens at its expanded height only
  while a notice or a refusal takes the place of the reader's own composer,
  or stands around it: the sign-in notice in the reader's own session or
  draft, a spent notice, the no-login notice and the limit refusal. The line
  "{starter} runs this session.", the sign-in notice over it in another
  member's session, the credit line and the line of a skipped login keep the
  compact height, and so do the Team card and "No sessions on this branch".
  Reason: the compact height keeps the stage in view while Claude changes
  the screens, which matters most to a reader who follows another member's
  turn, and a line stops no message of the reader. This applies option B of
  the follow-up item `agent-reader-line-sheet-height.md`, and decision 2700
  F. The drawings derive the height from the kind of what stands under the
  log, and a mockup test reads it, which applies options C and A of the
  follow-up item `agent-sheet-height-rule-untested.md`.
- 2714: the app declares the workspace `@mokly/ui` as a direct dependency,
  because it composes the Agent tab from the package's parts (call 2701).
  The record:
  - **Dependency:** `@mokly/ui` 0.26.0, an npm package of this workspace.
  - **Need:** the Agent tab's parts, which call 2701 puts in the package.
  - **Candidates:** none, because the parts live only there.
  - **Signals:** a package of this repository, at the version that
    `@mokly/viewer` already pins.
  - **Brings:** no new package. `@mokly/viewer` already brings it into the
    app's build, and npm links the one workspace copy.
  - **Artifact needs:** none.
  - **Licence:** MIT, already in the app's build through `@mokly/viewer`.
  - **Consumers inherit:** none.

My calls of 2026-12-09 from the build of Milestone 13, and the calls of its
implementors that set behaviour, under rule 185. Cal can reverse each one.

- 2716: every reader with member access follows the read of the shown agent
  branch where the deployment runs branch sandboxes, also a member without
  the Agent tab, so the pill says Starting, Live or Paused to every reader.
  Reason: the pill says what the stage shows, and the branch read needs only
  member access. Replaced on 2026-12-10 for the pill by call 2761, which
  gives the pill the stage's read. The follow stays for the reader report of
  call 2705.
- 2717: the Agent tab shows the newest session that the reader has not
  hidden. With every tab hidden, a reader who can start gets the draft.
- 2718: a `stop` event draws no line of its own, because the end of the turn
  says who stopped it. Try again under a failed turn sends its message again.
- 2719: while the tab reads the branch, it shows the tab's state part titled
  "Reading the agent branch", and a failed read is an alert with Try again
  and Details. No drawing shows either state yet.
- 2720: the tab follows the branch that the address names, or the branch of
  the publication that it names. A pull request's publication has no Agent
  tab of a branch, and its draft starts from the default branch, unless the
  pull request's head is a branch of the repository.
- 2721: the commit count of the branch line stays empty until the branch
  read gives `commits`, so the line never shows a wrong count.
- 2722: the New branch dialog is not in the address. It belongs to the page
  that opened it, because `viewer-address-state.md` allows only four panel
  values. Back leaves it behind, and its close returns the focus to the +.
- 2723: Create waits for the proposed name and a known start branch, and
  says "Creating…" with "Creating the branch" for a screen reader. A failed
  read of the name shows "new branch" with no name, and the start then sends
  none, so the API makes one.
- 2724: the Start from list reads the first page of start branches, and its
  search reaches the rest. The shown branch leads the list, and during a
  search only when its name holds the text. A branch's time counts whole
  minutes, then hours, then days.
- 2725: the bar draws no + while another panel or the settings dialog is
  open, so the New branch dialog never stands over them. A notice in the
  dialog closes it when it opens Billing or the Agents pane.
- 2726: a start that the limit of two refuses shows its cause by the Write
  failure rule around the dialog's field and foot, with the rows of the
  running branches above, as the Agent tab shows a refused message, and
  `viewer-chrome-agent.md` says so. Reason: the rule reports each refused
  write beside its control, and the dialog's composer is the Agent tab's
  composer. No drawing shows it yet, so Milestone 63 draws it.
- 2728, replacing call 2725 on 2026-12-10: the + stays drawn and inert
  beneath another panel or the settings dialog, as every other trigger of
  the bar does, and the bar keeps its widths there. The New branch dialog
  still never stands over another overlay, because the address panel and
  the settings dialog come first. Share's fill comes from one value that
  says that an overlay is open, the New branch dialog included, and Share is
  secondary while the Agent tab is current, as the drawings draw it. Reason:
  review finding 2738 and its check found that the drawings and
  `viewer-chrome.md` keep every trigger mounted beneath an overlay, and
  call 2725 had no reason that the overlay order does not already give.
- 2727: the waits of the Agent tab and of the New branch dialog have no
  drawing, and the Start from list waits with one text row, not with its
  rows' placeholder form. Implementation found this gap, so the new mockup
  Milestone 63 draws the waits first, and Milestone 64 then gives the app the
  drawn forms, as the `plans` skill asks for a mockup gap.
- 2729, from review finding 2740 on 2026-12-10: during a search, the start
  branches route lists the branch whose name equals the search text directly
  after the default branch, so the first page of a search always holds the
  exact name. Milestone 65 builds it. Until then, the app finds the bar's
  branch with a walk of the search's pages under the reference cap of 20
  pages. Reason: a substring search that 50 newer names match pushes the
  exact name to a later page, which hid the bar's branch from Create and a
  typed name from the Start from list.

My calls of 2026-12-10 from part 2 of Milestone 13, the wiring to the turns
of Milestone 11, under rule 185. Cal can reverse each one.

- 2750: a failed turn offers no Try again after the error codes
  `login-required`, `permission-denied` and `plan-required`, because the same
  message then meets the same refusal. `agent-sessions-turns.md` states it.
- 2751: the model menu names each model by its tier alone: Opus, Sonnet and
  Haiku. Reason: the runner's pin decides which model of the tier runs, and
  no read gives the app a version. "Extra high" names `xhigh` in plain words.
- 2752: the model menu is one menu with two groups, Model and Effort, with the
  choice marked. A pick changes its own part and closes the menu. Reason: 15
  rows of pairs are too long, and five efforts overflow a segmented control
  on a phone.
- 2753: the model menu is a popover above its face on every viewport, as
  Firna's menu draws on the web at every width.
- 2754: the menu's words are declared sentences of the label comparison,
  which reads only buttons, radios and state titles. Widening it would be a
  stricter check, which needs the user.
- 2755: a refused read of the workspace's login counts as no workspace login,
  and a failed read of the reader's own logins shows no line, so a failed
  read never shows a wrong line for a skipped login.
- 2756: the tab reads the logins only while it is current and shows the
  reader's composer, and again when a turn of the reader's own session ends
  failed, when either Agents pane closes, and when the browser tab shows
  again.
- 2757: the no-login notice's line names the renewal day in the reader's time
  zone, as the Team spent notice does.
- 2758: the log trusts the generated event types, as every other read of the
  app does. A kind that this build does not know draws nothing.
- Call 2721 no longer applies: the branch read always gives `commits` since
  Milestone 11.

My calls of 2026-12-10 from part 3 of Milestone 13, the live stage parts on
Milestone 12, under rule 185. Cal can reverse each one.

- 2760: the stage keeps what it shows while the link of a `running` sandbox is
  not online, also with no link. A branch that opens while its link is
  offline shows its newest ready publication. It replaces two calls of
  Milestone 12 for that case. Reason: one rule serves the stage and the pill
  (call 2706).
- 2761: the pill, the tag row's Live and the cover of the start branch's
  screens come from one function of the entry that the stage decision made.
  Reason: the pill cannot then disagree with the stage, the wider fix of
  review finding 2734.
- 2762: the pill says Live for a `starting` sandbox whose serve is ready,
  because the stage then shows the live screens.
- 2763: at the address of an agent branch's publication, the pill says that
  publication's state, because the stage shows that publication.
- 2764: the start branch's screens show dimmed under their note whenever the
  pill says Starting and the stage shows them, not only at the first
  sandbox. Reason: the app cannot tell a first start from a resume, and the
  note stays true.
- 2765: the cover takes no pointer, so the reader still pans and picks the
  dimmed screens.
- 2766: Live reaches the tag row through a new optional `statusEnd` slot of
  `@mokly/viewer`, which `@mokly/ui`'s entry bar and canvas section draw
  after the change status. A host without the slot draws as before, as
  decision 2700 F allowed for the host tab.
- 2767: a start keeps the viewer keys of the old address: the screen, the
  view, the viewport, the scheme, the search and the tags. It drops a
  snapshot, the panel and the settings, because the right panel exists only
  beside an entry.
- 2768: the sheet after a start opens once the package gives its handle,
  because the cloud's stage turned ready before the viewer could open it.
- 2769: a start from the catalogue's home opens no sheet, because the viewer
  draws no right panel without an entry. Replaced on 2026-12-10 by decision
  2790 E: the app keeps its request until the Agent tab's content mounts.
- 2770: the stage's rules live in `agents-stage.css`, which `viewer.css`
  imports, so the app and the drawings share one sheet.
- 2771: the stage shows a failed rebuild. The app reads Serve's build state
  at `/mokly-viewer/build.json` through the live transport, once at mount
  and every 10 seconds while the tab is visible. While the newest rebuild
  failed and no rebuild waits or runs, the tag row says "Build failed" in
  place of Live, and the pill keeps Live, because Serve still serves the
  live screens. Reason: the route of decision 2200 F, a change of the app
  only, and the rule of call 2706 for Live. A drawing comes first. Not
  chosen: the viewer reads the state, Serve sends it on its event stream, or
  `mokly connect` reports it in the branch read, each a larger change of a
  shipped part.

My calls of 2026-12-10 from the review fixes of parts 2 and 3, under rule
number 185. Cal can reverse each one.

- 2772: a refused retry of a failed turn shows at the composer, and the
  composer's Try again then sends the refused message and the ones after it,
  also with an empty field, while the field keeps the reader's own text.
  Reason: the one send reports every refusal at the composer, and a message
  that already went must not go twice.
- 2773: a failed turn's Details shows the error message of its `turn-end`
  event for every code, Mokly's own codes too, because the event gives one
  error with no source.
- 2774: New branch keeps the reader's own Start from pick through Settings,
  not the branch that the reads found, because the pick is the reader's
  choice.
- 2775: the log's Try again does nothing while another send runs, so the
  press never changes the state of the running send.
- 2776: under decision 2790 E, the app drops its request to open the Agent
  tab after a start when the viewer shows another branch before an entry
  shows. Reason: the request exists to show the new branch's first session,
  and an entry of another branch, or a later return, comes after that.

My calls of 2026-12-11 from part 4 of Milestone 13, the drawings of the
failed rebuild's tag, a subagent's thread and the diff's states, under the
rule numbered 185. Cal can reverse each one.

- 2810: "Build failed" uses the frame of Live, in danger ink on its soft tint,
  with no glyph, because every failure uses the danger tone and the change
  status has no glyph.
- 2811: the tag is words only, with no control, no tooltip and no build
  errors. Reason: the reader acts through Claude, whose Mokly MCP server reads
  those errors, and product copy keeps such detail secondary.
- 2812: a subagent's thread stands read-only in its turn's work, under the
  step that started it, where its `subagent` event comes, because the event
  names the parent turn but no step.
- 2813: the thread's line shows the agent glyph, the description or
  "Subagent", and its step count, with no time.
- 2814: the thread is open while it runs and folds when it ends, and the
  reader can open or fold it, as the turn's work does.
- 2815: a turn's line counts only its own steps.
- 2816: a long description wraps, because a phone shows no tooltip.
- 2817: each press that opens a diff reads it again, because the read gives
  the file as it is now.
- 2818: the diff's head counts the lines that it shows, and a diff with no
  lines shows no counts, because later edits can make them differ from the
  chip.
- 2819: the diff's wait says "Reading the diff…" where the counts go, with one
  line as a bar.
- 2820: a binary file, the three results of the runner and a paused or ended
  sandbox each show one quiet line in place of the lines, with no control and
  no Details: "This is a binary file.", "This file is no longer on the
  branch.", "The sandbox couldn’t read this file.", "This diff is too large
  to show.", "The sandbox is paused. The next message resumes it." and "This
  turn’s sandbox has ended, so its diff is no longer available." Reason: each
  states a known state that the same read gives again.
- 2821: `agent-runner-unavailable` and every other failed read of a diff show
  "The diff couldn’t load", with Try again where a retry can pass, as the
  tab's own failed read does.
- 2822: the eight states of the diff make three drawing pages of at most four
  variants each.
- 2823: the step that starts a subagent keeps the runner's words, "Ran Agent",
  because the events give only the tool's kind and name.
- 2824: a file's chip with no added and no removed line shows no counts, so a
  changed binary file does not read as a file with no change. It changes the
  chip's rule of `viewer-chrome-agent.md`, which this branch states.
- 2825: the app imports the build state's types from `@mokly/model` as
  types only; call 2837 declares the package.
- 2826: the stage reads serve's build state at once, every 10 seconds and
  when the browser tab shows again, one read at a time, while the live
  screens show, as the branch poll does.
- 2827: a 404, a failed read and an unreadable state keep Live, also after a
  read that said Build failed, because the tag names a failure only while the
  newest read reports one.
- 2828: a subagent's thread takes its place and its line from its first
  `subagent` event, and a thread with no such event shows nothing.
- 2829: a thread ends at its own end or when the turn or thread that holds it
  ends, and only then its last message becomes its reply.
- 2830: a fold records the reader's choice only when the reader toggles it
  against what its work implies, because the browser also reports a toggle
  when the app opens a fold. It fixes a work that stayed open after its turn
  ended.
- 2831: the diff shows the lines of the patch's hunks with their marks, and
  leaves out the patch header and the "no newline at end of file" note.
  Call 2836 adds the hunk headers.
- 2832: a failed diff read offers no Try again after `not-found` or
  `validation-failed`, and shows Details only when Mokly answered.
- 2833: the chip of a file with no line counts is named by the file name
  alone, so a screen reader does not hear the counts that call 2824 hides.
- 2834: the diff's wait names itself in `file-diff.tsx`, where the parity
  checks read a wait's name.
- 2835: replaced by call 2839.
- 2836: each hunk of a diff after the first starts with its `@@` header as a
  quiet line, so two distant edits do not read as one block. Reason: the
  header gives the line numbers and the function name, as a Git diff does.
  Left out: a gap mark with no line numbers, and a number on each line, for
  which the 412px panel has no room.
- 2837: the app declares the workspace `@mokly/model`, whose generated types
  it imports, with its Release Please entries, as call 2714 does for
  `@mokly/ui`.
- 2838: the drawings name the chip of a file with no line counts by the file
  name alone, as call 2833 does in the app.
- 2839: the diff of a text file with no changed line, such as a mode change or
  an empty new file, shows the quiet line "This change has no lines to show."
  in place of "+0 −0" over an empty body.
- 2840: the wait and the failed read of a session's log, under the tab row,
  take the forms of the tab's own wait and failed read, because they are the
  same read of the tab.
- 2841: the New branch dialog's top row waits while the branch control or the
  proposed name waits, because the two reads can answer in either order.
- 2842: after a failed read of the start branches, the branch control says
  "Start from" until a read names the branch, also during a retry, so the
  open list keeps its anchor and its focus target and the read is named once.
- 2843: a read's name is written once at its `Pending`, and the parity tests
  of the New branch dialog read a region that starts at the panel's bar.
- 2844: calls 2836 and 2839 are drawn as the variants `hunks` and `no-lines`
  of `agent/diff`.
- 2845: a file with no changed line means no added and no removed line, as
  the chip's rule of call 2824 says.
- 2846: a later hunk's head is drawn in muted ink on a muted fill.

My calls of 2026-12-11 from review round 5 of part 4, under rule 185. Cal
can reverse each one.

- 2870: a turn that stopped or failed shows its stop line or its failure, and
  then, when the runner reported changed files, the foot of a finished turn:
  its time and a chip for each file, whose press opens the diff under the
  turn. A stopped or failed turn with no changed file shows no time, as
  drawn. Reason: the log shows each changed file's diff, and the runner
  reports the files of a stopped turn, so the foot keeps one place for the
  files of every end (review finding 2860). Left out: the chips without the
  time, which changes the package part `AgentTurnFoot`.
- 2871: an ended thread's reply is its last message, also when tool calls
  came after it. The message then stands under the calls that ran after it.
  Reason: a step's one line cannot be opened, so only the reply gives the
  full text (review finding 2863). Left out: no reply for such a thread, and
  the message in full where it stands, which needs a new form of the thread.

My calls of 2026-12-11 from part 5, Milestone 66, under rule 185 and inside
decision 2800 A. Cal can reverse each one.

- 2960: tabs that pass the strip's width scroll sideways under a 24px edge
  fade, with no scroll bar, and the strip scrolls the least distance that
  shows the selected tab whole when the tab changes, or when the panel opens
  or changes width, at every panel width and in the phone's sheet. Reason:
  every tab keeps its whole label and one press, and the head keeps its
  height. Two host tabs pass the strip's width by about 35px at each width.
- 2961: the phone's dock names the selected tab alone, a host tab with its
  `icon` and `label`, and a host tab that is not selected has no control
  there; the sheet's strip lists every tab. Reason: three 44px targets fit
  the narrowest phone.
- 2962: each host tab's `width` and `sheetHeight` apply only while that tab
  is current, and every host tab follows Inspect's click rules and shows the
  selection pill. Reason: decision 70 rejected a click rule that the host
  chooses.
- 2963: a host tab with a built-in or an earlier tab's `id` is left out,
  with one console warning for each such `id` in every build: "Mokly viewer:
  the host tab "{id}" is left out, because an earlier tab of the right panel
  has this id." Reason: `@mokly/viewer` has no development build, so a
  warning only in development could not reach the host's developer.
- 2964: `slots.hostTabs`, a list, replaces `slots.hostTab`. Reason: the host
  tabs stay in the slot inventory, and the plural name says that it is a
  list.
- 2965: the panel's tab is the host's `id` itself, and the strip's element
  ids carry the `id` escaped by UTF-16 code unit: ASCII letters, digits,
  `-`, `_` and `.` stay, and each other code unit becomes `%` and four hex
  digits. Reason: one value with no mapping, and no `id` can throw or break
  an id reference. Review finding 2980 replaced the first escape,
  `encodeURIComponent`, which throws on an unmatched surrogate.
- 2966: each host tab's body keeps the slot name `hostTab`, which the shell
  keys `hostTab:{id}`. Reason: the set of slot names stays fixed, and the
  hosts' rules and tests that find the slot keep working.
- 2967: the viewer drops a left-out tab where it guards the host's slots,
  and it warns from an effect, once for each `id` while it stays mounted.
  Reason: one place serves the panel, the dock and `panelTab`, and neither
  StrictMode nor a new array at each render repeats the warning.
- 2968: the strip's fade and scroll use script: a scroll listener, a
  `ResizeObserver` and a CSS mask. Reason: it works in every browser, unlike
  the drawing's scroll-driven animation and `scroll-initial-target`.
- 2969: a static depiction runs no script, so its strip draws no fade and
  opens at its start. Reason: the cloud drawings list at most four tabs,
  which fit.
- 2970: the cloud mockups name the Agent tab `agent`, the app's `id`, not
  `host`. Reason: the package has no `host` value now.
- 2971: the strip's mask uses `black`, not a hex value. Reason: the palette
  test forbids hex values in shell stylesheets, and a mask reads only alpha.
- 2972: the escape of call 2965 writes lower-case hex and also escapes `%`.
  Reason: one rule for every code unit, so two different ids never give one
  element id.
- 2973: the phone case of the strip's browser spec ends with its wheel
  steps. Reason: a strip that was already at its end would let the earlier
  checks pass with no scroll.
- 2974: the spec reads each fade width from the positions of the computed
  mask's fully opaque stops, and a painted check of each edge (call 2977)
  says which edge fades. Reason: the width check then does not depend on how
  a browser writes `calc()`, and the painted check catches a fade on the
  wrong edge, which the stops alone pass (review finding 2993).
- 2975: the spec's check that the selected tab shows whole keeps its fixed
  24px fade value. Reason: the exact fade checks already fail when the
  stylesheet's width is not 24px.
- 2895: the strip also reveals the selected tab after a change of its tabs
  when that tab showed whole before the change and the change moved or cut
  it, while a reader's scroll that hides the tab holds until the next
  selection. Reason: a tab that joins in front, such as Changes once an
  entry's comparison is offered, must not hide the selected tab (review
  finding 2984). A follow-up item builds it.
- 2976: the strip spec's helpers and its fade width move to
  `tests/browser/viewer_panel_strip_helpers.ts`, and `start` stays in the
  spec. Reason: the spec stays under the 300-line cap, and `start` uses the
  spec's test setup.
- 2977: the painted check fills the strip with a colour that no panel uses,
  shoots a 24px band at each edge in the rows above the labels, with and
  without the mask, fails when no row is clear, and the spec polls it until
  it matches. Reason: the bands then hold only that colour, and the poll
  waits for the page to settle.
- 2978: the spec checks the open of the sheet as hidden after the close,
  then shown, scrolled to its end and with the selected tab whole. Reason:
  each part failed on its own break, and a strip with no box cannot pass
  the scroll check (review finding 2992).
- 2979: after the wheel, the spec checks only that the selected tab does not
  show whole. Reason: that check already needs a strip with a box.
- 2896: a selected tab wider than the room between the fades does not
  scroll when its label shows clear, and else the strip centres the label;
  the 24px fades stay. Reason: on a 320px phone a long host label cannot
  show whole between two fades, and its label, not its padding, is what the
  reader reads (review finding 2991). A follow-up item builds it.

My calls of 2026-12-10 from the build of Milestones 60 and 61, under rule 185,
numbered for Cal from 2930. Cal can reverse each one. Calls 2940 and 2941 come
from the second review of the same day.

- 2930: the branch list pages with `cursor` and `limit`, newest first by
  `createdAt` and then by `id`, as the session list does. Reason: the list
  rules of REST transport.
- 2931: one SQL statement gives the branch read and each row of the branch
  list. Reason: a row cannot then differ from the branch read.
- 2932: one migration adds the newest-first index of the branch list and
  replaces the session index of `agent_turns` with a newest-first one.
  Reason: the keyset page and the newest-turn read use them.
- 2933: the credit facts ride on every session answer as `credits`, which
  the session read and the session list fill, rather than on a route of their
  own, the start answers, the events read or the billing read. Reason: the
  panel follows the session list on each notice and poll, and only owners and
  admins read billing.
- 2934: `credits` is required and nullable, as every response field of the
  API is, and the start answers and the busy rows of `agent-sandbox-limit`
  give null. Reason: the contract test of the response fields and the project
  read's `agentMinutesSpent`. It replaces my call of the same day that left
  the field out when it held no facts (item 2907).
- 2935: the newest turn is the turn that started last on a login, so a turn
  that failed at its start does not hide the line, and the turn issuer starts
  each new turn at least one microsecond after the newest start of its
  session, so that the stored order of the starts is the order in which the
  turns started (item 2902).
- 2940, replacing the second half of 2935 on the same day: each turn row gets
  a start order that the database sets at its insert, and the newest turn is
  the turn with the greatest start order, so the issuer keeps the sampled
  start time. Reason: the shift of 2935 moved a turn's two-hour cap, token
  expiry and duration after a clock step (item 2910), and the start order of
  a session's turns needs no clock, because each start path takes the
  sandbox lock first.
- 2941: the busy rows of `agent-sandbox-limit` carry a session type whose
  `credits` can only be null, while the start answers keep the general
  session type. Reason: the app parses the busy rows from error data and
  drops a row with credit facts, and a null-only type in the start answers
  would vanish from the app's typed client (item 2912; the start answers are
  the follow-up item `plans/follow-ups/start-answers-publish-unsent-credit-types.md`).
- 2936: the API picks the case of `credits` from the exact amounts, by the
  rules that charge and refuse requests: `pool` while any credit of the Team
  pool is left, `overage` with overage room left, `spent` with none, and
  `trial` on Free. Reason: rounded amounts cannot tell less than one cent
  from none, or overage from spent. It replaces my call of the same day that
  picked `overage` below one whole cent (item 2901).
- 2937: a starter of any role reads these pool facts while the newest turn of
  their own session runs on Mokly credits, though the billing read stays for
  owners and admins. Reason: the credit line shows them to that starter.
- 2938: the facts are those of the read, and a charge sends no notice.
  Reason: the events of a running turn and the panel's poll bring new reads.
- 2939: no form of the credit line shows `spent` yet. Milestone 62 gives the
  panel one, beside the no-login notice of a Team workspace at its overage
  limit.

My calls of 2026-12-10 from the build of Milestone 65, under rule 185,
numbered for Cal from 2942. Cal can reverse each one.

- 2942: the exact name of a search is the name that is the search text byte
  for byte, case included. A name that equals the text only when case is
  ignored keeps its place among the other matches. Reason: Git branch names
  are case-sensitive and unique in a repository, so at most one branch is
  exact and it is always one of the first two rows of a search, and the
  app's lookup compares the exact name.
- 2943: the cursor of the start branches keeps its key and its scope, and
  the store derives the exact rank of a key from the search that the scope
  binds. Reason: no cursor change, and the route already refuses a cursor of
  another search.

**Calls from the mockups of the agents panel's waits (Milestone 63)**

My calls of 2026-12-10, under rule 185, numbered for Cal from 3000. Cal can
reverse each one. None of this is on `origin/main`.

- 3000: while the Agent tab reads the shown branch, the tab draws its state
  part in its placeholder form, as the State composition draws a loading
  body: a placeholder of the glyph tile, and the read's name, "Reading the
  agent branch", as the title, centred in the tab's body inside the waiting
  region. The tab draws no head and nothing under the body, and the pill and
  the stage keep the branch's publication until the read answers, as the app
  does. Reason: the head and the foot depend on the answer, because a branch
  that Mokly did not make has no tab row and no branch line, and the Team
  card has no composer. The State composition gives the empty, loading and
  error bodies one shape, the tab's empty bodies are its state part, and the
  stage draws each read as its State card in its placeholder form. This
  keeps call 2719 with a placeholder in place of the running glyph, because
  the Wait composition draws the glyph tile as a placeholder. Left out: the
  tab row, the branch line, the log and the composer in their placeholder
  forms, because they guess an agent branch, and the package parts take
  their words as text, so they draw no bar. Review finding 3017 asked that
  the page state this as a decision: the Wait composition draws a layout
  that depends on the answer in its most common form, and here every part
  of the tab depends on the answer, so the wait takes the body that the
  tab's other answers share.
- 3001: the wait's title says the read's name as the package's state part
  takes a title, as text with no ellipsis, as "Starting the sandbox" does,
  and the waiting region adds no name of its own, so the read is named once.
  The drawings' `Pending` gains that form for a part that takes the name as
  its own text. Reason: a second name would make a screen reader hear the
  read twice.
- 3002: the tab's failed read draws the package's failure block, announced
  as an alert, with "The agent branch couldn’t load", Try again and Details,
  centred in the tab's body where the state part stands, with nothing over or
  under the body. Reason: call 2719 and the app's words. The failure block is
  the tab's one part that announces an alert and holds Details, and centred
  it keeps the place of the wait.
- 3003: while the New branch dialog reads the proposed name and the start
  branches, its top row is the waiting region: the branch control in its
  placeholder form and the proposed name as a bar, with "Reading the
  branches" for screen readers only, because the row has no text place for
  it. The field and the foot stay outside the region, and Create waits
  disabled until the name and the start branch are known (call 2723). The
  field holds Cal's message, as every drawing of the dialog does. Reason: the
  field and the foot need neither read, so the reader can type while the
  reads run.
- 3004: the Start from list opens only from a branch control that names a
  start branch, so its own wait is the read of a search: the search keeps
  the focus and the typed text, and under it the list draws one placeholder
  row in its row's frame, as the Wait composition draws a list, with
  "Reading the branches" for screen readers only. The waiting region holds
  the placeholder row alone, so the search stays a live field. The drawings'
  options list gains this waiting form. Reason: the branch control waits as
  a placeholder until the route's first page answers, and a search reads the
  route at each change.
- 3005: after the Start from list's read failed, the branch control says
  "Start from" alone. Under the search, the list's header region holds the
  cause, "The branches couldn’t load", announced as an alert, and the list's
  one row is Try again, which is the list's active row while the search
  keeps the focus (review finding 2744). The list draws no Details, because
  a list of options holds no disclosure. The drawings' options list gains a
  header line and an active row apart from the chosen row. Reason: a screen
  reader on the search hears the active row, so the cause needs its own
  announcement, and the cause then stands above the control that retries,
  as the Write failure rule places a cause. The app's form since finding
  2744, a section row and a footer row, announces no cause, so Milestone 64
  takes this form.
- 3006: while Create's write runs, Create keeps its place and says
  "Creating…" with the busy spinner, a screen reader hears "Creating the
  branch", and the field keeps the message, disabled, as the app draws it.
  Reason: the Write in progress rule and call 2723.
- 3007: the dialog's start that the limit of two refuses draws call 2726
  with the parts of the Agent tab's refusal: the package's refusal frame,
  the rows of the running branches above, and the write-failure fragment
  around the dialog's field and foot, with the cause directly above the
  field, Create reading Try again and Details beneath the foot. Reason: one
  drawing of the refusal serves both composers.
- 3008: the drawing of a refused write of the tab row is a hide: Cal pressed
  the × of his shown tab while Mokly was busy. The shared busy cause stands
  directly above the tab row, the row keeps both tabs, and Details stands
  beneath the row, above the branch line. The × keeps its glyph and its
  name, because the tab row is the control of the × and of the history's
  writes, and the row has no label that could read Try again. The drawing is
  a variant of the session history's drawing, the home of hidden tabs.
  Reason: `viewer-chrome-agent.md` makes the row the control, and a hide is
  the row's most frequent write, whose × stays as the way back.
- 3009: a reviewer who hid every tab: the tab row holds no tab, only the
  session history at its end, the branch line stays, and the body and the
  foot stay empty. The drawing is a variant of the reviewer's drawing.
  Reason: call 2717 gives the draft only to a reader who can start, and the
  session history is the way back.
- 3010: a reader who can start and hid every tab: the draft, Untitled, is
  the row's only tab and draws no ×, with + and the session history at the
  row's end, the draft's state in the body and the composer under it. The
  drawing is a variant of the draft tab's drawing. Reason: call 2717, review
  finding 2745 and `viewer-chrome-agent.md`.
- 3011: the new drawings name the app's existing files as their parity
  owners, because the app already writes each of their words, so the parity
  tests compare each name now, and Milestone 64 builds the drawn forms only.
  Reason: the agents panel's owners already name `viewer/agent/copy.ts` for
  drawings whose form the app does not draw yet, such as the credit lines.
- 3012: the paths are `agent/reading` and `agent/unreadable` beside the
  canonical drawing, which holds four variants; `new-branch/reading` with its
  variants `search` and `failed`, and `new-branch/creating` and
  `new-branch/limit`, as screens in the folder of `new-branch`, which holds
  four variants; and `history/refused`, `reviewer/hidden` and `draft/hidden`
  as variants. `unreadable` follows `standalone/workspace-unreadable`.
  Reason: the hierarchy rule's four variants, with each state beside the
  drawing whose layout it shares.
- 3019, from review finding 3014 on 2026-12-10: the Session history of a
  reader who hid every tab opens that reader's own history, which lists
  both sessions as Hidden: `history/all-hidden` for Cal, with the draft as
  the row's only tab, and `history/reviewer` for Sam, a reviewer, with no
  tab and no + in the row. Each caller of the tab row names where its clock
  leads. Reason: one drawing cannot show two readers, and the clock of a
  reviewer that led to Cal's history showed a starter's composer.

**Calls from the diffs (Milestone 50)**

My calls of 2026-12-10, under rule 185, numbered for Cal from 3100. No part
of the agent sessions, the runner channel or the internal route between
replicas is on `origin/main`. Cal can reverse each call.

- 3100: The read is
  `GET /v1/projects/{projectId}/agent-sessions/{sessionId}/turns/{turnId}/files/{index}/diff`,
  operation `getAgentTurnFileDiff`. `turnId` is the UUID of a turn of the
  session. `index` is the place of the file, from 0, in the `files` of that
  turn's `turn-end` event. Each reader with member access may read it, as
  each such reader reads the log. Reason: the runner's report names a file of
  a turn only by its root, its real path and its place, and the log keeps the
  place. Not chosen: the shown path in a query, because one masked copy can
  stand for two real paths; the sequence of the `turn-end` event, because the
  turn already names the runner's end. Only a turn of the session's own thread
  has files, because the runner ends each subagent turn with no file report.
- 3101: The read finds the file in the runner's own end of the turn: the
  receipt that records the first end of the turn, among the receipts of the
  runners of the turn's sandbox record, at the same place in its `files`. It
  never sends the shown path. Each receipt row keeps the turn ID of the first
  end that it records, in a new `uuid` column with a partial index. The runner
  store writes it with the receipt, and only when that ID is a canonical UUID,
  the form that Mokly gives each main turn. A subagent turn's ID, which the
  runner makes with any length, leaves the column empty: a long key would stop
  the receipt's insert, as the implementor found on 2026-12-10, and a subagent
  turn has no files. Reason: a lookup by a JSON path reads each
  receipt of the runner, and the receiver already names the first end of each
  receipt. Not chosen: a JSON expression index, because it reads each receipt
  at its insert; the receipt's ID on the turn row, because it changes the
  projector; a copy of the real paths beside the log, because call 50 took
  them out of the log.
  The migration fills no stored receipt. The implementor found on 2026-12-10
  that the JSON operators of Postgres 16 fail on a whole receipt when any of
  its strings holds an escaped NUL, and the receiver stores such receipts, so
  a fill could stop the migration. Accepted cost: a turn that ended before the
  migration, or whose end an older replica stored during a rolling deploy,
  has no diff and gets `not-found`. No deployed environment holds such
  receipts, because the agent sessions are not on `origin/main`.
- 3102: The read checks, in this order: a signed-in reader, member access,
  the session, and the turn of the session with a stored end from the runner
  that lists a file at `index`, each with `not-found`. Then it checks the
  branch's sandbox, then the runner. A branch with no sandbox that has not
  ended gets `agent-sandbox-lost`, and a paused sandbox gets
  `agent-sandbox-paused`, both `failed-precondition` 400 with no data. A
  sandbox that starts or runs gets `agent-runner-unavailable`, `unavailable`
  503 with no data, when its current link is offline, when the replica that
  holds the link has no open runner channel or does not answer, and when the
  runner does not answer within 10 seconds. Reason: Milestone 50 asks for a
  refusal of their own. A message resumes a paused sandbox and starts a lost
  one again, and a retry can reach a runner that reconnects. Not chosen: one
  reason with the state as data, because the branch read gives the state and
  each reason keeps one meaning; `deadline-exceeded` 504 for a runner that
  does not answer, because an offline runner gets the same refusal at once and
  the same retry helps both.
- 3103: The branch sandbox settings do not gate the read, as they do not gate
  the reader and screen grant routes. Without them no sandbox starts, so the
  read gets `agent-sandbox-lost` or `agent-runner-unavailable`.
- 3104: The read answers 200 with `result`. `diff` gives `path`,
  `baseBranch`, `patch` and `binary`. `path` and `baseBranch` are the
  runner's display copies, through the function of call 50.
  `file-not-found` and `file-unavailable` give nothing more, and
  `file-too-large` gives `sizeBytes` and `limitBytes`: these are the runner's
  three failures. The answer leaves out the two versions of the file and the
  runner's error text. Reason: the panel draws the lines of the patch, as the
  mockup `agent/diff` draws them, each version can hold 5 MiB, and the error
  text is the runner's own words. Not chosen: a refusal for each failure of
  the runner, because the runner answered about the file and the read did not
  fail.
- 3105: The diff is the runner's diff of the file now, against the branch's
  base, from the runner of the branch's current sandbox. This also holds for a
  turn that an earlier sandbox ran, because the root and the real path of the
  report name the same file in each checkout of the branch. Reason: the runner
  keeps no diff of a turn, and Mokly stores no file list of the branch (call
  32). Accepted cost: after later edits, a diff can differ from the counts on
  the turn's chip.
- 3106: The replica that takes the read finds the branch's current link in
  Postgres. When it holds the link, it asks its own runner channel. Else it
  posts `{rootId, path}` to `/links/{linkId}/diff` on the internal port of the
  replica that holds the link, as the screen requests of Milestone 12 do. That
  replica sends `files.diff` with a new command ID on the open runner channel
  of the link, takes the reply with that ID, and answers it without the two
  versions. Reason: the runner sends a reply only on the connection of its
  command. Not chosen: a queued command and a Postgres notice, because the
  reply then needs a second way back, and a read must not wait for a link
  that is down.
- 3107: The replica that holds the link waits 10 seconds for the reply, from
  the send, with the wait for a command slot. The replica that takes the read
  gives the internal request 15 seconds. Reason: the read answers inside the
  load balancer's limit of 30 seconds, and the runner answers a diff without
  a wait for its scans.
- 3108: The internal diff route takes any root and path, as the internal
  screen route sends any request to serve. The network policy admits only the
  API and the catalogue server to that port, and the REST read is the one
  place that checks the reader.
- 3109: The read has a protocol page of its own, `agent-sessions-diffs.md`,
  which `agent-sessions-routes.md` links. The screen grant route moves to
  `catalogue-session-host.md`. Reason: the routes page is at its cap of 250
  lines.
- 3110: The dependency record of the diff client:
  - **Dependency:** `mkc-api` declares the `client-legacy` feature of
    `hyper-util` 0.1.21, which `mkc-session-host` already turns on.
  - **Need:** the replica that takes a read posts it to the internal port of
    the replica that holds the link.
  - **Candidates:** the pooled client of `hyper-util`, chosen, as the screen
    client of `mkc-session-host` uses it; a client in `mkc-session-host`, left
    out, because that crate serves the screens.
  - **Signals:** the same locked release 0.1.21 that `mkc-session-host`
    already builds, which the record of the session screens (Milestone 12)
    took. The gate's dependency audit checks its advisories.
  - **Brings:** no package and no new feature in the build, because feature
    unification already builds the client for `mkc-api`. The build of
    `mkc-api` has 515 packages before and after the declaration, and
    `Cargo.lock` does not change.
  - **Artifact needs:** none: no build script and no native library.
  - **Licence:** MIT. **Consumers inherit:** none.

From review round 1 of Milestone 50, on 2026-12-10. They replace parts of the
calls above, which stay as the record:

- 3111 D: the read answers only for a turn whose sandbox record has not
  ended, so only the runner of the sandbox that ran the turn reads its diff.
  A turn whose sandbox ended gets `agent-sandbox-lost`, also when the branch
  has a newer sandbox, and `agent-sandbox-paused` and
  `agent-runner-unavailable` concern the turn's own sandbox. It replaces the
  part of call 3105 that let a newer sandbox's runner answer, and the
  branch-level wording of the refusals of call 3102. Reason: finding 3111. A
  runner masks only the values that it knows, such as the tokens of its own
  turns, so a newer runner would show a value in the path or in the patch
  that the log masked. Only the create job of a record starts `mokly
connect`, during setup, so every turn of a record ran under one link and one
  output filter. Not chosen: a refusal when the display copies differ (option
  A), because it misses a masked value in the patch lines; a mask of the
  receipt's values in the patch (option E), because it rewrites the runner's
  text by a guess; a link column on each receipt, because the record already
  names the one link.
- 3114 C: the header of `agent-sessions-routes.md` states the sign-in
  outcomes that every session route shares: a read with no session gets
  `not-found`, a write with no session gets `unauthenticated`, and an invalid
  or expired session keeps the normal authentication error. The diffs page
  links them, and its check order is a signed-in reader, the input, member
  access, the session, and the turn. It replaces the check order of call 3102. Reason: finding 3114. The diffs page restated the shared rules in its
  own words, and that copy drifted.

From review round 2 of Milestone 50, on 2026-12-10. They replace parts of the
calls above, which stay as the record:

- 3118 B: the turn row names the stored runner end that gave its `turn-end`
  event, by the runner and the number of the receipt, and the projector
  writes it in the transaction that publishes the end. The read takes the
  file only from that receipt, so a turn that Mokly ended itself gets
  `not-found`, also when the runner's end comes later. It replaces the
  receipt column of call 3101, and it reverses that call's "Not chosen: the
  receipt's ID on the turn row". Reason: finding 3118. After an end by Mokly,
  a late runner end with files kept its receipt key, so the read served files
  that the log never listed. This branch's migration changes before its
  merge, so no environment keeps the receipt column. Not chosen: a key that
  the runner store writes only while the turn is open, because a stored end
  that a failed catch-up did not project would keep it; publishing the late
  files in the log, because it changes the turns page and adds an event kind;
  a private copy of the real paths, because it stores the paths twice.
- 3119 C: the header of `agent-sessions-routes.md` states that a route that
  needs an optional configuration answers `operation-unavailable` without it,
  before the sign-in checks, and the diffs page drops its sentence on what the
  read answers without the branch sandbox settings. It replaces the second
  sentence of call 3103. Reason: finding 3119. The read can still reach a
  runner without the settings, and the Refusals section already gives the
  answer of each state of the sandbox.
- 3120 D: `file-too-large` gives no size. It replaces the counts of call 3104.
  Reason: finding 3120. The runner's counts measure a version of the file, the
  patch, or the whole reply with both versions, and no screen shows a size.
  Accepted cost, now recorded: the runner's reply holds both versions and the
  patch inside its 8 MiB message limit, so a text file of more than about 4 MiB
  gets `file-too-large`.
- 3117 was removed by its check: only the create job of a record issues a
  connect code, during its setup, so no product path gives a record a second
  link after its turns can run, and call 3111 D holds.

**Calls from the agent branches in the selector and the credit line (Milestone 62)**

My calls of 2026-12-10, under rule 185, numbered for Cal from 3200. Cal can
reverse each one. The branch selector is on `origin/main`. These calls keep
its rows and its behaviour on every project without agent branches, and the
agent rows and the credit line are not on `origin/main`.

- 3200: each agent branch is one row of the branch selector's Branches
  group, in the group's order by name after the default branch, and it takes
  the place of the row that the branch list gives for its name. Reason: the
  drawing `product/viewer/switcher` lists the agent branch among the branches
  in the list's order, and a branch has one address, so it has one row.
- 3201: an agent branch's row says what the pill says of the branch's
  sandbox at the branch's address, Live, Starting or Paused, with the pill's
  dot, from one rule that the pill and the row share, and it shows no short
  SHA. Reason: the branch list gives no publication of the stage, so a SHA
  could differ from the pill's. The drawing's fixture drops the SHA of a
  paused row.
- 3202: a press on an agent branch's row opens the branch's address, as a
  press on any branch's row does, and the right panel keeps the reader's tab.
  Reason: the address names no tab of the right panel, and the stage at the
  address is the agent branch's. Replaced on 2026-12-10 by call 3208.
- 3203: the switcher reads the agent branches beside the branches and the
  pull requests, in the same wait, and a failed read of them lists the other
  rows as `origin/main` does. A capped read of them counts toward the capped
  list's notice. Reason: every reader uses the switcher, a reader without
  member access gets `not-found`, and the shipped rows stay for every project
  without agent branches.
- 3204: the credit line shows only in a session's tab, from the shown
  session's `credits`, nearest the composer and under the line of a skipped
  login, and a draft draws none. Its amounts take Billing's form, and its
  renewal day is the reader's own day. Facts whose renewal day cannot be read
  draw no line. Reason: `agent-usage-notices.md` and the drawings.
- 3205: the `spent` case of `credits` draws the credit line "This workspace
  is at its overage limit until {date}.", the Team line of the no-login
  notice, in the warning ink over the composer, rather than the no-login
  notice in the composer's place. The no-login notice still comes from the
  refusal of a send. The drawing `stopped/credits` now draws that line in
  place of the notice, the new variant `credits/at-limit` draws it under a
  finished turn, and `credits/limit` says that its notice follows a refused
  message. Reason: the session read cannot tell whether a login can run the
  next turn, and `agent-logins.md` gives the notice from the refusal. Option C
  of the follow-up item `agent-no-login-fact-in-project-read.md`, which would
  show the notice before a send, now names this call. Its words were replaced
  on 2026-12-10 by call 3206.
- 3206, replacing the words of call 3205 on 2026-12-10: the `spent` credit
  line says "Mokly credits are used up until {date}", in the warning ink, and
  names no cause, and the drawing `credits/at-limit` became `credits/used-up`.
  Reason: review finding 3213 found that a trial and an overage price that
  Stripe cannot bill also give `spent` while the limit has room, so "at its
  overage limit" was false then. The no-login notice keeps its line, whose
  renewal day Cal chose (item 121 A), and the follow-up item
  `agent-no-login-line-names-overage-limit.md` asks the same for it.
- 3207, from review finding 3210: an agent branch's row says Current only at
  the branch's own address, from the reference that the address names, and on
  a saved publication or a build of the branch it links to that address. A
  branch's row keeps the Current rule that `origin/main` ships. Reason: only
  the branch's address shows its live screens.
- 3208, replacing call 3202 on 2026-12-10, from review finding 3211: a press on
  an agent branch's row while the Agent tab is current carries that tab to the
  branch's new viewer once, with no sheet on a phone, through the request that
  a start makes. From any other tab, and on every other row, the new viewer
  opens on its own first tab. Reason: call 3202 said that the right panel
  keeps the reader's tab, but each new viewer starts on Browse. A reader who
  follows sessions keeps them in view, the other tabs keep the viewer's own
  rule, and a carry on a branch's row would meet the redirect of a branch with
  a ready publication to its publication's address.
- 3209, from review finding 3214: the switcher's read merges the agent
  branches into the Branches group's entries, and it is capped when any of its
  lists stops at its cap, in one place. So the capped-list notice counts the
  agent rows. Reason: the wider fix of that finding.

**Calls from the review of Milestone 22**

My calls of 2026-12-11, from the fix round of the first review against
`origin/main`, under rule 185. Cal can reverse each one.

- One read of `GET /v1/configuration` per page load, at the app root, serves
  every agent surface of the app. Only a positive `branchSandboxes` answer
  lets the app make the agent discovery reads of a branch address and of the
  branch selector. An absent field, an off answer and a failed read count as
  off, and a surface that mounts after a failure reads the answer again.
  While the answer is pending, only a branch address waits, and the
  selector's agent rows wait with it. The + and the route wait follow
  `agentLogins` and `branchSandboxes` both, and the + waits by the Wait rule
  of `folio-chrome.md` while the answer is pending. Reason: with agents off,
  ordinary branch navigation depends on no agent read (findings 3601, 3850,
  3901 and 3903). This replaces my Milestone 12 call that an agent branch
  alias follows the session list for every reader: the alias rule of
  `viewer-address-state.md` now needs `branchSandboxes: true`.
- The Billing pane draws the agent pool only when the billing read carries
  it. Reason: an app of this release then works against the API of the
  previous release during a rollout (finding 3751).
- The pricing comparison leaves out each group that carries a typed `ahead`
  mark, which names the features that it holds back. The Agents group
  carries it until production turns agents on, and the cloud mockups keep
  drawing the group. The site output check lists the published groups, so
  the switch-on changes that list on purpose. Reason: the page is a paid
  offer, not a marked drawing (findings 3755, 3951 and 4000). Corrected on
  2026-12-11 after review finding 4151: the switch-on keeps the mark, so it
  does not change that list. A later pull request removes the mark, and so
  changes the list on purpose, after `GET /v1/configuration` on
  `https://api.mokly.ai` answers `agentLogins: true` and
  `branchSandboxes: true` and the production branch run, with a turn on
  Mokly credits, passes. Reason: the Site workflow publishes each push to
  `main` at once, but production runs that push later, and not at all when
  its promotion fails or is off.
- `PanelTabs` and `PanelTabItem` take the tab ID type, with the released
  `PanelTab` as the default, so each released use compiles and a host with
  its own tabs gets an exact union. The new `HostSlotName` values and the
  required `showPanel()` of `MoklyViewerHandle` stay breaking changes of the
  0.x packages, recorded in the upgrade guide and in the release note
  (finding 3851). Corrected on 2026-12-11 after review finding 4154: the
  upgrade guide records the two breaks, and the pull request TODO of
  Milestone 22 writes the release note. The tab types keep `PanelTab` as
  their default, so they add no break.
- One closing step decides whether a workspace deletion waits: for an
  attempt in flight in every state, and for due reports only while the
  overage price and meter are verified. Only the verified gate implements it
  (finding 3754).
- Checkout sends no billing mode, because the pinned Stripe version already
  gives subscriptions from Checkout the flexible mode; the billing smoke
  confirms it in test mode. Reason: a retry of a reservation of the previous
  release must send the same form (finding 3752).
- `render_entry` reads the main document's HTTP status from the navigation
  entry, and a status of 0, which older Chromium gives, lets the picture go
  on under the fence. One 120-second deadline covers every picture and retry
  of one call (finding 3802).
- The finalizer's lock query locks the sandbox records in ID order before it
  reads their runner state rows, so a later end path cannot skip the record
  lock that the first-checkpoint fence needs (finding 3702).
- `RunningTurn` has no login ID, because the credit read of the Git
  credential route was its only reader (finding 3654).
- The login-key enablement of `docs/ops/secrets.md` turns on one
  environment at a time, `main-preview` first, with the legal step before
  the key is mounted where GitHub sign-in runs (findings 4004 and 3701).

My calls of 2026-12-11, from the fix round of the second review, under
rule 185. Cal can reverse each one.

- Browser sign-in reads the page's one configuration answer from the
  app-root provider, and no screen reads the configuration route itself.
  While a read runs again after a failed read, the provider tells its
  readers so, and sign-in draws its waiting form. The other readers keep the
  failed state, so a settled answer does not turn back into a pending one
  for them. This extends the first call of this group. Reason: one answer
  per page, and the Sign-In Section of `preview-sign-in.md` (finding 4053).
- The New branch + settles each refusal that the project answer already
  gives, no start permission or a private project of a Free workspace,
  before it waits for the configuration read or the workspace read. Reason:
  the Wait rule reserves the place only while a read can still make the
  action available (finding 4056).
- The custom-tab overload of `PanelTabs` takes function-valued callbacks,
  so each host callback must accept every tab of its strip, and a private
  type in place of `NoInfer` keeps the published declarations readable by
  TypeScript before 5.4. The released overload keeps its method-style
  callbacks, so each released call compiles. Reason: a host callback cannot
  drop a custom tab, and the release adds no compiler floor (findings 4054
  and 4050).
- Send of the Agent tab and Create of New branch are disabled while the
  message field is blank, that is, empty or only white space, as the route's
  rule says. Try again stays enabled while it can send kept messages again.
  The decision line is on the Agent tab page only, because that page has
  four lines left under its cap. Reason: the app and the drawings already
  follow this rule, and both pages are new on this branch (finding 4055).
- The rule that the app reads the configuration answer once per page load
  has one home, `viewer-address-state.md`, and the New branch page links
  it. Reason: each fact lives in one place (the checks of findings 4052 and
  4053).
- The legal text of each stable environment merges in a pull request of its
  own before the switches pull request of that environment, and the
  operator first checks Deploy Main Site of that merge and the live pages.
  The legal step names the saved agent logins, own endpoints and workspace
  logins included, because the same key list seals them. Reason: the Site
  and Deploy workflows run apart on one push (finding 4150).
- The Agents group of the pricing comparison publishes in a pull request of
  its own after the production branch run, with a turn on Mokly credits,
  and that pull request also removes the status line of `site-pricing.md`.
  Reason: the offer must follow the first production turn (finding 4151).
- The release note of this pull request is a `BREAKING CHANGE:` footer
  directly below the `!` squash title: a lead line that wraps, two `- `
  lines and no blank line, as Release Please 17.6.0 parses it (finding
  4154).
- Each new pull request TODO of Milestone 17 runs its checks, commit and
  review before it opens, and the switches pull request of `main-preview`
  has separate open and merge TODOs. Both switches pull requests wait until
  Cal answered each item that waited for Cal at the merge of Milestone 22
  and its fix is on `main`, or until Cal accepted the item open. Reason: the
  template order, and a switch-on that turns on own endpoints while the
  item of the shared keys is open (finding 4163 and the re-check of finding
  3650). Changed on 2026-12-11 by decisions 3650 D, 3700 A, 3750 D and 3753
  A: Cal answered all four items, and their fixes merge with Milestone 22, so
  neither switches pull request waits for them, and their wait TODOs are
  gone.
- Option C of decision 3750 stays a `decide after merge` follow-up item,
  because the class recurs: a release writes provider data that its rollback
  target cannot read, as the catalogue archive and the new reply fields also
  show. The item is `provider-writes-outrun-the-rollback-reader.md`.
- The release value of decision 3750 D is the chart value
  `api.billingOverageWrites`. The
  [Helm README](../infra/helm/mokly-cloud/README.md) gives its default and
  the value of each stable overlay. The API reads its variable
  `MKC_BILLING_OVERAGE_WRITES` only while billing is on. An unset variable
  reads as off. A value other than `true` or `false` fails startup with the
  key-only error, as each boolean setting of `mkc-config` does on
  `origin/main`. Reason: a metered line cannot be taken back in Stripe, the
  renderer refuses extra keys in the billing group of the app configuration,
  and only a reviewed pull request changes the `api` values.

- The triage of 2026-12-12, at Cal's request, of the 25 follow-up items of
  the earlier milestone reviews of this work that said `ask the user`, by
  the outcome rules and rule 185. No item needs Cal before the first merge
  into `main`, because none is a High problem in behaviour that the merge
  makes live whose options need his choice. The seat price items run on
  `origin/main` since billing went live on 2026-10-30, and the merge keeps
  their behaviour.
  - Hold the switches pull requests, `decide after merge`:
    `gateway-buffers-parallel-large-bodies.md` (both),
    `api-pod-stop-cuts-model-answers.md`,
    `late-overage-reports-miss-the-invoice.md`,
    `meter-error-reports-are-not-read.md` and
    `queued-overage-reports-miss-a-replaced-meter.md` (production only,
    because `main-preview` bills in Stripe test mode or switches on first).
  - Shared skill, gate, test policy or shipped behaviour, with the outcome
    `decide after merge`: `seat-price-check-runs-once-per-replica.md`,
    `seat-price-checks-accept-quantity-transform.md`,
    `catalogue-maximum-ignores-right-panel.md`,
    `composed-workers-tested-through-copies.md`,
    `pending-work-rows-cascade-with-parent.md`,
    `claims-shorter-than-outside-work.md`,
    `github-lease-has-no-model-test.md`,
    `head-requests-reach-get-handlers.md`,
    `joined-lines-pass-the-protocol-length-cap.md`,
    `mockup-child-drawings-can-match-their-parent.md`,
    `notice-trigger-column-coverage.md`,
    `option-fields-in-place-of-an-enum.md`,
    `replaced-choices-stay-in-live-plan-text.md` and
    `token-create-drawing-misses-write-states.md`.
  - No user choice under rule 185, `fix after merge`:
    `agent-pool-read-hides-unavailable-overage.md` (B),
    `host-tab-width-can-hide-the-stage.md` (B),
    `overage-price-check-defaults-interval-count.md` (A),
    `own-endpoint-destination-rule.md` (D and E) and
    `store-rows-lack-round-trip-tests.md` (D). The own endpoint and the pool
    read fixes land before the switches pull requests.
  - Closed: `messages-skip-the-private-project-gate.md`, because the send
    route already admits each turn through the plan check of its option A.

**Replaced design calls**

Decision 180 replaced these calls on 2026-12-04. Git history keeps their
text, and the pull request description keeps the record.

- The session start at the commit of the publication on screen, the session
  as the owner of the sandbox, and the refusal of a fork pull request's
  branch.
- Publish and all its calls: the commit as the App's bot, the refusal of a
  moved branch, the move of a session to its pull request's branch, "Publish
  to {branch}", Publish as the panel's one filled action, the line that
  Publish opens a pull request, and the stored file reports as the source of
  a commit.
- The Agent control and its calls: its place in `topBarEnd`, its label rule
  from 84.25rem in `docs/mockups/styles/product/viewer-agent.css`, its glyph
  in the compact bar, and `aria-pressed`.
- The pill's Session state, which Live, Starting and Paused replace.
- The calls of Milestone 28 on End session, the ended session's notice, the
  start refused at the limit of two running sessions, and Update session.
- The calls of Milestone 4 on the start from a publication, the start's
  check order, the end route, and the limit of running sessions.
- The no-session panel that lists the branch's sessions with a choice of
  agent, which the tab row and the session history replace.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw the agents panel and the login panes in the cloud mockups under
`docs/mockups/src/screens/product/`, with the shared design components of
`examples/basic/specs/design` where the viewer draws something new.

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
`.context/agents-panel/mockups/`. The TODO that imported the connect screens
of `mokly-connect` moved to "Later work" on 2026-12-04 (decision 180).

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] Add to `docs/protocol/cloud/agent-logins.md`, which holds the rest of
      its TODO with `model-gateway.md`: the kinds of a personal login, and
      the logins that each kind of machine uses (decision 15). Add the same
      kinds to the member's Agents pane in `settings-dialog.md`. Milestone 30
      did it for v1, with Claude only.
- [x] Add Contents write and the commit rules to `github-app.md`.
- [x] Add decisions 70 B and 72 B to `viewer-chrome.md`,
      `viewer-chrome-agent.md`, `mokly-viewer-api.md` and
      `mokly-viewer-selection-canvas.md`, and remove the pick from them and
      from `agent-sessions.md` (decision 71). The rest of this TODO is done:
      both pages use the Agent tab of decision 30 C, and the viewer pages
      hold the host tab option with a status line.
- [x] List the Connect drawings of the member's Agents pane in
      `product-mockups-settings.md`, with the kinds of login that decision 15
      keeps. The rest of this TODO is done. Milestone 30 did it.
- [x] Add the session routes to `rest-api.md`, and the sessions to
      `docs/architecture/cloud.md`.
- [x] Write `docs/protocol/cloud/agent-usage.md` with a status line: the
      pools, the meter, the overage, and the login order.
- [x] Add the Stripe identity, the reconciliation and the runtime check of
      the metered overage price to `billing-catalogue.md`. Milestone 29 did
      it with decision 41 A. The pools, the metered price and the Free gate
      of decision 16 are in `billing.md`, `billing-plan-gates.md`,
      `billing-catalogue.md` and `site-pricing.md`.
- [x] Update `docs/product-direction.md` phase 3 to name
      `Firna-AI/agent-runner`.

The TODO on session ends, Update session and Publish after a spent pool
(decisions 31, 32 and 33) was replaced on 2026-12-04 by decision 180.
Milestone 30 rewrote `agent-sessions.md` for that decision.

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
- [x] Check the roles and the Free rule of decision 16 on start. Branch:
      `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.

Decision 180 changed the rest of this milestone on 2026-12-04. The limit
check moved to Milestone 9 with the code of decision 150 D. The fork refusal
and the refusal of a message to an ended session went, because no fork
branch and no session end exist. The start for a `mokly connect` exchange
moved to "Later work". Milestone 30 reworked the routes.

## Milestone 5: Session live notices

Depends on: 4, 30, and the merge of the live-channel foundation

- [x] Add the triggers that call `mkc_live_notice` for agent branches,
      sessions and events. Branch:
      `calummoore/agents-panel-m5-session-live-notices-oeei`.
- [x] Test the notices against Postgres, a rolled-back write included.
      Branch: `calummoore/agents-panel-m5-session-live-notices-oeei`.

The briefs, the reports, the test evidence and the check logs are in
`.context/agents-panel/m5/`.

## Milestone 6: Agent logins

Depends on: 2

Claude only in v1 (decision 180). Decision 15 D keeps Claude subscription
tokens, API keys and own endpoints in the cloud gateway.

- [x] Store personal and workspace Claude logins encrypted, with their REST
      routes.
  - [x] API keys and own endpoints, personal and workspace, sealed with the
        keys of `MKC_SECRET_KEYS`, with their routes and the `agentLogins`
        field of the configuration answer.
        Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
  - [x] The personal subscription, as decision 400 chooses, in the store
        and the routes. Milestone 8 reads it as a fixed token.
        Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
  - [x] The rule of decision 401 for a replace or a remove while a turn runs:
        each replace writes a new login ID.
        Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
  - [x] The production key, as decision 402 chooses, off until Cal adds the
        secret values.
        Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
  - [x] The rule of decision 403 for a login that stops working: the mark,
        the skip in the login order, and the `state` of a read. Milestone 8
        wires the gateway's report to the mark.
        Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
- [x] Define how a member's Claude subscription comes into Mokly:
      `runner-sidecar` needs a refresh token, and a `claude setup-token`
      token has none. An edit of a login, such as a rename, never writes back
      tokens that it read earlier, as the store guarantees of the
      agent-runner page `docs/sidecar-stores.md` require. Decision 400 A:
      a pasted `claude setup-token` token, which the gateway carries as a
      fixed token. Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
- [x] Add the login order of decision 14.
      Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.
- [x] Pin the `Firna-AI/agent-runner` commit that adds the fixed-token login
      kind and the refusal report, and link its docs from `model-gateway.md`:
      `d0ea263`, the merge of
      [PR #23](https://github.com/Firna-AI/agent-runner/pull/23).
      Branch: `calummoore/agents-panel-m6-agent-logins-muqf`.

## Milestone 7: Login panes

Tags: ui

Depends on: 1, 6, 23, 30, 38, 39, 40, 41, 42

- [x] Add the personal login pane and the workspace login pane in
      `packages/app`, from the parts of the other settings panes, as the
      calls from the login panes say, with the Claude row only.
- [x] Build the writes that Milestone 40 draws: the Connect write, the
      Remove question and its write, and the panes of a deployment without
      the login key.
- [x] Show a refused login in the Claude row of both panes: the badge
      "Stopped working" and Replace, which opens the Connect modal, as the
      drawings of Milestone 38 show (decision 403 C).
- [x] Name each group of the settings rail by its section, as the drawings
      do, so that assistive technology tells the two Agents panes apart.
- [x] Give the Agents drawings in
      `docs/mockups/src/_tests_/owners/agent-logins.ts` the app's files in
      place of their pending owners.
- [x] Give the app's field the `secret` type of Milestone 42, and use it
      and the `identifier` type in the Connect forms, as the drawings of
      Milestone 42 do.

The reports, the check logs and the screenshots of the panes are in
`.context/agents-panel/m7/` and `.context/agents-panel/m7-check/`.

## Milestone 8: Model gateway

Depends on: 3, 4, 6

- [x] Sign one turn token for each turn with `runner_sidecar::token::sign`,
      with an expiry that covers the longest turn, and rotate the signing
      key with two `kid` values. Milestone 11 calls the issuer when it
      starts a turn. Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.
- [x] Add `runner-sidecar` at commit `d0ea263`, the merge of
      [PR #23](https://github.com/Firna-AI/agent-runner/pull/23) on
      2026-12-05. It holds the store traits of PR #16, the spawn lint of
      PR #17, the usage sink of PR #18, decisions 20 E, 21 C and 22 A of
      PR #19, the answers of Milestone 27, among them `UsageSink::meters`,
      and the fixed-token login kind and the refusal report of decisions
      400 A and 403 C.
      Implement its
      `LoginStore` and `RevocationStore` over Postgres, with each
      guarantee of the agent-runner page `docs/sidecar-stores.md`:
      coherent reads, and a revocation that every replica sees before it
      returns. The rotation lock, the `TokenLock` save and the reads
      under a lock moved to Milestone 32 on 2026-12-06, because no login
      of this milestone rotates (the calls from the model gateway).
      Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.
- [x] Build the gateway with `Gateway::new`, serve `Gateway::router()` from
      `mkc-api` on its own Kubernetes Service with a long timeout, run
      `Gateway::renew_logins()`, and call `Gateway::finish()` at shutdown.
      Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.
- [x] Refuse a request whose turn no longer runs in Postgres. Milestone 11
      records the end of each turn. Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.
- [x] Plug in the usage sink of Milestone 18, and refuse a request when the
      pool and its overage limit are spent. Add Mokly's own keys, the hidden
      logins of Mokly credits, in the same change, with the operator's step
      that puts a new Mokly key in place, and decision 1100 A: the login
      store logs an error with a fixed text for each refusal report of a
      Mokly key, and a log-based alert policy in Terraform notifies the
      operators. The runbook says that Anthropic's billing emails cover a
      billing failure. Branch:
      `calummoore/agents-panel-m8-usage-sink-and-mokly-vhm4`.
- [x] Move `runner-receiver` to the commit of `runner-sidecar`, so that both
      use one copy of `runner-protocol`. Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.
- [x] Propose, as a decision, how an operator learns that Anthropic refused
      one of Mokly's own keys: decision 1100, asked on 2026-12-08. Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.
- [x] Read a stored subscription as `ModelCredential::FixedToken`, with the
      login kind `token`, and implement `LoginStore::login_refused` over the
      mark of Milestone 6 (decisions 400 A and 403 C): `Unauthorized` and
      `UnauthorizedAfterRefresh` mark `unauthorized`, and `RefreshRefused`
      marks `refresh-rejected`. Branch: `calummoore/agents-panel-m8-model-gateway-hf2i`.

The briefs, the reports, the test evidence and the check logs are in
`.context/agents-panel/m8/`. Those of the last TODO are in
`.context/agents-panel/m8-usage-sink/`.

## Milestone 9: Session sandbox

Depends on: 2, 3, 19, 30, 32, the merge of `mokly-connect`, and the npm
release that contains `mokly connect`

One sandbox for each agent branch (decision 180).

- [x] Add a branch sandbox template with pinned Mokly CLI, `claude`, `git`,
      `gh` and Node versions, and the sandbox's interactive lifetime, pause
      and resume.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Clone the start branch at its newest commit with a Contents-read
      token, make the agent branch, and start `mokly connect` with a one-use
      connect code in `MOKLY_CONNECT_CODE`. The template pins the npm release
      of `@mokly/mokly` that contains `connect`. The template installs only
      `claude` as an agent, at the version that the runner pin names. By
      item 470 G of the `mokly-connect` follow-up items (rule 185), the
      template starts `connect` right after the clone, before the install or
      any other code of the branch runs, from a folder outside the work
      tree, with an absolute `--config`, and with only absolute entries
      outside the work tree in `PATH` and in each `LD_` and `DYLD_` path
      variable.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn` and
      `calummoore/agents-panel-m9-connect-release-pin-gjcn`.
  - [x] Clone, make the agent branch, and start `connect` right after the
        clone, as item 470 G says, with the template's pin of `0.27.0`.
        Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
  - [x] Pin the exact npm release of `@mokly/mokly` that contains `connect`
        in the template, once Release Please publishes it, and check that
        `npx @mokly/mokly@{version} connect --help` prints the help of
        `connect`. Release 0.27.0 waits for a dependency audit decision of
        Cal's.
        Branch: `calummoore/agents-panel-m9-connect-release-pin-gjcn`.
- [x] Read the sandbox record during the exchange of the connect code, so
      that the link binds to the branch sandbox that asked for the code (a
      gap that the `mokly-connect` orchestrator found on 2026-12-08).
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] In v1 the host refuses `secret.request` and offers no backend tools,
      as the `mokly-connect` protocol pages say. State this in
      `agent-sessions.md` where the branch sandbox is described.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Add the sandbox's state to the agent branch: starting, running,
      paused or lost. Pause after 10 minutes with no turn and no reader on
      the branch, and resume on the next message.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Count the unpaused branch sandboxes of a workspace in the transaction
      that starts or resumes one. Past two, pause the sandbox that has been
      idle longest (decision 154 B). When both run a turn, refuse with
      `agent-sandbox-limit`, `failed-precondition` 400, whose data rows are
      the branch summaries that the caller can read (decision 150 D). Add the
      code to the reason catalogue and `agent-sessions-routes.md` in the same
      change.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Check the pool on each start and resume of a sandbox, before the limit
      of two (decisions 500 E and 501 E).
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Pause each running branch sandbox of a workspace when its sandbox time
      is no longer available (decision 501 E).
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Free the place of a lost sandbox at once, and start a new sandbox from
      the branch as pushed on the next message, with the log line of
      decision 151 A.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Record the running time of each sandbox for the pools, with
      `charge_sandbox_time(start, end)` for each interval.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Add the reconciler that destroys each sandbox that no agent branch
      holds.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Use the repository access rule of Milestone 32 for the clone.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
  - [x] Take the clone's installation from the repository access rule of
        Milestone 32. Do the same for the new sandbox of a lost branch.
        Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
  - [x] When the rule fails at the clone, fail the start and name the cause
        in the log (decision 1200 E).
        Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Propose one decision for a deployment without the branch sandbox
      settings. The decision says what a start gets there. It also says
      whether the panel shows the + there. Builds answer
      `builds-unavailable` in such a deployment. The options check of
      decision 1200 found this on 2026-12-08. Rule 185 makes it a design
      call, "Calls from the session sandbox (Milestone 9)", because no start
      route is on `origin/main`.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
  - [x] Report `branchSandboxes` in `GET /v1/configuration`, and answer
        `operation-unavailable` to both starts and the send route without the
        settings.
        Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Add the reader route, which records that a reader shows the branch,
      for the pause rule.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Add the `sandbox` event kind and the branch read's `sandbox`, with
      their OpenAPI schema and the generated app types.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.
- [x] Install Chromium, such as `chrome-headless-shell`, in the branch sandbox
      template, on `PATH` or in `MOKLY_BROWSER`, and pin its version as the
      template pins its other tools, so that the Mokly MCP server can make
      pictures. Make Chromium's own sandbox start there: run the agent as a
      user other than root, and give the browser user namespaces, because
      a template that remounts `/` with `nosuid`, as the build template at
      `infra/e2b/build/build-template.mjs` does, stops Chromium's setuid
      helper. Nobody has checked user namespaces in the E2B kernel yet. The
      assertion test of the template starts one browser with the sandbox.
      Milestone 33 found this on 2026-12-09, and its review finding 2250
      added the sandbox.
      Branch: `calummoore/agents-panel-m9-session-sandbox-gjcn`.

The briefs, the reports, the check logs and the test evidence are in
`.context/agents-panel/m9/`.

## Milestone 10: Sessions on the link

Depends on: 4, 9

- [x] Bind each branch sandbox to its link, and route the commands of its
      sessions to the replica that holds the link through a Postgres notice.
      Branch: `calummoore/agents-panel-m10-sessions-on-the-link-ld14`.
  - [x] Bind each runner state row to its sandbox record, drop the session's
        `runner_id`, and run the runner store on the shared pool in READ
        COMMITTED transactions, as the calls from the sessions on the link
        say.
  - [x] Run `runner-receiver` on each runner channel that a replica holds,
        with no capability, extension or backend tool, and deny each
        `secret.request`.
  - [x] Queue the commands of each turn in `agent_runner_commands`, sealed,
        with the notice on `mkc_runner_command`. Send them from the replica
        that holds the link, and delete them at the end of their turn or
        sandbox.
- [x] Read the `connect-link` notices for the agents panel itself, so that
      the panel shows when the link of a branch sandbox drops or comes back.
      The `mokly-connect` work gives no such read to the panel. The branch
      read's `sandbox.link`, and the read after a `connect-link` notice in
      `agent-sessions.md`. Branch:
      `calummoore/agents-panel-m10-sessions-on-the-link-ld14`.
- [x] Test a replica restart during a turn: no event is lost, and the turn
      ends once. Branch: `calummoore/agents-panel-m10-sessions-on-the-link-ld14`.

The briefs, the reports, the check logs and the test evidence are in
`.context/agents-panel/m10/`.

The TODO on the sixth connected session of one member moved to "Later work"
on 2026-12-04 (decision 180), because v1 connects no member's machine.

## Milestone 11: Turns

Depends on: 8, 10, 19, 32

- [x] Send a turn, steer it with a later message, and stop it.
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Queue each command through the runner command queue of Milestone 10,
      in the transaction of its session event, after the locks of the sandbox
      record and before the session row, as the lock order of the sandbox
      transactions says, and queue a `message`,
      `interrupt` or `notice` only for a turn that runs, because the queue
      keeps such a command of an ended turn until its sandbox ends. Turn the
      runner's receipts into the session's events from the receipt history,
      which the API keeps for each sandbox's runner.
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Carry the model and the effort of the composer in each turn's choice,
      with the Claude models and efforts of the runner's pin.
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Give each session's first turn the base instructions, which say
      nothing about commits or pushes (decision 174 C).
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Put the starter's commit author into each turn command, as
      `commitAuthor`. The turn issuer already names the Git credential
      route. Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Pick the login of each turn by decision 14, and stop a turn when the
      pool and its overage limit are spent. Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Stop a running turn when its workspace's sandbox time ends
      (decision 501 E), and end it in the log with "This turn stopped when
      the session minutes ran out.". End a turn stopped at spent Mokly
      credits with "This turn stopped when the Mokly credits ran out.". The
      `turn-end` event names the cause, and the panel of Milestone 13 shows
      the line. Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Store the runner's file reports, so that the panel shows the changed
      files of each turn and the branch's commit count. The diffs moved to
      Milestone 50 on 2026-12-09, by call 33 of "Calls from the turns
      (Milestone 11)". Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Stop a turn after 2 hours, and say why in the log (decision 42 B).
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Propose the reason code of a message that no login can run as one
      decision, then add it to the code, the reason catalogue and
      `agent-sessions-routes.md` in one change (a finding of the Milestone 4
      review, 2026-12-03). Settled by call 16: `agent-login-required`.
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Return `agent-minutes-spent` before the no-login refusal, so that a
      spent pool refuses first (decision 501 E). Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Propose, as a decision, what a member sees and which login serves
      while the member's subscription is at its usage limit (a finding of
      the options check of decision 403, 2026-12-04). Settled by call 19.
      Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Propose one decision: does a message still run a turn after its
      starter's role fell to reviewer? Ask the same for a project that
      became private on a Free workspace. The send route checks only the
      starter. The options check of decision 1200 found this on 2026-12-08.
      Settled by call 15. Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] State the turns in the protocol pages, split `agent-sessions.md`, which
      is at its cap of 250 lines, and remove or narrow each status line that
      links this milestone. Branch: `calummoore/agents-panel-m11-turns-8lek`.
- [x] Review the branch with the `implementation-review` skill, one round, and
      apply its fix rule. A second round runs only after a fix of a High
      finding. Number its findings from 2500. Two rounds ran, with findings
      2500 to 2512; 2505, 2506, 2509 and 2510 are follow-up items. Branch:
      `calummoore/agents-panel-m11-turns-8lek`.

The briefs, the reports, the check logs and the test evidence are in
`.context/agents-panel/m11/`.

## Milestone 12: Session screens

Depends on: 10, and the `--host-origin` flag of `mokly serve` from the plan
`mokly-connect` (decision 200 F)

The calls from the session screens in the design give the approach.

- [x] Reach each branch's serve through the internal screen route of
      `mokly-connect`, with the session host on the catalogue domain.
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.
  - [x] Move the client of the internal screen route and its allow-list
        request from `mkc-api` to the new crate `mkc-session-host`.
  - [x] Serve the hosts `s-{agent branch ID}` in the catalogue server, and
        send each screen request to the replica that holds the link of the
        branch's sandbox, with the request and answer allow lists.
  - [x] Keep serve's event stream open for up to 3,600 seconds on the
        catalogue domain, with a route for its path alone, so that every other
        catalogue path keeps its limit.
- [x] Add the `live` prop to `MoklyViewer` and export `serveLiveSource`, as
      Milestone 5 of `plans/desktop-local-mode.md` designs it: follow a serve
      on another origin, adopt each revision, and switch comparisons to live
      delivery, with viewer tests against a test serve with a host origin
      (decision 200 F).
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.
- [x] Use the viewer's host transport for live, comparison and preview reads,
      with its protocol doc.
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.
- [x] Update `docs/protocol/mokly-component-controls.md`, which says that a
      React host cannot edit props, for the host of the session screens.
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.
- [x] Add the session host with a partitioned cookie from a grant exchange
      and credentialed CORS, and pass the live source to the viewer.
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.
  - [x] Add the table `screen_grants` and the screen grant route, with its
        OpenAPI schema and the generated app types.
  - [x] Exchange a grant at `/_access` of a session host for the partitioned
        cookie, check it and member access on each request, and answer
        credentialed CORS.
  - [x] In the app, exchange and confirm a grant before the live screens
        show. Mount the viewer with the session index URL, host transport,
        `serveLiveSource` and the origin's frame adapter. Share renewal on a
        401, every four minutes while shown, and on return to visibility.
- [x] Keep the start branch's screens on the stage until serve is ready,
      then show the live screens (decision 180). Show the newest publication
      of the branch, or of its start branch, while the sandbox is paused.
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.
  - [x] Give the serve state of the link in the branch read, as
        `sandbox.link.serve`.
  - [x] Read the agent branch of a branch address in the app, keep the
        address on the branch, and choose the stage's source by the rule of
        `viewer-chrome-agent.md`.
- [x] Smoke-test the session host in a browser against the local API, the
      catalogue server, the app and a local `mokly connect`.
      Branch: `calummoore/agents-panel-m12-session-screens-nx6b`.

The briefs, the reports, the browser smoke of the session host and the check logs are in
`.context/agents-panel/m12/`.

## Milestone 13: Agents panel

Tags: ui

Depends on: 1, 11, 12, 23, 24, 25, 30, 32, 34, 35, 36, 38, 39, 43, 47, 48, 50

- [x] Add the panel parts to `@mokly/ui`: the session tab row with + and the
      session history, the branch line with Open pull request, the log, the
      start steps, and the composer with its model menu. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Add the + joined to the branch selector, and the New branch dialog
      with its Start from list, to the app's bar. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] When the New branch dialog opens, read its proposed name from the
      name suggestion route of Milestone 35, show it in "→ new branch
      {name}", and send it back as `name` in the start. Found by review
      finding 3 of Milestone 35 on 2026-12-08. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Add the app container that reads the agent branch, the sessions and the
      notices, and fills the Agent tab of Milestone 25 with the 440px width
      of Milestone 36. It reads again on each `agent-branch`,
      `agent-session` and `agent-event` notice of Milestone 5. State in
      `agent-sessions-notices.md` how it polls these kinds while it has no
      open live socket, as the live channel requires and as the build reads
      do. It reads only while the page is visible, because a read records
      session activity when the last record is older than five minutes, and a
      hidden tab must not extend the seven-day idle sign-in. A visible tab
      still does, as `plans/follow-ups/latest-publication-poll-extends-idle-sessions.md`
      records for every automatic read. The page took the notices of
      `agent-sessions.md` on 2026-12-09, because that page reached its line
      cap (call 2704). Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the + and the Agent tab only to a reader with a connected GitHub
      account, on a project that Mokly can push to (decision 152 A). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Add the pill's Starting, Live and Paused states. Every reader with
      member access follows the branch for the pill (call 2716). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Draw the parts of the live stage on the stage source of Milestone 12:
      the start branch's screens dimmed, with the note "Screens of {start
      branch} until the live screens start", while the first sandbox starts,
      and Live in the stage's tag row while the live screens show, as
      `viewer-chrome-live-stage.md` says. Calls 2764 to 2766 and 2770. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the sign-in notice to a member whose token Mokly cannot use, as
      the calls from the docs of Milestone 30 say. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the Free and the Team spent notices from the spent fact of the
      project read and from the `agent-minutes-spent` refusal, in the Agent
      tab, a draft tab and the New branch dialog, as Milestone 43 draws them
      (decisions 500 E and 501 E). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Open Billing at the agent pool from an owner's **Open billing**, as
      decision 61 B and `agent-usage-notices.md` say: give the pool section
      of the Billing pane an address that the settings dialog opens at.
      Milestone 20 found that the pane has no such address yet. The address is
      `settingsSection=pool` (call 2708). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Give the agents panel drawings in
      `docs/mockups/src/_tests_/owners/agent-panel.ts` the app's files in
      place of their pending owners. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Count the + in the switch width and the narrowing widths of
      `docs/mockups/styles/product/viewer-bar.css`, and change `switchWidth`
      in `packages/app/src/_tests_/viewer/widest-centre.ts` to match. Move
      the rules of `docs/mockups/styles/product/viewer-new-branch.css` into a
      sheet that the app loads. Then remove the drawn-ahead text of the + in
      `docs/mockups/README.md`, `viewer-bar.css` and `viewer-new-branch.css`,
      and the `ahead` mark in `new-branch-trigger.tsx` (review finding 202).
      The widths count the + only while the bar draws it (call 2709). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Draw the Agent tab's strip, dock and body in the drawings with the
      host tab parts of `@mokly/ui` from Milestone 25 and the right panel
      width of Milestone 36. Then delete
      `docs/mockups/src/screens/product/viewer/host-tab.tsx` and
      `docs/mockups/styles/product/viewer-host-tab.css`. The drawings also draw
      the panel's content from the `@mokly/ui` parts (call 2702). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the line of a turn that skipped a refused login, from the
      drawings and the design calls of Milestone 38 (decision 403 C). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Settle as design calls, and state in `agent-usage-notices.md` and
      `viewer-chrome-agent.md`, what the pages leave open about the lines
      and notices over the composer: that only the starter reads the credit
      line, whether the credit line stays under a finished turn, and whether
      the line of a skipped login stands over a draft tab's composer. Found
      by the docs of Milestone 39 on 2026-12-05. Calls 2303 and 2311 of
      Milestone 48 settled where the limit refusal stands. Call 2707, stated
      in `agent-usage-notices.md` and `agent-logins.md`. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Propose, as one decision, how the app opens the Agent tab's phone sheet
      at its expanded height where a notice stands under the log, as
      `viewer-chrome-agent.md` requires: `@mokly/viewer` keeps the sheet's
      height in its own store, and a host tab cannot ask for it
      (`packages/viewer/src/shell/sheets.tsx`). Found by the review of
      Milestone 38 on 2026-12-05. Decision 2700, asked and settled as F on
      2026-12-09. Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Build decision 2700 F: an optional sheet height on `ViewerHostTab` and
      one `MoklyViewerHandle` method that opens the right panel's sheet on a
      phone, both stated in `mokly-viewer-api.md` and
      `mokly-shell-device-chrome.md` as behaviour only for a host that uses
      them, with a viewer test that the default stays compact and closed.
      The Agent tab sets the height by call 2713 and opens the sheet after
      Create, and the drawings draw the height by call 2713. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the + and the Agent tab only where `GET /v1/configuration`
      reports `agentLogins: true`. The calls from GitHub access of
      Milestone 32 give the reason. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the + and the Agent tab only where `GET /v1/configuration`
      reports `branchSandboxes: true`, as the calls from the session sandbox
      of Milestone 9 say. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Report the reader of the shown agent branch to the reader route of
      Milestone 9 when the branch shows, and once a minute while it shows,
      so that its sandbox pauses only 10 minutes after the last reader leaves.
      Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Draw "Starting the sandbox" from the branch read's `sandbox.step`, and
      the line of each `sandbox` event of the log from its `cause`, with the
      words of `agent-sessions-sandbox-ends.md`. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the answers of Open pull request as Milestone 47 draws them: the
      link of a 201 or a 200 answer; for each refusal, the cause above the
      branch line by the Write failure rule, with the words of
      `viewer-chrome-agent.md` and the shared copy of the other reasons; the
      sign-in link for `github-sign-in-required`; and no Open pull request
      while the API cannot use the reader's GitHub token (design call 1500 F
      and the calls from the mockups of Milestone 47). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Build the Agent tab as Milestone 48 draws it: the titles of the
      sign-in and no-login notices, Open pull request's working word while
      its request runs, a branch line that wraps the start branch's name, the
      refusal at the workspace's limit around the composer by the Write
      failure rule, and the sign-in notice in the New branch dialog, in each
      draft and over the line of another member's session (calls 2300 to
      2305, 2310 and 2311). The no-login notice is built, and its refusal
      reason comes with Milestone 11. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Build decision 2741 A: the project read's agent-start capability,
      `canStartAgents`, from `can_start`, which `memberAccess` counts and the
      Agent tab's start rule reads, with a test with builds off and branch
      sandboxes on for a member by a direct grant and for a workspace
      reviewer that a grant raises to member (review finding 2741). Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Propose, as one decision, how the live stage shows that serve's newest
      rebuild failed. The stage then still says Live and shows the last good
      screens. The options check of decision 2200 found this on 2026-12-09.
      Serve answers its build state at `/mokly-viewer/build.json`
      ([build state](../docs/protocol/mokly-serve-build-state.md), on `main`
      since #813), which the proposal can read once Milestone 12's live stage
      lands. Call 2771 settles it. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Draw the tag of a failed rebuild in the stage's tag row, then build it
      as call 2771 says: the app reads Serve's build state through the live
      transport, and while the newest rebuild failed and none waits or runs,
      the tag row says "Build failed" in place of Live. Calls 2810, 2811, 2825
      to 2827. Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Read the agent branch again on each `connect-link` notice, as the
      notices of `agent-sessions-notices.md` say. Propose, as one decision,
      what the pill and the stage show while the link of a running sandbox is
      offline, from the branch read's `sandbox.link`. Milestone 10 added the
      read on 2026-12-09, and no drawing shows that state. Call 2706 settles
      what the pill and the stage show. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.

- [x] Show the stage of call 2706 while the link of a running sandbox is
      offline: keep the screens that it shows and drop Live from its tag row,
      until the link is back or the sandbox is lost. Waits for the live stage
      of Milestone 12. For that case only, this rule replaces the Milestone 12
      design call that shows the newest ready publication when the live
      screens stop (in "Calls from the session screens (Milestone 12)"), so
      mark that call replaced for an offline link when this TODO lands. The
      parent orchestrator's call of 2026-12-10 gives the rule to this
      milestone, not to Milestone 12. Call 2760, which marks the two calls of
      Milestone 12 replaced for that case. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] With the live stage of Milestone 12, let the decision that picks the
      stage also give the pill its state, and say in `viewer-chrome-agent.md`
      and `viewer-builds.md` which stage an agent branch with an active build
      shows (the wider fix of review finding 2734). Calls 2761 to 2763; the
      rule is in `viewer-chrome-live-stage.md`, which `viewer-builds.md` rule
      1 names. Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] After Milestone 11 merges, wire the Agent tab to its generated types:
      the turn events, `activity`, `commits`, the model and effort of each
      send with the model menu's models and efforts, and the data of
      `agent-login-required`. A failed turn offers Try again only where a new
      message can help, not after `login-required`, `permission-denied` or
      `plan-required` (call 2750). The tab shows each turn's changed files by
      the paths that the event gives, which can be the runner's masked
      copies. Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] With Milestone 12's live stage, open the right panel's sheet on the
      Agent tab with `showPanel()` after a start on a phone, once the new
      branch shows its screens. Calls 2767 to 2769. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Draw the read-only thread of a subagent under its session, then show it
      in the log, as `agent-sessions-turns.md` ("The Log") says. Part 2 found
      that no TODO and no drawing built it. Calls 2812 to 2816, 2823 and 2828
      to 2830. Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Show the diff of each changed file of a turn in the log, from the diff
      read of Milestone 50 (`getAgentTurnFileDiff`), as
      `docs/protocol/cloud/agent-sessions-diffs.md` says. Draw it first where
      no drawing shows it. Calls 2817 to 2822, 2824 and 2831 to 2835. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.

On 2026-12-09 the TODOs of the branch selector's agent branches and of the
credit notices moved to Milestone 62, because no route gives their data
(call 2710).

## Milestone 60: A list of a project's agent branches

Depends on: 9

The branch selector lists every agent branch of the project with the state of
its sandbox, and no route lists them (call 2710).

- [x] Add `GET /v1/projects/{projectId}/agent-branches`, which lists the agent
      branches of the project, newest first, each as the branch read gives it,
      with the routes' member access. State it in `agent-sessions-routes.md`
      and the OpenAPI document, with a test against Postgres. Branch:
      `calummoore/agents-panel-m60-and-m61-branch-list-and-groo` (calls 2930
      to 2932).

## Milestone 61: The credit facts of a turn for its starter

Depends on: 11, 19

The credit line over the composer says what is left of the pool while a turn
runs on Mokly credits. Only owners and admins read the pool, in the billing
read, and no read says which login pays for a turn (call 2710).

- [x] Give the starter of a session, in a read of the session or of its
      turns, whether its newest turn runs on Mokly credits, the credits left
      of the pool and the day it renews, whether they are low, the overage
      spent and its limit, and the starter's trial credit, unless Milestone 11
      already gives them. State the read in `agent-usage-notices.md`. Branch:
      `calummoore/agents-panel-m60-and-m61-branch-list-and-groo` (calls 2933
      to 2941).

The review of 2026-12-10 of Milestones 60 and 61 found items 2900 to 2906,
and the cloud Rust gate found 2907. The finding checks removed 2903. The fix
round fixed the other items, and the wider fix of 2900 is the follow-up item
`plans/follow-ups/agent-handler-choice-kept-in-two-lists.md`. The second
review found items 2908 to 2912. Its checks removed 2911, a repeat of 2903,
and the last fix round fixed the others. The wider fix of 2908 is
`plans/follow-ups/test-pools-built-outside-billing.md`, and the start-answer
half of 2912 is `plans/follow-ups/start-answers-publish-unsent-credit-types.md`.

## Milestone 62: Agent branches in the selector, and the credit line

Tags: ui

Depends on: 13, 60, 61

- [x] List every agent branch of the project in the branch selector, with
      the state of its sandbox from the branch read of Milestone 9, from the
      branch list of Milestone 60. Calls 3200 to 3203. Branch:
      `calummoore/agents-panel-m62-selector-agent-branches-vh4v`.
- [x] Add the credit notices. Call 3204. Branch:
      `calummoore/agents-panel-m62-selector-agent-branches-vh4v`.
- [x] Give the panel a form for the `spent` case of a session's `credits`, a
      Team pool whose Mokly credits and overage room are both used up, which
      no form of the credit line in `agent-usage-notices.md` shows yet (call
      2939). Call 3205. Branch:
      `calummoore/agents-panel-m62-selector-agent-branches-vh4v`.

The review of 2026-12-10 found items 3210 to 3215, and the finding checks
confirmed each one, 3212 at severity Low. The fix round fixed 3210, 3211, 3213,
3214 and 3215 (calls 3206 to 3209). Item 3212 is the follow-up item
`plans/follow-ups/branch-list-marks-no-default.md`, which also holds the
standalone entry's default. The wider fix of 3210 is option C of
`plans/follow-ups/pull-request-row-never-current.md`, and the wider fix of 3211
stays with `plans/follow-ups/live-screens-reset-the-right-panel.md`. The
problems outside the scope are `agent-no-login-line-names-overage-limit.md`,
`switcher-pull-request-pages-untested.md` and
`capped-switcher-notice-offers-no-way-on.md`. The screenshots, the check logs
and the review are in `.context/agents-panel/m62/`.

## Milestone 63: Mockups of the agents panel's waits

Tags: mockup

Depends on: 13

The build of Milestone 13 found states of the Agent tab and of the New branch
dialog that no drawing shows (calls 2726 and 2727).

- [x] Draw the Agent tab while it reads the shown branch, with the read's
      name, and its failed read with Try again and Details, as screens of
      their own beside the canonical drawing, which holds four variants.
      Branch: `calummoore/agents-panel-m63-mockups-of-the-panel-abjh`.
- [x] Draw the New branch dialog while it reads: the proposed name as a bar,
      the branch control in its placeholder form, and the Start from list
      with its rows in their placeholder form. Draw the list's failed read
      with Try again as the list's active row, as the search keeps the focus
      (review finding 2744), and Create while its write runs, "Creating…".
      Branch: `calummoore/agents-panel-m63-mockups-of-the-panel-abjh`.
- [x] Draw the dialog's start that the limit of two refuses, by the Write
      failure rule around its field and foot, with the running branches'
      rows above, as call 2726 says. This replaces the follow-up item
      `agent-start-limit-refusal-in-new-branch-dialog.md`.
      Branch: `calummoore/agents-panel-m63-mockups-of-the-panel-abjh`.
- [x] Draw the refusal of a hide or a show of a session's tab, above the tab
      row by the Write failure rule, with Details below it (review finding
      2735), and the Agent tab of a reader who cannot start and hid every
      tab, whose body stays empty under the tab row. Draw also a reader who
      can start and hid every tab: the draft is the row's only tab and draws
      no × (review finding 2745).
      Branch: `calummoore/agents-panel-m63-mockups-of-the-panel-abjh`.
- [x] List the new drawings in `product-mockups-viewer-agent.md`, run the
      mockup checks of `docs/mockups/README.md`, and smoke-test the pages.
      Branch: `calummoore/agents-panel-m63-mockups-of-the-panel-abjh`.

The calls from the mockups of the agents panel's waits give the design. The
review of 2026-12-10 found 3013 to 3018, all fixed in the branch. Its
follow-up items are `agent-copy-has-two-sources.md` (the wider fix of 3016),
`agent-failed-read-copies-state-layout.md`,
`agent-drawings-link-another-readers-view.md`,
`agent-limit-cause-has-no-parity-check.md` and
`agent-chrome-status-lists-built-turns.md`. The screenshots, the check logs
and the review are in `.context/agents-panel/m63/`.

## Milestone 64: The agents panel's drawn waits in the app

Tags: ui

Depends on: 63

- [x] Give the Agent tab and the New branch dialog the waits, the failed
      reads and the limit refusal that Milestone 63 draws, in `Pending` with
      the parts of `src/components/placeholders.tsx`, as
      `packages/app/README.md` asks: the tab's wait as its state part with
      the glyph tile's placeholder, named once by its title, in the waiting
      region's form that draws no box of its own (calls 3000 and 3001,
      review finding 3018), its failed read centred in the body (call 3002),
      the Start from list's one waiting row (call 3004), and its failed
      read's announced cause in the list's header over Try again as the
      list's one row (call 3005). The drawings already name the app's files
      as their owners (call 3011), and `viewer-chrome-agent.md` and
      `viewer-chrome-new-branch.md` state the waits. Calls 2840 to 2843.
      Branch: `calummoore/agents-panel-m13-agents-panel-aae3`.

## Milestone 65: The exact start branch first in a search

Depends on: 32

A substring search of the start branches route can push the branch whose name
equals the text past the first page (call 2729).

- [x] During a search, list the branch whose name equals the search text
      directly after the default branch, in the order and the keyset of
      `crates/mkc-store-pg/src/start_branch.rs`, with store tests against
      Postgres. Remove the status line of `agent-sessions-routes.md`. Then let
      the app's lookup of the bar's branch read one search page again, and
      show a typed exact name in the Start from list. Branch:
      `calummoore/agents-panel-m60-and-m61-branch-list-and-groo` (calls 2942
      and 2943).

The review of 2026-12-10 of Milestone 65 found items 2950 to 2953, and the
finding checks confirmed each one. The fix round fixed 2951 to 2953. Item 2950
is the follow-up item `plans/follow-ups/start-search-trims-outer-name-spaces.md`,
and a problem outside the scope is
`plans/follow-ups/start-search-retries-a-refused-text.md`.

## Milestone 66: Several host tabs

Tags: ui

Depends on: 13, 36

Decision 2800 A lets a host name any tab of the right panel and add more than
one tab of its own. The viewer takes one host tab today (`ViewerSlots.hostTab`).

- [x] Let `MoklyViewer` take a list of host tabs in place of the one
      `hostTab`, each with its `id`, label, icon, content, width and sheet
      height, listed after Browse, Inspect and Changes in the host's order.
      Keep `panelTab` and `onPanelTabChange` for every tab. Refuse no input:
      a repeated or a built-in `id` gets a development warning and the first
      tab wins. Move the app's Agent tab to the list. Calls 2965 to 2971. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] State on `mokly-viewer-api.md` ("Host Tab") and
      `mokly-viewer-shell-state.md` that a host names the tab through
      `panelTab` and adds its own tabs, by decision 2800 A, in place of the
      decision of 2026-12-03, and on `mokly-shell-device-chrome.md` how the
      compact dock and the strip show several host tabs. Draw the strip and
      the dock with two host tabs first. Calls 2960 to 2964. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.
- [x] Test two host tabs: their order, their bodies, `panelTab` naming each
      tab, the event, the widths, the sheet height on a phone, and the warning
      of a repeated `id`. Branch:
      `calummoore/agents-panel-m13-agents-panel-aae3`.

## Milestone 14: Publish to the branch

Replaced on 2026-12-04 by decision 180. The agent commits and pushes with
`git` and `gh` in the sandbox (Milestone 32), and Open pull request
(Milestone 34) opens the pull request. No Publish exists.

## Milestone 15: Publish in the panel

Replaced on 2026-12-04 by decision 180, as Milestone 14 is.

## Milestone 16: Codex

Moved to "Later work" on 2026-12-04 by decision 180: v1 runs Claude only.

## Milestone 17: Live proof

Depends on: 22

The live proof needs no other cloud build. Cloud builds ran live on
`main-preview` and in production on 2026-11-26 and 2026-11-27, as the
"Environments" record of `docs/ops/build-template.md` says. Commit
`e92acfcc4` (#598) recorded that proof on `main` and deleted the follow-up
item `cloud-builds-never-ran-live.md`.

The proof records the Claude half of the agent-runner follow-up
`live-sidecar-turns-unverified`: a Claude turn through the gateway with a
real login. That item also asks for a Codex turn and a run of
`agent-runner measure`, which v1 does not run. So the item stays open after
the proof.

- [x] Before the first push, Cal prepares the App registration of the
      deployment that the proof uses:
  - [x] Change "Repository permissions → Contents" to "Read and write".
  - [x] Confirm that "Expire user authorization tokens" is enabled.
  - [x] Accept the new permission on the `mokly-ai` installation of that
        App.
  - [x] Record the date in `docs/ops/deploy.md`.
  - Checked on 2026-12-11 by Cal: the `mokly-main-preview` App already had
    Contents read and write and expiring user tokens, and its `mokly-ai`
    installation had no pending permission request, so nothing needed a
    change.

  Milestone 32 changed the registration table of
  `docs/ops/github-app-smoke.md` to Contents write, as item 47 A says.
  `plans/follow-ups/github-app-registrations-unverified.md` holds the same
  task for both registrations.

- [x] Give `gh` in a turn the GitHub token of that turn through a `gh`
      wrapper of `mokly connect`, as decision 3403 B says, with tests that
      fail without the wrapper. Branch:
      `calummoore/agents-panel-m17-live-proof-preparation-9apm`.
- [x] Add a `mokly-cli` test that each MCP entry of `connect` names a
      command of the same binary, the plain-test half of option D of
      decision 3402. Branch:
      `calummoore/agents-panel-m17-live-proof-preparation-9apm`.
- [x] After Milestone 22 merges, release `@mokly/mokly` with `mokly mcp`
      and the `gh` wrapper, as decisions 3402 B and 3403 B say. Check that
      the `Cargo.lock` of the release names the agent-runner pin of the root
      `Cargo.toml`. Branch: `calummoore/agents-panel-m17-live-proof-vflr`.
  - Result of 2026-12-12: [PR #846](https://github.com/mokly-ai/mokly/pull/846)
    merged as `2aa112e9e`, and Release run 48973992038 published the 10
    packages of 0.29.0. The release pull request needed a rebase on `main`
    and new contract fixtures. Its `Cargo.lock` names the agent-runner pin
    `ee58a2d04` of the root `Cargo.toml`. The published CLI answers
    `mokly mcp --help` and `mokly connect --help`, and its binary holds the
    `gh` wrapper.
- [x] Build, check and record `mokly-branch-v2` from that release, as
      `docs/ops/branch-template.md` says. Branch:
      `calummoore/agents-panel-m17-live-proof-vflr`.
  - Result of 2026-12-12: `mokly-branch-v2`, build reference
    `xt5mmgve0zc1m8zy5um2:d0e25022-0c92-498e-a24a-553f220952f7`, E2B team
    `firna`, was built from `@mokly/mokly` 0.29.0 and passed its live check.
    `docs/ops/branch-template-evidence.md` records it, with a run by hand of
    `mokly mcp` and of `gh` through the wrapper of `mokly connect` with no
    runner socket. No environment uses it yet.
- [ ] Pin it in `infra/e2b/branch/e2b.Dockerfile` and
      `infra/e2b/branch/e2b.toml`, in a pull request into `main`. Branch:
      `calummoore/agents-panel-m17-live-proof-vflr`. Before it opens:
  - [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
    - Result of 2026-12-12: the 20 branch template tests, Prettier and the
      Markdown link test passed. 374 of the 376 infrastructure contracts
      passed. The other 2 need `helm`, which the workspace machine lacks.
      The live template check passed. The CI of the pull request runs the
      complete gate.
  - [x] Commit with Conventional Commits and push the branch.
  - [x] Review the complete local diff against `origin/main` with the
        `implementation-review` skill after the push. Report the findings,
        then apply the fix rule: fix the `fix now` findings, record
        follow-up items under `plans/follow-ups/` for the rest, re-review
        once, and report.
    - Result of 2026-12-12: one round, as Cal asked for this task. The
      first-pass review on Codex `gpt-6.2-sol` gave findings 4400 to 4402,
      and a finding check added 4403. 4401 to 4403 are fixed. 4400 is
      deferred as `plans/follow-ups/branch-template-recheck-uses-current-pins.md`,
      and the blocked wider fix of 4401 is
      `plans/follow-ups/flaky-timeout-items-omit-the-bounded-waits.md`.
- [ ] Add the secrets of `main-preview`:
  - [ ] The first version of `mkc-main-preview-secret-keys`, as
        `docs/ops/secrets.md`, "Agent Login Encryption Keys", says.
  - [ ] Cal makes an Anthropic workspace and one API key in it for
        `main-preview` only.
  - [ ] That key becomes the first version of
        `mkc-main-preview-anthropic-api-key`, as `docs/ops/mokly-keys.md`,
        "First Key", says.
  - [ ] Optional: the first version of `mkc-main-preview-title-key`, as
        `docs/ops/secrets.md`, "Session Title Key", says.
- [ ] Before the switches pull request, Cal confirms in the Stripe Dashboard
      in test mode that the invoice finalization grace of subscription
      invoices is 1 hour, as `docs/ops/deploy.md`, "Billing Activation",
      says, and records the date there. The overage worker uses the same
      grace to decide whether a report still reaches the invoice of its
      period. The Milestone 22 comparison of 2026-12-11 added this step.
- [ ] Add `branchSandboxes` to the repository variable
      `MKC_MAIN_PREVIEW_APP_CONFIG`: `enabled: true`, the reference of
      `mokly-branch-v2` as `template`, `deploymentId: main-preview-branches`
      and `perProcess: 4`. The deployment ID must differ from
      `main-preview-builds`. Do it only after Milestone 22 merges, because
      the renderer of the old `main` refuses an unknown member.
- [ ] Prepare the legal change in a pull request of its own into `main`,
      which merges before the switches pull request below, as review
      findings 3701 E, 3952 D and 4150 A say. The site publishes only from
      `main`, and `main-preview` has no site, so the one public text covers
      `main-preview` with the switches on and production with them off.
      Each sentence stays true in both, and also while every switch is
      still off. This has one cost: between the two merges, the pages state
      processing that no environment runs yet. Cal approves the wording and
      the effective date:
  - [ ] The kept GitHub token: with the switch on, each GitHub sign-in and
        connection keeps the member's GitHub user token and refresh token,
        encrypted, and a turn's push and Open pull request use it. A later
        sign-in that keeps a token replaces it. A disconnect of GitHub or a
        deletion of the account deletes it. A token that GitHub refuses to
        refresh stays until then. Change sections 2, 4, 6 and 7 of
        `apps/site/src/content/legal/privacy.md`, whose section 7 now says
        that Mokly stores no GitHub user token, and sections 3 and 4 of
        `apps/site/src/content/legal/security.md`, which say the same.
  - [ ] The saved agent logins: with the switch on, a member can save a
        Claude subscription token, an Anthropic API key or an own endpoint
        with its key, and an owner or an admin can save a workspace login,
        each sealed with the key list that seals the kept GitHub token. A
        replace or a remove deletes a login, and so does the deletion of its
        account or its workspace. Change sections 2 and 7 of
        `apps/site/src/content/legal/privacy.md`, whose section 2 names no
        stored model credential, and
        `apps/site/src/content/legal/security.md`.
  - [ ] Anthropic's turns: Anthropic serves each turn of an agent session
        that runs on a Claude subscription, an Anthropic API key or Mokly
        credits, as `plans/follow-ups/legal-pages-omit-two-providers.md`
        says. Widen Anthropic's purpose to turns. Stripe and E2B stay in
        that item, unless Cal takes them in the same review.
  - [ ] Session titles, when the title key exists: Anthropic receives at
        most the first 4,000 characters of the first message of a session
        to name it. With no title key, it receives no part of the message.
  - [ ] Move each copy of the effective date of each changed page: the
        site tests, the legal drawings under
        `docs/mockups/src/screens/design/site/parts/legal-documents.tsx`
        and their tests. Change the Security drawing, which says that
        Mokly stores token digests instead of credentials. Change
        `docs/protocol/cloud/site-legal.md` in this legal pull request, not
        in the switches pull request, so that the contract and the pages
        change together and the switch changes no stated fact.
  - [ ] Cal decides whether the change is material under section 12 of
        the Privacy Policy. If it is, Cal sends the notice before the
        switches pull request merges.
- [ ] Verify, commit and review the legal pull request, then open and merge
      it:
  - [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
  - [ ] Commit with Conventional Commits and push the branch.
  - [ ] Review the complete local diff against `origin/main` with the
        `implementation-review` skill after the push. Report the findings,
        then apply the fix rule: fix the `fix now` findings, record
        follow-up items under `plans/follow-ups/` for the rest, re-review
        once, and report.
  - [ ] After the merge, check that **Deploy Main Site** of the merge commit
        of the legal pull request passed, and that the live
        `https://mokly.ai/privacy/` and `https://mokly.ai/security/` pages
        show the new effective date.
- [x] Open the switches pull request into `main`. It sets
      `agentLogins.enabled: true` and `moklyCredits.enabled: true`, and
      `sessionTitles.enabled: true` when the title key exists, in
      `infra/helm/mokly-cloud/environments/main-preview.yaml` only.
      Production keeps every switch off, and the pull request carries no
      legal text. Branch:
      `calummoore/agents-panel-m17-switches-pull-request-7sma`. Before it
      opens:
  - [x] Search `docs/`, the live parts of `plans/` and every `README.md`
        for each switch that the pull request changes. Update each passage
        that states the old value of an overlay (review finding 4310).
        After the last doc edit, also find each line pointer in `plans/`
        into each page that the pull request edits, and correct it by its
        target text (review finding 4312).
    - Result of 2026-12-12: the passages of `docs/ops/secrets.md`,
      `docs/ops/mokly-keys.md`, `infra/README.md`,
      `infra/helm/mokly-cloud/README.md` and the follow-up items that
      stated the old values now say that production keeps the switches off
      and that `main-preview` turns them on. Each line pointer in `plans/`
      into a page that the pull request edits matches its target text.
  - [x] Run the targeted tests named in `AGENTS.md`.
    - Result of 2026-12-12: the Helm check, the infrastructure contract
      tests and the Markdown checks passed. The local repository suite
      passed its checks and stopped in the Rust test build on a full disk.
  - [x] Run the complete gate named in `AGENTS.md`. The CI of the pull
        request runs it. Tick this TODO when that CI passes.
    - Result of 2026-12-12: CI run 48996108739 of `35015ae96`, after the
      merge of `main` with #861, passed the complete gate.
  - [x] Commit with Conventional Commits and push the branch.
  - [x] Review the complete local diff against `origin/main` with the
        `implementation-review` skill after the push. Report the findings,
        then apply the fix rule: fix the `fix now` findings, record
        follow-up items under `plans/follow-ups/` for the rest, re-review
        once, and report.
    - Result of 2026-12-12: one review round with no re-review, as Cal's
      message of 2026-12-12 set, gave findings 4460 to 4462. The fix round
      fixed all three, 4460 with the rollback step of the merge TODO below.
      `plans/follow-ups/rollback-keeps-the-newer-api-secret-list.md` holds
      its chart fix.
  - Result of 2026-12-12: [PR #862](https://github.com/mokly-ai/mokly/pull/862)
    is open as a draft. It stays a draft until Cal says that the secrets
    and the variable exist.
- [ ] Before the switches pull request merges, check that Cal answered
      `plans/follow-ups/gateway-buffers-parallel-large-bodies.md`, the item
      that holds the switches pull request of `main-preview`, and that the
      fix of the answer is on `main`, or that Cal accepted it open. Land the
      fix of `plans/follow-ups/own-endpoint-destination-rule.md` first,
      because its harm needs the switch (the triage of 2026-12-12).
- [ ] Merge the switches pull request after the secrets and the variable
      above, because a CSI mount of a secret with no version stops the API
      pods, and after the live check of the legal pull request above. Its
      Deploy run passes when:
  - [ ] The plan job renders `branchSandboxes.enabled: true` with the
        reference of `mokly-branch-v2`.
  - [ ] `GET /v1/configuration` on `https://br-main.preview.api.mokly.ai`
        answers `agentLogins: true` and `branchSandboxes: true`.
  - [ ] No start log of a new API pod has
        `Mokly credits are off: MKC_ANTHROPIC_API_KEY is not set` or
        `mokly key refused`.
  - [ ] When the Deploy run of the merge rolls back, roll forward with a new
        Deploy run, or with a pull request that reverts the two values. Or
        reconcile the hook objects as `docs/ops/deploy.md`, "Recovery", says,
        and then restart the API pods with
        `kubectl -n mkc-main-preview rollout restart deployment/api`. A
        rollback keeps the newer `api-secrets` list, so API pods that start
        after the rollback still mount `secret-keys` and `anthropic-api-key`,
        and a key with no version stops them (review finding 4460).
        `plans/follow-ups/rollback-keeps-the-newer-api-secret-list.md` holds
        the chart fix for each rollback.
- [ ] After both Deploy jobs of the merge of Milestone 22 pass, open a values
      pull request that turns the release value of decision 3750 D,
      `api.billingOverageWrites`, on for `main-preview`. Owner: the
      orchestrator of this plan (Cal's answer of 2026-12-11). The pull request
      sets `api.billingOverageWrites: true` in
      `infra/helm/mokly-cloud/environments/main-preview.yaml`, changes the
      `main-preview` entry of `DEFAULTS` in
      `infra/helm/tests/overage_writes_contract.py` to `"true"`, runs
      `python3 infra/helm/tests/check.py --update` and reviews the goldens of
      `main-preview`, and updates the sentences that say neither stable
      overlay sets the value, in the Helm README, `docs/ops/environment.md`
      and `docs/ops/billing-smoke.md`. It also applies fix D of review
      finding 4201, which edits the same sentences: the saved Checkout
      request keeps its metered line while the writes are off. Just before
      it merges, run the check of `docs/ops/deploy.md`, "Images, Migration
      And Rollout", for `main-preview`: the API that serves and the deployed
      Helm release both contain the merge of Milestone 22 (fix D of review
      finding 4200, with findings 4300 and 4304).
      Verify, commit and review it, then open and merge it. Branch:
      `calummoore/agents-panel-after-the-first-merge-oion`.
  - [x] Just before the merge, run the check of `docs/ops/deploy.md` for
        `main-preview`.
    - Passed on 2026-12-12. Before #857 merged, Deploy run 48908142123 of
      `51f6b6d9b` had passed every job, no later Deploy run existed, and
      `GET /v1/health` on both stable APIs gave `51f6b6d9b`, the commit that
      added the metered reader. Step 4, the `helm get values` read of the
      deployed Helm revision, ran later that day on Cal's Mac, after #857
      deployed: revision 310 of `mokly-cloud` in `mkc-main-preview`
      (updated 08:48:07Z, `api.billingOverageWrites: true`) has `revision`
      `a8474de77`, and `git merge-base --is-ancestor 51f6b6d9b a8474de77`
      exits 0.
  - [x] Open and merge the pull request.
    - Result of 2026-12-12: [PR #857](https://github.com/mokly-ai/mokly/pull/857)
      merged as `a8474de77`.
  - [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
    - Result of 2026-12-12: Cal's message of 2026-12-12 named the checks
      that the change touches. The Helm check, the infrastructure contract
      tests, the Markdown checks, `cargo fmt`, the file-length checks,
      Clippy of `mkc-api` and the Checkout replay tests passed. The local
      repository suite stopped twice on a full disk. The CI of the pull
      request runs the complete gate.
  - [x] Commit with Conventional Commits and push the branch.
  - [x] Review the complete local diff against `origin/main` with the
        `implementation-review` skill after the push. Report the findings,
        then apply the fix rule: fix the `fix now` findings, record
        follow-up items under `plans/follow-ups/` for the rest, re-review
        once, and report.
    - Result of 2026-12-12: round 1 gave findings 4300 to 4302, and round 2
      gave 4303 to 4307. Both fix rounds fixed every confirmed finding. The
      check of 4306 removed it as outside the scope, and it became
      `plans/follow-ups/billing-smoke-log-outcomes-overstated.md`. A new
      problem outside the scope became
      `plans/follow-ups/checkout-refusal-release-untested.md`.
  - [ ] After its Deploy run passes, check that a live Team subscription of
        `main-preview` gains the metered line within one seat pass of 60
        seconds, and that the Stripe check of the Agent overage item in the
        walkthrough of `docs/ops/billing-smoke.md` passes.
- [ ] After that values pull request, answer the Stripe question of decision
      3753 A in Stripe test mode on `main-preview`. Delete a Team test
      workspace that changed seats and has overage in the period, and read
      its final invoice: does it bill the overage line, and the seat line?
      To get such a workspace, follow the deletion step of the walkthrough of
      `docs/ops/billing-smoke.md`, and add a seat after the trial ends. Wait
      until Stripe shows the proration item of that seat before you send the
      test meter event. Record the result in
      `plans/follow-ups/workspace-deletion-drops-unbilled-overage.md`.
- [ ] Run a branch on `main-preview` with E2B and Claude: make the branch,
      see the live screens, push, and open the pull request on a test
      repository. Only `main-preview` can run the proof, because the chart
      and the release values refuse branch sandboxes, Mokly credits and the
      GitHub App in PR previews. Check `gh` in a turn. It passes
      when:
  - `command -v gh` prints the `gh` wrapper in the `bin` folder of the run
    folder of `mokly connect`.
  - `gh auth status` names the proof member, with the source `GH_TOKEN`.
  - `gh pr list --repo mokly-ai/mokly-build-smoke --limit 1` succeeds.

  Then, in the same turn, run one `gh` call without the socket of the
  runner, as a call outside a turn has none:
  `env -u AGENT_RUNNER_SOCKET -u AGENT_RUNNER_KEY gh pr list --repo mokly-ai/mokly-build-smoke --limit 1`.
  It passes when it fails with GitHub's 401. Without a token, the wrapper
  gives `gh` a fixed value that is not a credential in place of each GitHub
  token, so no saved login is the credential of the call.

- [ ] Prove that a turn on Mokly credits charges the pool, and that a turn on
      an own login does not.
- [ ] Measure the cost of a typical session for decision 17, and save the
      numbers under `.context/agents-panel/`.
- [ ] Check the three facts of decision 474 C end to end on `main-preview`:
      the lifetime of a scoped token (GitHub's `expires_at`, and whether
      the token works until then), whether its revoke at turn end leaves the
      member's user token working, and whether a refresh of the user token
      ends the scoped token of a running turn. The Git credential route
      already makes a new scoped token at the next Git request after a
      refresh of the user token, or 1 minute before `expires_at`. If the
      revoke ends the user token, or a refresh ends a running turn's token
      in a way that the next Git request does not cover, ask Cal: option E
      of item 474, an installation token for each turn, reverses part of
      decision 180. Cal's answer 1790 D of 2026-12-09 moved this check here
      from Milestone 45.

`.context/agents-panel/m17/` holds the investigation report and a dated
draft of the runbook. The TODOs above hold the pass results.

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

- [x] Add the usage ledger, the pools in `Entitlements`, the price table, and
      the minute counts. Branch: `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`.
- [x] Add the metered overage price, the owner's monthly limit, and the
      monthly reset. Branch: `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`.
- [x] Write the amounts of decision 17 into `CATALOGUE`, `billing.md`,
      `site-pricing.md`, the site's plan facts and the mockups: `poolAmounts`
      in `docs/mockups/src/fixtures/agent-usage.ts` and the expected copy in
      `docs/mockups/src/_tests_/design-site-pricing-copy.ts`. Change them
      again only if Milestone 17's check needs it. Branch: `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`.
- [x] Propose the reason code of a start or a turn that a spent Free pool
      refuses as one decision, then add it to the code, the reason catalogue
      and `agent-usage.md` in one change (a finding of the Milestone 4
      review, 2026-12-03). Cal chose 500 E and 501 E on 2026-12-04. This
      milestone builds the parts below, and Milestones 9, 11, 13 and 39
      build the rest. Branch:
      `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`.
  - [x] The reason `agent-minutes-spent`, `failed-precondition` 400, with the
        data `{plan, resetsAt, minutes}`, from the agent branch start, the
        session start and the send route. It comes after the permission and
        `plan-required` checks and before every later refusal. Its row goes
        into the reason catalogue of `rest-api.md` in the same change.
  - [x] The Team stop: `sandbox_time_available` is false on Team when the
        session minutes are spent and no overage room is left, at a spent
        limit, at the default limit of zero, or with a failed overage price.
  - [x] The spent fact of the project read for a reader who can start: the
        plan, the reset time and the minutes, or null, from a pool read that
        neither locks nor writes.
  - [x] The refusal, the Team stop, the spent fact and the Team notice in
        `agent-usage.md`, and the refusal and its order in
        `agent-sessions.md`.
- [x] Build my design calls of 2026-12-05 from the Milestone 19 review, as
      the design's "Usage" block gives them: 504 B, 550 D, 505 F, 551 F,
      553 E and 554 E, with decision 502 F. Change the billing pages that
      own each rule in the same change. Branch:
      `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`.
- [x] Build decision 552 B: one definition of compatible meter and price
      terms for creation, sync, startup and meter events, with the sync's
      price replacement and its meter report, and state it in
      `billing-catalogue.md`. Branch:
      `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`.

## Milestone 20: Usage screens

Tags: ui

Depends on: 1, 19, 44

- [x] Add the pool, the overage and its limit to the Billing pane. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.
- [x] Once the app's Billing pane draws the pool, remove the agent pool's
      allowances from `docs/mockups/src/_tests_/app-parity-allowances.ts`:
      "Save limit" on eight Billing drawings, and "Saving…" and "Saving the
      overage limit" on `product/settings/billing/limit-saving`. Delete
      `plans/follow-ups/agent-pool-drawn-before-the-app.md`. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.

The report is in `.context/agents-panel/m43-m20/reports/m20.md`, and the
browser check against `npm run dev:cloud` is under
`.context/agents-panel/m43-m20/m20-shots/`.

## Milestone 44: The overage minute price in the billing read

Depends on: 19

Milestone 20 found, before its work started, that the billing read carries no
overage minute price. The helper of the Billing pane's limit field names it:
"Overage costs {price} a minute and the list price of credits." (`billing.md`,
"Copy"), and the read's OpenAPI description says that the client never types a
price.

- [x] Add the catalogue's overage minute price to the agent pool of the billing
      read and of the limit write's answer, as `overageMinuteMillicents`: the
      catalogue amount on Team, and null on Free. Regenerate the OpenAPI document
      and the app's client types. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.

The report is in `.context/agents-panel/m43-m20/reports/m44.md`.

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

- [x] State decisions 31 C, 32 A, 33 A, 42 B, 44 A, 45 A, 50 B, 61 B and
      100 A, and the amounts of 17 A, in the pages that own them. Item 120
      went with decision 180, because no session ends. Milestone 31 states
      item 121 A.
- [x] State the Stripe price and meter of decision 41 A in
      `billing-catalogue.md`.
- [x] Record the reasons of decisions 13 and 14 when Cal gives them
      (decision 49). Cal confirmed them on 2026-12-04 (49 A). Milestone 30
      put them in `agent-usage.md` and `agent-logins.md`.

## Milestone 30: Rewrite the plan for the v1 direction

Depends on: Cal's answers to items 174 to 177, given on 2026-12-04

Decision 180 and the answers of 2026-12-04 are the requirements. The look
comes from the drafts that Cal approved on 2026-12-04, on the reference-only
branch `calummoore/agents-panel-v3-drafts`, which never merges. Branch:
`calummoore/agents-panel-m30-v1-rewrite-lfvc`.

- [x] Rewrite the summary, the design and the milestones for decision 180.
      Mark each decision and milestone that it replaces, with the date, and
      move the later work to "Later work".
- [x] List the changes that `mokly-connect` needs for v1 and send them to the
      orchestrator of this plan, which passes them to the workspace of that
      plan. This branch does not edit that plan. The list is in
      `.context/agents-panel/m30/mokly-connect-changes.md`.
- [x] Rework the session routes of Milestone 4 for agent branches, as the
      design's "The Milestone 4 routes, reworked" says, with a forward
      migration, the OpenAPI document, the generated app schema, and tests.
- [x] Redraw the agents panel mockups in the approved look: the + beside the
      branch selector, the New branch dialog and its Start from list, the
      start, the working turn, the session tab row with a draft tab and the
      session history, a hidden tab, the branch line with Open pull request,
      the draft on a branch that Mokly did not make, a paused sandbox, a lost
      sandbox, the limit, and the bar without the + for a reader with no
      GitHub account. Remove the Agent control, Publish, Update session,
      End session and the fork refusal from every drawing.
- [x] Update the flow `flows/product-agent` for the path of decision 74 B
      that decision 180 changed.
- [x] Update the protocol docs that decision 180 changes: `agent-sessions.md`,
      `github-app.md`, `github-app-requests.md`, `viewer-chrome.md`,
      `viewer-chrome-agent.md`, `agent-logins.md`, `agent-usage.md`,
      `model-gateway.md`, `settings-dialog.md`, `rest-api.md`,
      `persistence-boundaries.md`, `docs/architecture/cloud.md`,
      `docs/product-direction.md`, and the product mockups pages.
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test the
      changed pages, and save the screenshots under
      `.context/agents-panel/mockups/m30/`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 31: Answers of 2026-12-04 outside the rewrite

Depends on: none

- [x] Item 121 A: the Team limit line gives the reset date, "This workspace
      is at its overage limit until {date}", in `agent-logins.md` and the
      drawings.
- [x] Item 142 A: the Team credit lines and Billing's overage line name the
      period by the same rule as 121 A, in `agent-usage.md` and the drawings.
- [x] Item 143 A: `billing-catalogue.md` states that Mokly reports each whole
      cent when a workspace's exact overage reaches it, and drops the rest
      below one cent at the end of the period.
- [x] Item 158 B: the send route refuses blank text and drops the
      16,000-character limit, with its tests. State both rules in
      `agent-sessions.md`, and close
      `plans/follow-ups/agent-session-message-text-rule.md`.
- [x] Item 171 A: the `testing` skill change ran in its own workspace on
      `Firna-AI/skills`:
      [pull request #116](https://github.com/Firna-AI/skills/pull/116),
      merged on 2026-12-04 as `6aca0f9`. Its follow-up item is deleted.

## Milestone 32: GitHub access in branch sandboxes

Depends on: 4, 8, 30

Decision 180: the sandbox has `git` and `gh` with the member's token, as
Conductive's `docs/protocol/github-tokens.md` says.

- [x] Keep each member's GitHub App user token and refresh token encrypted,
      from the GitHub sign-in and from the connection of a GitHub account.
      Refresh it before it expires. Update `github-sign-in.md`, whose rule
      discards the provider tokens today.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Add the Git credential route that the runner's helper calls with a
      turn token. It answers the turn starter's user token only while the
      turn runs, and refuses an ended or unknown turn. The gateway's own
      route serves it, and the turn issuer names the starter's grant and the
      route. Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Give the gateway's login store the members' GitHub logins:
      `github_login`, one rotation right for each login across replicas
      (`lock_tokens`), a durable compare-and-write `TokenLock::save`,
      coherent reads while a right is held, and the renewal list, with each
      guarantee of the agent-runner page `docs/sidecar-stores.md`. Moved
      from Milestone 8 on 2026-12-06, because these are the first logins
      that rotate. Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Give each turn the starter's commit author: the display name of the
      GitHub account, or its login, and its GitHub no-reply address.
      Milestone 11 puts it in each turn command.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Check at each start that the project has a linked repository with an
      App installation. Decision 152 A asks for it.
  - [x] Propose the reason code as one decision: decision 1200, asked on
        2026-12-08. Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
  - [x] Add the check of decision 1200 E. A project that fails the rule gets
        `permission-denied`. `agent-sessions-routes.md` says so.
        Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Tell the app whether Mokly can use a project's repository. Serve it as
      `repositoryConnected` of the project read. One repository access rule
      gives it, and builds share that rule. The app then hides the + and the
      Agent tab, as decision 152 A says. The options check of decision 1200
      found this on 2026-12-08.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Serve the branch list of the New branch dialog's Start from, as the
      design says. The route is `listStartBranches`.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Request Contents write in the App registration, and change the
      registration table of `docs/ops/github-app-smoke.md` to it (item 47 A).
      The table says Contents write. Cal changes the deployed registrations
      before their first push. Milestone 17, the post-merge follow-up and
      `plans/follow-ups/github-app-registrations-unverified.md` hold that
      task.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Tell the app whether Mokly holds a usable token of the member. The
      sign-in notice of the calls from the docs of Milestone 30 needs it. The
      field is `githubTokenUsable` of the session read.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.
- [x] Test the route against Postgres: a running turn, an ended turn, an
      unknown turn, and a member whose token was revoked.
      Branch: `calummoore/agents-panel-m32-github-access-in-57bn`.

The briefs, the reports, the check logs and the test evidence are in
`.context/agents-panel/m32/`.

## Milestone 33: The Mokly MCP server

Depends on: 2, and the merge of `mokly-connect`

Decision 176 A. The server is MIT code of the Mokly CLI, because the cloud may
depend on Mokly and Mokly never depends on the cloud.

- [x] Add the Mokly MCP server to the CLI: list the catalogue's entries,
      render an entry to a picture, and read serve's build errors.
  - [x] Add the `mokly-mcp` crate and the hidden `mokly mcp` command, with
        the MCP stdio protocol, `list_entries` and `render_entry`, as the
        design calls of 2026-12-09 say.
        Branch: `calummoore/agents-panel-m33-mokly-mcp-server-kiaa`.
  - [x] Make a picture browser without Chromium's sandbox load only the
        serve origin, and say so in the answer line, as the call for item
        2279 says. Branch: `calummoore/agents-panel-m33-mcp-fallback-serve-only`.
  - [x] Read serve's build errors as decision 2200 answers: the route
        `/mokly-viewer/build.json` on `origin/main` (#813), and the
        `build_errors` tool with the rebuild line.
        Branch: `calummoore/agents-panel-m33-mcp-build-errors`.
- [x] State it in a protocol doc under `docs/protocol/` and in the CLI
      README. Branch: `calummoore/agents-panel-m33-mokly-mcp-server-kiaa`.
- [x] Test each tool against the example catalogue.
  - [x] Test `list_entries` and `render_entry` against the example
        catalogue. Branch: `calummoore/agents-panel-m33-mokly-mcp-server-kiaa`.
  - [x] Test the build errors tool against the example catalogue.
        Branch: `calummoore/agents-panel-m33-mcp-build-errors`.

The briefs, the reports, the check logs and the test evidence are in
`.context/agents-panel/m33/`.

## Milestone 34: Open pull request

Depends on: 32

Decision 177 B.

- [x] Record when an agent branch is on GitHub, from the App's `push` events.
      Branch: `calummoore/agents-panel-m34-open-pull-request-nler`.
- [x] Add the route that opens the agent branch's pull request into its start
      branch with the token of the member who presses Open pull request, and
      the pull request's number and state in the branch read.
      Branch: `calummoore/agents-panel-m34-open-pull-request-nler`.
  - [x] Let `runner-sidecar`'s `Gateway` give a fresh token of one GitHub
        login, in `Firna-AI/agent-runner`, and pin the merged commit. My call
        of 2026-12-08, under Cal's go-ahead of 2026-12-01:
        [PR #27](https://github.com/Firna-AI/agent-runner/pull/27), merged at
        `30e0f6b` on 2026-12-08. CI on agent-runner `main` passed.
        Branch: `calummoore/agents-panel-m34-open-pull-request-nler`.
- [x] Propose the reason codes of a refused pull request as one decision,
      then add them to the code, the reason catalogue and
      `github-app-requests.md` in one change.
  - [x] Propose the reason codes as one decision: decision 1500, asked on
        2026-12-08. Branch: `calummoore/agents-panel-m34-open-pull-request-nler`.
  - [x] Add the reasons of design call 1500 F, in the code, the reason
        catalogue, `agent-sessions-routes.md`, `github-app-requests.md` and
        the OpenAPI document, with a test of each cause.
        Branch: `calummoore/agents-panel-m34-pull-request-refusals-nler`.

The briefs, the reports, the check logs and the test evidence are in
`.context/agents-panel/m34/`.

## Milestone 35: Session tabs

Depends on: 4, 8

Decision 175 C and my calls of decision 180.

- [x] Store the tabs that each reader hid, with routes to hide a tab and to
      show it again from the session history. Branch:
      `calummoore/agents-panel-m35-session-tabs-crsp`.
- [x] Name each session from its first message with a small model, and store
      the title. Cal answered decision 1300 with I on 2026-12-08: a title key
      of Mokly's own, and the first line of the first message as the
      fallback. Branch: `calummoore/agents-panel-m35-session-tabs-crsp`.
- [x] Propose a free branch name for the New branch dialog, and let the
      start take it back, as the calls from the docs of Milestone 30 say.
      Branch: `calummoore/agents-panel-m35-session-tabs-crsp`.
- [x] Test both routes against Postgres. Branch:
      `calummoore/agents-panel-m35-session-tabs-crsp`.

The briefs, the reports, the test evidence and the check logs are in
`.context/agents-panel/m35/`.

## Milestone 36: A wider right panel for the host tab

Tags: ui

Depends on: 25, 30

The right panel grows from 312px to 440px while the Agent tab shows (my call
in decision 180). The MIT `@mokly/viewer` and `@mokly/ui` packages gain it. No
cloud code changes in this milestone.

- [x] Add a width to the host tab option of `@mokly/viewer`, and let the
      right panel of `@mokly/ui` take it while the host tab is current, with
      tests: 440px, and 412px below 73.75rem. Branch:
      `calummoore/agents-panel-m36-wider-right-panel-4vfa`.
- [x] State the width in `docs/protocol/mokly-viewer-api.md`. Branch:
      `calummoore/agents-panel-m36-wider-right-panel-4vfa`.

The check logs, the break checks of the new tests and the screenshots are in
`.context/agents-panel/m36/`.

## Milestone 37: Answers of 2026-12-04, second round

Depends on: none

- [x] Item 190: draw the clip's "Coming soon" popover in the composer of the
      Agent tab and of the New branch dialog, state it in
      `viewer-chrome-agent.md`, and add attachments to "Later work".
- [x] Item 210 D: move the Git branch rule of
      `crates/mkc-build-interface/src/input.rs` into `mkc_domain::validation`,
      use it on the agent branch start and on the build commands with one
      255-byte limit, and test `bad branch`, `..`, `feature//one` and `-x`.
      State the rule in `agent-sessions.md`, and delete
      `plans/follow-ups/agent-start-branch-name-rule.md`.

## Milestone 38: Mockups of a refused login

Tags: mockup

Depends on: 1

Decision 403 C: the Agents pane and the agent panel show a login that a
provider refused.

- [x] Draw the refused state of the Claude row in both Agents panes, with
      Replace. Branch:
      `calummoore/agents-panel-m38-refused-login-mockups-qgre`.
- [x] Draw the panel's line for a turn that skipped a refused login: the
      starter's personal login, or the workspace login. Branch:
      `calummoore/agents-panel-m38-refused-login-mockups-qgre`.
- [x] Update the design and the TODOs of this plan for each problem that
      the drawings show. Branch:
      `calummoore/agents-panel-m38-refused-login-mockups-qgre`.

The check logs, the report of the drawings and the screenshots are in
`.context/agents-panel/m38/`.

## Milestone 39: Docs of the refused login

Depends on: 38

The protocol pages hold the words of the panel and the panes, as
`agent-usage.md` holds the credit lines. The drawings of Milestone 38 add
words that no page states yet.

- [x] State in `settings-dialog.md`, "Agents Panes", that a refused row says
      "Stopped working" with Replace, and that Replace opens the Connect
      modal on the kind of the stored login.
- [x] State in `agent-logins.md`, "Login Order", and in
      `viewer-chrome-agent.md`, "The Agent Tab", the line of a turn that
      skipped a refused login: its words, its place over the composer and
      the credit line, Replace on the line of the starter's own login only,
      who reads it, when it shows, and that the phone sheet keeps its
      compact height, as for the credit line, as the calls from the mockups
      of Milestone 38 say.

The report of the docs implementor is in `.context/agents-panel/m39/`.

## Milestone 40: Mockups of the login writes

Tags: mockup

Depends on: 1, 38

Milestone 7 found that no drawing shows the writes of the Agents panes, while
every other settings modal draws its write in progress and its refusal. The
calls from the login panes in the design say what to draw.

- [x] Draw the Connect modal's write: Connect busy while it runs, and a
      refused connect with the registered write-failure fragment.
- [x] Draw Remove: the question in a modal over the row, in both panes, and
      its write in progress.
- [x] Draw the Agents panes of a deployment without the login key.
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test the
      changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      drawings show.

The report of the drawings, the check logs and the screenshots are in
`.context/agents-panel/m40/`.

## Milestone 41: Docs of the login writes

Depends on: 40

- [x] State in `settings-dialog.md`, "Agents Panes", the words of the
      drawings of Milestone 40: the Connect write, the Remove question and
      its write, and the panes of a deployment without the login key. The
      section moved to its own page, `settings-dialog-agents.md`, because the
      new words passed the 250-line cap of `settings-dialog.md`.

The report of the docs implementor is in `.context/agents-panel/m41/`.

## Milestone 42: Mockups of the login fields

Tags: mockup

Depends on: 40

The Connect forms of Milestone 7 found two field types in the drawings that
misbehave in a browser. The calls from the login panes in the design say
what to draw.

- [x] Give the registered input a `secret` type, which masks its value,
      asks for no saved password and is never rewritten by the keyboard, and
      draw the subscription token, the API key and the endpoint's key with
      it.
- [x] Draw the endpoint's address with the `identifier` type, as the slug
      fields are drawn.
- [x] Run the mockup checks named in `docs/mockups/README.md`.

The report and the screenshots are in `.context/agents-panel/m7/`, with the
names `m42-*`.

## Milestone 43: Mockups of spent session minutes

Tags: mockup

Depends on: none

Decisions 500 E and 501 E give Team a spent notice of its own, and let each
reader who can start see a spent notice before a send. No drawing shows
either yet. `agent-usage.md` ("Where Readers See It") gives the copy.

- [x] Draw the Team spent notice in the Agent tab for an owner, with
      **Open billing**, and for a member who is not an owner, with "Ask an
      owner to raise the overage limit.". The notice names the day on which
      the billing period renews, and the pill says Paused, as the Free
      drawings `credits/spent` and `credits/spent/reader` show. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.
- [x] Draw the New branch dialog, and the draft tab of the tab row's +, on a
      spent pool. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.
- [x] Draw the log notes of a turn that Mokly stopped when the session
      minutes ran out, and when the Mokly credits ran out, beside the
      `stopped/time-limit` drawing. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.
- [x] List the new drawings in `product-mockups-viewer-agent.md`. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.
- [x] Run the mockup checks named in `docs/mockups/README.md`. Smoke-test
      the changed pages. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. Branch:
      `calummoore/agents-panel-m43-and-m20-usage-screens-z03g`.

The report and the screenshots are in `.context/agents-panel/m43-m20/`, with
the report in `reports/m43.md` and the pictures under `m43/`.

## Milestone 45: A GitHub token for each turn

Depends on: 32

Cal answered two follow-up items of the plan `mokly-connect` on 2026-12-08:

- **473 A:** the sessions of several members keep sharing the sandbox of
  their branch, as in Conductive (its decision 121). The docs state the
  risk: while a turn runs, code of another session in the same sandbox can
  use the turn token and the GitHub token of that turn.
- **474 C:** each turn gets a GitHub token of its own, scoped to the
  repository of the branch, and the API revokes it when the turn ends. The
  member's user token never enters a sandbox. The API makes the token with
  GitHub's `POST /applications/{client_id}/token/scoped` from the user
  token of the turn's starter, with the permissions `contents: write`,
  `pull_requests: write` and `metadata: read`, and revokes it with
  `DELETE /applications/{client_id}/token`. Both calls use the client ID
  and the client secret of the App.

GitHub's docs do not give three facts that 474 C depends on: the lifetime of
a scoped token, whether its revoke leaves the user token working, and
whether a refresh of the user token ends a scoped token in a running turn.
GitHub cannot scope a token to one branch, so during the turn a copied
token can push to each branch of the repository that the member can push
to.

- [x] State 473 A and 474 C in the section "Agent Branches" of
      `docs/protocol/cloud/github-app-requests.md`, and in each other page
      that describes the Git credential route, with a status line that
      links this milestone. Say that work outside the repository of the
      branch, such as a private Git dependency from another repository,
      gets no token, and that branch protection of the default branch is
      the guard against a push to it. No page got the status line, because
      this branch also builds the behaviour (the calls from Milestone 45).
      Branch: `calummoore/agents-panel-m45-github-token-for-each-4bq8`.
- Cal's answer 1790 D of 2026-12-09 moved the TODO that tests the three
  facts against a real GitHub App to the live proof of Milestone 17, so this
  milestone keeps no spike.
- [x] Give each turn a scoped token at its first Git request, keep it for
      the turn, and revoke it when the turn ends. A failed revoke is
      retried and logged, and the token then lives to its own expiry.
      Whether the Mokly login store or the Git route of agent-runner makes
      the token is a design call. A change in agent-runner needs its own
      pull request there and a new pin. The API makes the token in a Git
      credential route of its own, so agent-runner does not change.
      Branch: `calummoore/agents-panel-m45-github-token-for-each-4bq8`.
- [x] Test that no sandbox receives a user token, that the Git credential
      route answers only the scoped token of a running turn, and that the
      end of a turn revokes it.
      Branch: `calummoore/agents-panel-m45-github-token-for-each-4bq8`.

The briefs, the reports, the check logs, the test evidence and the spike
procedure are in `.context/agents-panel/m45/`.

## Milestone 46: Hold the cost of each request on Mokly credits

Depends on: 8

Review finding 1600 of the last TODO of Milestone 8, a High security
finding. The revocation store checks a turn's Mokly credits when each request
starts, and the usage sink charges each answer when it ends. Code in the
sandbox holds the turn token, so it can start many requests at once, and each
one passes the check. Mokly then absorbs every answer past the credits, with
no bound. The finding check of 2026-12-08 also found that a project delete
removes the turn row by cascade, so the sink charges no answer of that turn
that is still in progress. My call of 2026-12-08 under rule 185 (option D of
the finding): Mokly holds the largest cost of each request before the gateway
forwards it. Mokly credits stay off until this milestone is complete, because
no plan work reaches `main` before the plan's pull request, and both stable
overlays keep `moklyCredits.enabled` false.

- [x] Give `runner-sidecar` a request-start hook and a request-end hook for
      a backend, in a pull request in `Firna-AI/agent-runner`, and move the
      pin to its merge. The start hook sees the request ID, the turn token's
      claims, the route and the body, and it can refuse the request. The end
      hook sees the status of the answer and whether a usage record follows,
      and each usage record carries its request ID. A request that the start
      hook refused gives no end call. Merged as
      [PR #29](https://github.com/Firna-AI/agent-runner/pull/29),
      `ee58a2d`, on 2026-12-08, and CI on agent-runner `main` passed. Branch
      (agent-runner): `calummoore/m46-runner-sidecar-request-hooks-mni3`.
      Branch:
      `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`.
- [x] Hold the largest cost of each metered request of a turn on Mokly
      credits for its payer, in Postgres, before the gateway forwards it.
      The largest cost is the list price of the body's model for its input
      and for `max_tokens` of output. A hold keeps the whole largest cost,
      and a request starts only while the payer's other holds leave a credit,
      so the payer can use the last credits, and the requests that run at
      once pass them by less than one request. Refuse the request when no
      credits are left after the payer's other holds. The end hook ends a
      hold of a failed answer, and the usage record ends the hold of a 2xx
      answer. An expiry ends the hold of a lost record. The Git route and
      `count_tokens` take no hold. Branch:
      `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`.
- [x] Charge each answer to the payer that its hold names, so that a
      project delete during the answer still charges it. Keep the refusal
      of each request of a turn whose Mokly credits are spent,
      `count_tokens` included, as `model-gateway.md` "Metering" states
      (review 1606). Whether the start hook or the revocation store refuses
      them is a design call of this milestone. The API's Git credential
      route refuses a spent turn's Git requests itself, with the shared
      credits rule. So the hold work must keep that route in step. Branch:
      `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`.
- [x] Tests: parallel requests of one payer never pass the credits that are
      left by more than one request, a failed answer ends its hold, and an
      answer that ends after its project was deleted is charged. Branch:
      `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`.
- [x] Narrow the status lines of `agent-usage.md` and `model-gateway.md`
      that link this milestone. Branch:
      `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`.

If no agent-runner release can come in time, the fallback is option E of the
finding: a Mokly layer around the gateway router reads the body and holds the
largest cost itself.

My calls of 2026-12-08 for this milestone are in the design, under "Calls
from the credit holds". The brief, the ledger and the test evidence are in
`.context/m46/`.

## Milestone 47: Mockups of the answers of Open pull request

Tags: mockup

Depends on: 34

Design call 1500 F gives Open pull request three refusals of its own and a
200 answer for an open pull request. No drawing shows them yet.

- [x] Draw the branch line of the Agent tab after each answer: the link
      after a 200 answer, the sign-in notice after
      `github-sign-in-required`, and a line after `pull-request-no-commits`,
      after `start-branch-missing` and after `permission-denied` for
      GitHub's refusal of the member, on desktop and on a phone. The
      `agent/pull-request` drawing serves the 201 and the 200 answer. Its four
      variants and the `failed` screen draw each refusal by the Write failure
      rule, and the sign-in refusal as a link above the branch line, as the
      review of 2026-12-09 asked. Branch:
      `calummoore/agents-panel-m47-open-pull-request-xn9g`.
- [x] State the words in `viewer-chrome-agent.md`, and check them against
      `product-copy.md`. Branch: `calummoore/agents-panel-m47-open-pull-request-xn9g`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. The calls from the mockups of Milestone 47 give them, and
      the Milestone 13 TODO of the answers now names the line under the
      branch line. Branch: `calummoore/agents-panel-m47-open-pull-request-xn9g`.

The prompts, the check logs and the screenshots are in
`.context/agents-panel/m47/`.

## Milestone 48: Agent tab problems found by the review of Milestone 47

Tags: mockup

Depends on: none

The review of Milestone 47 on 2026-12-09 found these problems in the Agent
tab's drawings outside its scope. None of them is on `origin/main`.

- [x] Give the sign-in notice ("Sign in with GitHub again to send a
      message") and the no-login notice ("Connect Claude to send a message")
      titles that do not repeat their buttons, as `product-copy.md` asks
      (call 2300). Branch: `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`.
- [x] Draw Open pull request while its request runs, with the working word
      and the spinner of the Write in progress rule of `folio-chrome.md`
      (call 2301). Branch: `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`.
- [x] Show the start branch's whole name on a phone. The branch line
      shortens it and gives the whole name only as a tooltip, which a phone
      does not show (call 2302). Branch: `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`.
- [x] Draw the refusal at the workspace's limit (`LimitNotice`) by the Write
      failure rule, as an alert with Details and the request reference
      (call 2303; the component is now `LimitRefusal`). Branch: `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`.
- [x] Draw the New branch dialog with the sign-in notice, which
      `viewer-chrome-agent.md` gives it (call 2304). Branch: `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`.
- [x] Say and draw where a member who does not start the shown session reads
      the sign-in notice. That member's composer place says "{starter} runs
      this session." (call 2305). Branch: `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`.

The calls from the mockups of Milestone 48 give the design. The review of
2026-12-09 found 2306 to 2309, all fixed in the branch. Its follow-up items
are `agent-refusals-missing-from-refusal-spec.md`,
`agent-notice-order-spent-and-sign-in.md`,
`agent-branch-line-grows-with-pull-request-link.md`,
`agent-start-limit-refusal-in-new-branch-dialog.md`,
`app-write-failure-test-checks-order-only.md`,
`agent-spent-notice-on-default-branch-draft.md`, and the wider fixes
`busy-controls-keep-their-width.md` (2306) and
`write-failure-cause-next-to-control.md` (2307). The screenshots and the
check logs are in `.context/agents-panel/m48/`.

## Milestone 49: Credits that change under a running hold

Depends on: 46

Review findings 1907 and 1911 of Milestone 46, two High security items. A
hold counts the credits of the plan when its request starts, but the answer
charges the plan, the period, the pool and the overage room of the moment
when it ends. So a plan change, a period end, a lower overage limit or a
removed Editor seat while requests run lets their answers pass the credits
that their holds counted, and Mokly absorbs the rest (1907). A workspace
delete removes the holds of its running requests, so their answers charge
nobody, and the payer's trial credit is free again at once (1911). The
orchestrator settled both on 2026-12-09 under rule 185, which Cal can
reverse: 1907 D and 1911 A. Mokly credits must not be turned on before this
milestone is complete. Both stable overlays keep `moklyCredits.enabled`
false, and "First Key" of the Mokly keys runbook says so before the step that
turns them on.

- [x] Record in this plan, in `first-key-names-no-blocking-items.md` and in
      the Mokly keys runbook that Mokly credits must not be turned on before
      this milestone is complete.
- [x] Record on each hold the credits that it takes: the payer's trial
      credit, or the Team period with the pool's credits and the overage
      limit that the hold counts. A new migration adds the columns, because
      the migration of Milestone 46 is merged.
- [x] Charge each held answer to the credits and the period that its hold
      took, at the time of its request's start (1907 D). A trial hold's
      answer spends the trial credit. A pool hold's answer takes the pool and
      the overage room of its Team period, also after a return to Free, with
      at least the pool's credits and the overage limit that its hold
      counted.
- [x] Keep each hold through a delete of its workspace (1911 A). The answer
      of a trial hold spends its payer's trial credit, with no ledger entry,
      and Mokly absorbs the answer of a pool hold. Each new hold also prunes
      the payer's expired holds.
- [x] Tests: an upgrade, a return to Free by time and by Stripe's event of
      the deleted subscription, a lower overage limit, a removed Editor seat,
      an answer across a renewal, and an answer after the delete of its
      workspace, for a trial hold and for a pool hold.
- [x] State the new behaviour in "Pools" and "The Meter" of `agent-usage.md`,
      in "Holds" and "The End Of A Hold" of `agent-credit-holds.md` and in
      the holds of `persistence-boundaries.md`, delete the items
      `running-holds-leave-their-credits.md` and
      `workspace-delete-drops-running-holds.md`, and remove their names from
      the status line of `agent-credit-holds.md` and from the other items.
- [x] Review the branch with the `implementation-review` skill, one round,
      and apply its fix rule. Number its findings from 1920. Round 1 found
      1920 to 1922, and its High fix of 1920 allowed a second round, which
      found 1923 to 1927.

The test runs, the mutation results and the check reports are in
`.context/m49/`.

## Milestone 50: Diffs of the changed files

Depends on: 11, 12

Milestone 11 moved the diffs here on 2026-12-09 (call 33 of "Calls from the
turns (Milestone 11)"). The runner gives a diff only as a reply to a
`files.diff` command, on the runner channel of the replica that holds the
link, so a diff needs a request through the link, as the screen requests of
Milestone 12 have.

- [x] Add a read of the diff of one changed file of an agent branch, for a
      reader with member access. The replica that takes the request asks the
      replica that holds the branch's link, which sends `files.diff` to the
      runner and answers its reply. A paused or lost sandbox, and a runner
      that does not answer in time, get a refusal of their own. State the
      route and its refusals in the new page `agent-sessions-diffs.md`, which
      `agent-sessions-routes.md` links (call 3109), and the reason catalogue
      in the same change.
      Branch: `calummoore/agents-panel-m50-diffs-of-the-changed-u4vm`.
- [x] The read finds the file's real path in the runner's own report, never
      from the shown path, and its answer gives `path` and `baseBranch`
      through the function of call 50 of "Calls from the turns (Milestone
      11)", so that a reader gets the runner's display copies.
      Branch: `calummoore/agents-panel-m50-diffs-of-the-changed-u4vm`.
- [x] Test a diff through a second replica, and the answer of a runner that
      is offline. Branch: `calummoore/agents-panel-m50-diffs-of-the-changed-u4vm`.
- [x] Review the branch with the `implementation-review` skill, one round,
      and apply its fix rule. A second round runs only after a fix of a High
      finding. Number its findings from 3111. Round 1 found 3111 to 3116: it
      fixed 3111, 3114, 3115 and 3116, and deferred 3112 and 3113 to
      follow-up items. Its High fix of 3111 allowed a second round, which
      found 3117 to 3121: the check of 3117 removed it, and the round fixed
      3118 to 3121.
      Branch: `calummoore/agents-panel-m50-diffs-of-the-changed-u4vm`.

The briefs, the reports, the failure proofs and the repeat runs are in
`.context/m50/`.

## Milestone 22: First pull request into `main`

Depends on: every other milestone except 17 and 67. On 2026-12-11, after
#853 merged Milestones 13 and 66, every milestone except 17 and 67 is
complete. Milestone 17 runs on the merged code, and Milestone 67 follows it.

Done on 2026-12-12. #855 merged as `51f6b6d9b`, and its Foundation run
48908142083 and Deploy run 48908142123 passed every job. Cal skipped the
Stripe check of the metered line on 2026-12-12, so that TODO is closed as
skipped, not as passed.

Decision 3400 A: this pull request merges the code into `main` as a dark
release, and the plan stays in `main`. The dark release means that the three
agent switches `agentLogins`, `moklyCredits` and `branchSandboxes` stay off
in both stable environments, `main-preview` and production, and
`sessionTitles` stays off too. PR previews keep `agentLogins` on by design,
and they run no branch sandbox, no Mokly credits and no GitHub, so no agent
session runs in them. Billing stays on:
the billing parts of the agents work ship live, as decision 3404 A says. The
Billing pane shows the agent pool and the overage limit, and the Deploy run
creates the overage meter and price in live Stripe. The release value of
decision 3750 D keeps the metered overage line of Team Checkout and of the
billing worker off in this deploy. A values pull request of each stable
environment turns it on after both Deploy jobs of this merge pass, as
Milestone 17 and "Post-merge follow-up" say. The line stays at zero while no
agent runs. `agentLogins`, `sessionTitles` and `moklyCredits` are `false` in
`infra/helm/mokly-cloud/values.yaml` and in the stable overlays
`infra/helm/mokly-cloud/environments/main-preview.yaml` and
`infra/helm/mokly-cloud/environments/production.yaml`. `branchSandboxes` is
`false` in `values.yaml`, and only the repository variables
`MKC_MAIN_PREVIEW_APP_CONFIG` and `MKC_PRODUCTION_APP_CONFIG` can turn it on.
Milestone 17 runs after this merge, and Milestone 67 deletes the plan.

- [x] Before this pull request merges, Cal adds the meter rights to the four
      restricted Stripe keys, as decision 3401 A says. An edit keeps each key
      value, so Secret Manager does not change:
  - [x] Test mode, the key in `mkc-main-preview-stripe-catalogue-key`: add
        Billing Meters write.
  - [x] Live mode, the key in `mkc-production-stripe-catalogue-key`: add
        Billing Meters write.
  - [x] Test mode, the key in `mkc-main-preview-stripe-secret-key`, and live
        mode, the key in `mkc-production-stripe-secret-key`: add Billing
        Meters read and Billing Meter Events write.
  - [x] Record the date of the test-mode edits in `docs/ops/deploy.md`,
        "Billing Activation", and the date of the live-mode edits in
        `docs/ops/production.md`, "Billing".
  - Done on 2026-12-11: Cal edited the four keys in place, in test and live
    mode, with no new key and so no new secret version.
- [x] Before this pull request merges, compare `docs/ops/`, `infra/` and
      `.github/workflows/` with `origin/main`. Make each setup step outside
      the repository that the merged code needs a TODO of this milestone
      before the merge, such as key rights, App permissions and secret
      versions, as the wider fix D of decision 3401 says. Design call of
      2026-12-11 by the branch
      `calummoore/agents-panel-m17-live-proof-preparation-9apm`, which Cal
      can reverse: it adds a manual step before the merge, no gate, and it
      changes no answer of Cal. Branch:
      `calummoore/agents-panel-m22-first-pull-request-into-m898`.
  - Result of 2026-12-11: the branch changes no workflow. With every agent
    switch off, the merged code needs one setup step outside the repository
    before the merge: the Stripe key rights of the first TODO, which Cal
    does. The Foundation run and the Deploy run of the merge commit create
    the three new secret IDs with their reader grants, the three new alerts,
    and the gateway and Serve stream routes, with no manual step. The other
    setup steps apply only when an agent switch goes on: Milestone 17 holds
    those of `main-preview`, and "Post-merge follow-up" holds those of
    production. The comparison is in
    `.context/agents-panel/m22-operations-comparison.md`.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      The main merge resolutions are recorded in `.context/agents-panel/merge-main.md`.
  - Result of 2026-12-11: every suite of the complete gate passed on
    `f27eeba7c`. The infrastructure suite passed on a rerun, after the
    BuildKit daemon of the machine was started; its first run stopped at
    the image check with no daemon. The evidence is in
    `.context/agents-panel/gate/`.
- [x] Commit with Conventional Commits and push the branch.
  - Result of 2026-12-11: `1701d8331` merges `origin/main`, `0e8697dbd`
    records the comparison and the switch check, `56ad276e2` is fix round
    1, and `f27eeba7c` is fix round 2 with Cal's answers.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
  - Result of 2026-12-11: round 1 at `0e8697dbd` gave 70 findings, round 2
    at `56ad276e2` gave 28, and a review of Cal's answers at `f27eeba7c`
    gave 3. Cal answered the four findings that waited for him. The
    findings file is in
    `.context/reviews/calummoore/agents-panel-m22-first-pull-request-into-m898/`.
- [x] Delete `plans/follow-ups/agent-session-runtime.md` if it is on
      `main`, because decision 1 answers it. Branch:
      `calummoore/agents-panel-m22-first-pull-request-into-m898`.
- [x] Check that every environment keeps each agent switch off:
      `agentLogins`, `sessionTitles` and `moklyCredits` in both stable
      overlays, and no `branchSandboxes` member in either app config
      variable. Branch:
      `calummoore/agents-panel-m22-first-pull-request-into-m898`.
  - Result of 2026-12-11: `values.yaml` sets all four switches to `false`,
    and both stable overlays set `agentLogins`, `sessionTitles` and
    `moklyCredits` to `false`. Neither `MKC_MAIN_PREVIEW_APP_CONFIG` nor
    `MKC_PRODUCTION_APP_CONFIG` has a `branchSandboxes` member. Both enable
    `github`, `billing` and `builds`. PR previews keep `agentLogins` on, as
    `infra/helm/mokly-cloud/environments/preview-pr.yaml` sets it.
- [x] Open the pull request into `main`. Its description gives the decisions
      and the design calls of this plan with their dates, says that the plan
      stays until the last pull request, and lists the follow-up items that
      the change adds. Its squash title is
      `feat(agents)!: add the agents panel with every agent switch off`.
      Directly below the title, before the list of commit messages, the
      squash body starts with this release note, as review finding 4154 B
      says. The note has no blank line, so Release Please keeps all of it,
      and it stays inside the first 64 KiB of the message, which Release
      Please reads:

  ```text
  BREAKING CHANGE: code that covers every host slot name, or that
  implements the viewer handle itself, needs a change before it compiles.
  - `HostSlotName` of `@mokly/ui/embedded-layout` names two new host
    slots. Handle the new values `"hostTab"` and `"statusEnd"` in each
    `switch` or `Record` that covers every slot.
  - `MoklyViewerHandle` of `@mokly/viewer` has a new method. Add
    `showPanel()` to each object that you write as a `MoklyViewerHandle`,
    such as a test double or a proxy.
  ```

  [PR #855](https://github.com/mokly-ai/mokly/pull/855) opened on 2026-12-11,
  ready for review, at `0f2d4e042`.

- [x] After the merge, watch the Foundation run and the Deploy run of `main`:
  - [x] The Foundation run creates `mkc-{environment}-secret-keys`,
        `mkc-{environment}-title-key` and
        `mkc-{environment}-anthropic-api-key` for both stable environments,
        with the reader grant of each API account.
    - Result of 2026-12-12: run 48908142083 applied its saved plan with
      "12 added": the six secret IDs and the API reader grant of each.
  - [x] "Reconcile main-preview Stripe catalogue" passes and reports the
        meter and the overage price `created` or `validated`, with the
        test catalogue key of decision 3401 A.
    - Result of 2026-12-12: it created meter `mokly_agent_overage`
      `mtr_test_61Vv2iZVRL5SKa5rB41POK3tj6dqEVI8` and price
      `mokly_team_agent_overage_usd_month` `price_1UlelDPOK3tj6dqEtnk43FAV`.
  - [x] "Reconcile production Stripe catalogue" passes and creates or
        validates the meter and the overage price in live Stripe, with the
        live catalogue key of decision 3401 A.
    - Result of 2026-12-12: it created meter
      `mtr_61Vv2oZ9mMxkH5bcC41POK3tj6dqEXku` and price
      `price_1UlerDPOK3tj6dqEIksHhs6W`.
  - [x] "Deploy main-preview workloads" passes, with `PASS connect-exchange`
        and `PASS connect-link-upgrade`.
    - Result of 2026-12-12: both lines are in its log.
  - [x] The API log of `main-preview` has `billing overage verified`.
    - Result of 2026-12-12, read in Cloud Logging with Cal's read-only grant:
      API pods `api-77ccc45856-k7249` (01:07:45Z) and `api-77ccc45856-cn9lc`
      (01:08:41Z) of `mkc-main-preview` logged it with
      `price_1UlelDPOK3tj6dqEtnk43FAV` and the lookup key
      `mokly_team_agent_overage_usd_month`, the test price that the Deploy
      run created.
  - [x] The API log of production has `billing overage verified` too, after
        "Deploy production workloads" in the same Deploy run.
    - Result of 2026-12-12, read the same way: API pods
      `api-687d4d5f88-bdpnz` (01:13:45Z) and `api-687d4d5f88-hjnrz`
      (01:14:35Z) of `mkc-production` logged it with
      `price_1UlerDPOK3tj6dqEIksHhs6W`, the live price that the Deploy run
      created.
  - [x] No Team subscription of `main-preview` or production gains the
        metered line in this deploy, because the release value of decision
        3750 D is off. More than one seat pass of 60 seconds after each
        Deploy job, Stripe shows no Agent overage item on a live Team
        subscription of `main-preview` in test mode, or of production in
        live mode.
    - Skipped by Cal on 2026-12-12, not passed: no Stripe read was made.
      Cal closed the TODO before #857 merged. The evidence then was Deploy
      run 48908142123, which passed every job with the release value off in
      both stable renders.
  - [x] `GET /v1/configuration` answers `agentLogins: false` and
        `branchSandboxes: false` on `https://br-main.preview.api.mokly.ai`
        and on `https://api.mokly.ai`.
    - Result of 2026-12-12: both answer `agentLogins: false` and
      `branchSandboxes: false`, and `GET /v1/health` on both gives the
      revision `51f6b6d9bcbbec754efdf65da153ef833d01ba99`.

## Milestone 67: Last pull request

Depends on: 17

- [ ] Record each item of "Later work" as a follow-up item.
- [ ] Verify the final tree before the commit below, and again after the
      deletion of this plan, before the pull request opens:
  - Run both commands of the Markdown check of `AGENTS.md`:
    `npm run format:check` and
    `npm test -- tests/markdown_links.test.ts`.
  - Run the fresh check of the new follow-up items that the `plans` skill
    asks for before the commit that adds them.
  - Search `docs/`, `plans/` and every `README.md` for `agents-panel.md`,
    because the link check reads no code span.
  - When the pull request changes a file that is not Markdown, also run
    the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request into `main`. Its description gives the decisions
      and the design calls of this plan with their dates, a permalink to this
      plan at the commit before the deletion, and the follow-up items that it
      adds.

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
  reuses the panel and waits for desktop local mode. Moved here on
  2026-12-04 by decision 180.
- **Own machines and own servers.** The plan `mokly-connect` lets a member's
  laptop, own cloud machine, or server run `mokly connect` (decision 12). It
  brings the "Connect a machine" screens and the machine states, a session
  for a `mokly connect` exchange, the reason code of a refused sixth
  connected session (`mokly-connect` decision 19 E), and the machine logins
  of decision 15 D. Moved here on 2026-12-04 by decision 180.
- **Codex.** The Codex choice for sessions, with API key and ChatGPT sign-in
  logins, and the Codex rows of the Agents panes. The runner and the gateway
  already serve both. Decision 180 moved it here from Milestone 16 on
  2026-12-04.
- **Attachments.** A member gives the agent a file, such as a screenshot,
  with a message. Decision 190 deferred attachments past v1 and chose no
  scope for them: it needs a decision between its options B, images only,
  and C, any file, which give the upload route, the stored copy with each
  message, and the folder for the files in the sandbox. Until then, the
  composer's clip opens a popover that says "Coming soon". Moved here on
  2026-12-04 by decision 190.
- **Extra credits.** Credit packs, option B of decision 11, can follow on
  the same pools.
- **Presence.** A running agent joins presence with the `agent` participant
  kind of `plans/live-presence-cursors.md`.
- **Conductive.** Conductive adopts `Firna-AI/agent-runner` in its own
  change. It is not work of this plan.

## After the merge

Decision 181 C keeps these items out of the milestones. Each one waits in
`plans/follow-ups/` until someone takes it, and it asks its decision then.

- `own-endpoint-destination-rule.md` (405) and
  `head-requests-reach-get-handlers.md` (409), from Milestone 6.
- `host-tab-width-can-hide-the-stage.md` (600) and
  `catalogue-maximum-ignores-right-panel.md`, from Milestone 36.
- `mockup-child-drawings-can-match-their-parent.md` (306), from Milestone 37.
- `static-build-fails-after-an-imported-stylesheet-edit.md`, which the
  mockup work of Milestones 30 and 38 met.
- `token-create-drawing-misses-write-states.md`, which the mockup work of
  Milestone 40 found.
- `notice-trigger-column-coverage.md` (900), the blocked wider fix of the
  review of Milestone 5: a completeness check for the change lists of every
  notice trigger.
- `api-worker-loops-have-no-stop-step.md` (1106 E), the split wider fix of
  the review of Milestone 8, and three problems outside its scope:
  `api-pod-stop-cuts-model-answers.md`,
  `gateway-streams-unchecked-through-cloudflare.md` and the comments that
  name plan milestones, which `test-helper-comments-cite-plan-calls.md`
  holds since 2026-12-11.
- From the plan `mokly-connect`: the planner check of bounded prune deletes
  (205), the skills change of item 219, and the generated notices of 204 G.
- From the review of Milestone 32:
  `github-lease-take-over-skips-a-live-holder.md` (1202) and
  `unopenable-github-grant-reads-as-usable.md`. Cal answered 1232 E, which
  the calls from GitHub access record. The blocked wider fix D of
  1201 is `github-lease-has-no-model-test.md`. The blocked wider fix E of
  1231 is `store-rows-lack-round-trip-tests.md`. Two problems lie outside its
  scope: `protocol-pages-name-a-sub-page-twice.md` and
  `api-tests-repeat-github-installation-fixtures.md`. The split wider fix of
  1235 joins `api-byte-limits-read-as-characters.md`.
- From the review of Milestones 43, 44 and 20:
  `read-owners-hand-write-request-sequence.md`, the split-off wider fix of
  finding 1402; `team-read-without-limit-shows-zero.md`, a new problem of the
  check of finding 1401; and three problems outside its scope:
  `read-cleanup-guard-has-no-probe-case.md`,
  `billing-test-reads-built-by-hand.md` and
  `read-billing-comment-omits-agent-pool.md`.
- From the review of Milestone 45: `scoped-token-revoke-claim-ends-mid-pass.md`
  (1703, after the merge); five blocked wider fixes that change shared
  skills and wait for Cal: `pending-work-rows-cascade-with-parent.md` (1701,
  item 1757), `composed-workers-tested-through-copies.md` (1702, item 1758),
  `claims-shorter-than-outside-work.md` (1703),
  `option-fields-in-place-of-an-enum.md` (1706) and
  `replaced-choices-stay-in-live-plan-text.md` (1755, 1779, 1781 and 1782,
  item 1783); and one problem outside its scope:
  `github-double-refuses-turn-token-calls.md`. Round 2 added two items after
  the merge: `api-worker-loops-keep-their-own-cycle.md` (the rest of the
  split fix of 1759) and `secret-key-loss-effects-not-in-runbook.md` (the
  wider fix of 1780).
- From the review of Milestone 46: `charge-keeps-its-own-credit-sources.md`,
  the split wider fix C of 1909, and one problem outside its scope,
  `claude-web-tools-stay-on-in-turns.md`. The other problem outside its
  scope, `first-key-names-no-blocking-items.md`, closed in the review fix of
  Milestone 22, which removed the step that it named. The wider fix C of 1903 stays in
  `agent-runner-doc-links-at-older-pin.md`. Milestone 49 builds its two
  security items, 1907 and 1911.
- From the review of Milestone 49: `absorbed-warning-logs-inside-a-retried-charge.md`
  (1926) and `store-save-holds-pool-rules.md` (1927), after the merge;
  `late-charge-clips-a-held-calendar-pool.md`, a new problem of the check of
  1923; and `monthly-usage-comparison-has-no-runbook.md`, three problems
  outside its scope from the check of 1926.

## Post-merge follow-up (non-blocking)

- [ ] Before the first turn in production, Cal prepares the production App
      registration, "Mokly AI" with App ID 4991152:
  - [ ] Change "Repository permissions → Contents" to "Read and write".
  - [ ] Confirm that "Expire user authorization tokens" is enabled.
  - [ ] Accept the new permission on its `mokly-ai` installation.
  - [ ] Record the date in `docs/ops/production.md`.
- [ ] Before the first turn in production, prepare production as Milestone
      17 prepares `main-preview`. The Milestone 22 comparison of 2026-12-11
      found these steps outside the repository:
  - [ ] The first version of `mkc-production-secret-keys`, as
        `docs/ops/secrets.md`, "Agent Login Encryption Keys", says.
  - [ ] Cal makes an Anthropic API key for production only. That key
        becomes the first version of `mkc-production-anthropic-api-key`, as
        `docs/ops/mokly-keys.md`, "First Key", says.
  - [ ] Optional: the first version of `mkc-production-title-key`, as
        `docs/ops/secrets.md`, "Session Title Key", says.
  - [ ] Cal confirms in the Stripe Dashboard in live mode that the invoice
        finalization grace of subscription invoices is 1 hour, as
        `docs/ops/production.md`, "Billing", says, and records the date
        there.
  - [ ] Add `branchSandboxes` to `MKC_PRODUCTION_APP_CONFIG`, with
        `enabled` set to `true`, a released branch template reference as
        `template`, and a `deploymentId` apart from the build one of
        production.
  - [ ] Before the switches pull request of production, merge the legal
        text for production in a pull request of its own into `main`, as
        review findings 3701 E, 3952 D and 4150 A say. Cal approves the
        text: the Privacy Policy and the Security page then state the kept
        GitHub token, the saved agent logins, Anthropic's turns and, when
        the title key exists, the session titles, as the legal TODO of
        Milestone 17 lists them, for production too. Each sentence stays
        true while the production switches are still off, as Milestone 17
        asks for `main-preview`: between the two merges, the pages state
        processing that production does not run yet. The pull request moves
        each copy of the effective date and carries the change of
        `docs/protocol/cloud/site-legal.md`. Cal decides whether the change
        is material under section 12 of the Privacy Policy. If it is, Cal
        sends the notice before the switches pull request merges.
  - [ ] After that merge, check that **Deploy Main Site** of the merge
        commit of the legal pull request passed, and that the live
        `https://mokly.ai/privacy/` and `https://mokly.ai/security/` pages
        show the new effective date.
  - [ ] Open the switches pull request of
        `infra/helm/mokly-cloud/environments/production.yaml`. Before it
        opens, search `docs/`, the live
        parts of `plans/` and every `README.md` for each switch that it
        changes, and update each passage that states the old value of an
        overlay (review finding 4310). After the last doc edit, find each
        line pointer in `plans/` into each page that it edits, and correct
        it by its target text (review finding 4312). Open it after the secrets and the
        variable, because a CSI mount of a secret with no
        version stops the API pods. Merge it only after the live check of
        the legal pull request above, as the switches pull request of
        `main-preview` in Milestone 17 says. It keeps the ahead mark of the
        pricing comparison. Merge it also only after Cal answered each
        item that holds the switches pull request of production, with the
        fix of the answer on `main`, or accepted it open:
        `gateway-buffers-parallel-large-bodies.md`,
        `api-pod-stop-cuts-model-answers.md`,
        `late-overage-reports-miss-the-invoice.md`,
        `meter-error-reports-are-not-read.md` and
        `queued-overage-reports-miss-a-replaced-meter.md`, all under
        `plans/follow-ups/`. Land the fixes of
        `own-endpoint-destination-rule.md` and
        `agent-pool-read-hides-unavailable-overage.md` first, because their
        harm needs the switches (the triage of 2026-12-12).
  - [ ] After both Deploy jobs of the merge of Milestone 22 pass, open a
        values pull request that turns the release value of decision 3750 D,
        `api.billingOverageWrites`, on for production. Owner: the
        orchestrator of this plan (Cal's answer of 2026-12-11). It changes
        `infra/helm/mokly-cloud/environments/production.yaml`, the
        production entry of `DEFAULTS` in
        `infra/helm/tests/overage_writes_contract.py`, the goldens of
        production and the same doc sentences as the values pull request of
        `main-preview` in Milestone 17. Just before it merges, run the check
        of `docs/ops/deploy.md`, "Images, Migration And Rollout", for
        production: the API that serves and the deployed Helm release both
        contain the merge of Milestone 22.
        Verify, commit and review it, then open and merge it. Branch:
        `calummoore/agents-panel-after-the-first-merge-oion`.
    - [x] Run the targeted tests named in `AGENTS.md`.
      - Result of 2026-12-12: the Helm check and the Markdown checks
        passed.
    - [x] Run the complete gate. Cal's message of 2026-12-12 limited the
          local checks to those that the change touches, so the CI of the
          pull request runs the gate. Tick this TODO when that CI passes.
      - Result of 2026-12-12: the CI of `fd9d295a0`, the last commit of
        [PR #858](https://github.com/mokly-ai/mokly/pull/858), passed the
        complete gate.
    - [x] Commit with Conventional Commits and push the branch.
    - [x] Review the complete local diff against `origin/main` with the
          `implementation-review` skill after the push. Report the findings,
          then apply the fix rule: fix the `fix now` findings, record
          follow-up items under `plans/follow-ups/` for the rest, re-review
          once, and report.
      - Result of 2026-12-12: round 3 gave findings 4308 to 4310. The check
        of 4308 removed it, because the check before the merge is the step
        above. The check of 4309 chose no change, because the `DEFAULTS`
        entry of each stable render already fails on a wrong default. 4310
        is fixed. The re-review, round 4, gave findings 4311 and 4312, and
        both are fixed.
    - [x] Just before the merge, run the check of `docs/ops/deploy.md` for
          production.
      - Passed on 2026-12-12, before the merge: Deploy run 48952597405 of
        `a8474de77` passed every job, no Deploy run was in progress, and
        `GET /v1/health` on `https://api.mokly.ai` gave `a8474de77`, which
        contains the reader commit `51f6b6d9b`. Step 4 ran on Cal's Mac:
        revision 295 of `mokly-cloud` in `mkc-production` (updated
        08:54:18Z) has `revision` `a8474de77`, and
        `git merge-base --is-ancestor 51f6b6d9b a8474de77` exits 0.
    - [x] Open and merge the pull request.
      - Result of 2026-12-12: [PR #858](https://github.com/mokly-ai/mokly/pull/858)
        merged as `2bf948983`.
    - [ ] After its Deploy run passes, check that the API log of production
          has `billing overage verified`, and that each live Team
          subscription of production, when one exists, gains the metered
          line within one seat pass of 60 seconds.
- [ ] Run a branch in production with Claude, push, and open its pull
      request. Run one turn of the branch on Mokly credits, with no personal
      and no workspace login, and check that it charges the pool, because
      the configuration answer has no `moklyCredits` field and the Agents
      group of the pricing comparison offers Mokly credits.
- [ ] Publish the Agents group of the pricing comparison in a pull request
      of its own into `main`, as review findings 3755 E and 4151 A say.
      Merge it only after `GET /v1/configuration` on `https://api.mokly.ai`
      answers `agentLogins: true` and `branchSandboxes: true`, and after the
      production branch run above passes. Remove the ahead mark of the group
      in `apps/site/src/components/pricing/compare-rows.ts` and
      `docs/mockups/src/screens/design/site/parts/pricing-data.ts`, add the
      group to the published groups that
      `apps/site/tests/marketing_output.test.ts` lists, and remove the
      status line of `docs/protocol/cloud/site-pricing.md`. Reason: the Site
      workflow publishes each push to `main` at once, but production runs
      that push later, and not at all when its promotion fails or is off.
- [ ] Before production takes its first paying customer while its agent
      switches are off, bring decision 3404 back to Cal. Its reason, that
      the project is not in production, then ends, and options B, D and E of
      decision 3404 hide the agent billing while the agents are off. The
      pricing page already hides its Agents group until production turns
      agents on (review finding 3755).
