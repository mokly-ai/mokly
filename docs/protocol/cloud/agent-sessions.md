# Agent Sessions

Status: The API stores sessions and their events and serves every session route except Publish, but no session runs an agent yet. The [session records milestone](../../../plans/agents-panel.md#milestone-4-session-records-and-rest-api) adds the start refusals of a fork pull request and of the limit, the refusal of a message to an ended session, and the start for a `mokly connect` exchange, the [session notices milestone](../../../plans/agents-panel.md#milestone-5-session-live-notices) the notices, the [session sandbox milestone](../../../plans/agents-panel.md#milestone-9-session-sandbox) the sandbox, the [sessions on the link milestone](../../../plans/agents-panel.md#milestone-10-sessions-on-the-link) the runner link, the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) the turns, the [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) the screens, the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) the panel, the [Publish to the branch milestone](../../../plans/agents-panel.md#milestone-14-publish-to-the-branch) the Publish route, the [Publish in the panel milestone](../../../plans/agents-panel.md#milestone-15-publish-in-the-panel) Publish in the panel, and the [Codex milestone](../../../plans/agents-panel.md#milestone-16-codex) Codex.

An agent session lets a member change a branch's mockups from the viewer. The
member opens a session on a branch and asks an agent for a change. The agent
edits the mockup source in a Mokly sandbox, the stage shows the session's
screens, and Publish sends the change to the branch.
This page owns the sessions, their turns, the roles, the limits, the runner
link, the notices, the routes and Publish in the panel.
[Agent logins](./agent-logins.md) owns the logins that pay for each turn,
[Model gateway](./model-gateway.md) the gateway that adds a login to each model
request, [Agent usage](./agent-usage.md) the pools and the meter, and
[GitHub App requests](./github-app-requests.md#commits-and-pull-requests) the
commits and pull requests of Publish. [Viewer chrome: agents panel](./viewer-chrome-agent.md)
owns the Agent control and the panel's Agent tab in the right panel.

## The Runner

The agent runs in `agent-runner` of the public repository
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner). The API
speaks its [runner protocol](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/protocol.md),
and the runner's
[turns and agents](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/turns-and-agents.md)
page owns the turns, steering and the agent programs. Mokly uses agent-runner
at one pinned commit, and each agent-runner link of these pages names that
commit. Decision: one runner runs the agent in every place, rather than an
agent loop of Mokly's own in the API, because the vendors' agent programs
already do that work and a session on a member's own computer would then need
the cloud.

- `mokly connect`, the outbound link of the Mokly CLI that a separate plan
  defines, carries the runner protocol and the screen requests of a session
  between its machine and the API. A Mokly sandbox runs `mokly connect` like
  every other machine. Decision: one link serves every place, rather than a
  path of its own for Mokly's sandboxes, so that a session works the same way
  on each machine.
- The link carries no model login. Each turn carries its own turn credential,
  as [Model gateway](./model-gateway.md#turn-tokens) says.
- No event of a turn is lost when an API replica stops, and each turn ends
  exactly once. The API confirms an event of the runner's
  [outbox](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/protocol.md#the-outbox)
  only after it stores the event.
- A command that any API replica takes reaches the runner of the session.

## Sessions

- A session belongs to one project, one branch, and the member who starts it,
  the starter.
- A session starts at the head commit of the publication on screen, so that
  the screens and the source match. The panel says **Started at** and that
  commit.
- A session runs one agent, Claude or Codex, which the start chooses.
- A session is one runner thread in one Mokly sandbox. Before the runner
  starts, the sandbox clones the branch at the start commit with a Contents
  read token of that one repository, as a build does. No GitHub write token
  enters the sandbox.
- The sandbox runs the versions of the Mokly CLI, `claude` and `codex` that
  its template pins. The runner in a session never updates itself.
- A start names its steps in the panel while they run: **Start the session**,
  **Install dependencies** and **Open the screens**. The composer waits until
  the session can take a message, and the stage keeps the publication until
  the session's screens open.
- The sandbox runs while a turn runs or a member has the session open,
  because the session's screens need it. After 10 minutes with neither, it
  pauses. The next open or message resumes it.
- A session ends after 30 minutes with no turn and no member in its panel.
  **End session** also ends it at once, with no confirmation, for a reader
  whom [Roles](#roles) lets end it.
- An ended session keeps its log and its stored change, so Publish still
  commits that change. Its sandbox goes, so the stage shows the publication
  again. In the composer's place, a notice says who ended the session: "You
  ended this session", "{name} ended this session", or "This session ended
  after 30 minutes with no activity". It offers **Start a new session** in
  the secondary tone, because Publish stays the panel's one filled action.
- Decision: a session ends by hand and after 30 minutes unused, rather than
  by hand only or by time only, so that an unused session frees its sandbox
  and its place in the limit. An end keeps the stored change, because an end
  must not lose the member's work.
- When a session's sandbox is lost, the panel keeps the log and says that the
  unpublished changes are lost, with **Start a new session**.
- The agent has no web tools, no secret runs, no backend tools and no skills,
  because a source edit needs none of them.

## Roles

**Member access** is the access that the [cloud build API](./cloud-build-api.md#access)
defines: an active workspace membership of any role or a direct project grant
of any role. Public visibility alone never grants it.

- Each reader with member access can read the sessions of the project and
  follow one: its log, its state and its screens.
- Owners, admins and members start sessions. A reviewer starts none, because
  the role is read-only. A reviewer's panel lists the sessions on the branch
  under **Follow a session on this branch** and offers no start.
- Only the starter sends a message, stops a turn and publishes. Another
  reader's panel shows the same log, with "{starter} runs this session." in
  the composer's place.
- The starter, an owner or an admin can end a session.

## Limits

- A workspace runs at most two running sessions, so that sandbox cost stays
  bounded. A running session is one that has not ended, so an ended session
  does not count.
- A start past that limit is refused. The panel says "Two sessions are
  running in this workspace" and "End one to start a new session.", and it
  lists the running sessions with their branches. Each row opens its
  session, where its starter, an owner or an admin can end it.
- No session starts on the branch of a pull request from a fork, because the
  GitHub App cannot write there. The panel says **This pull request is from a
  fork** and "Sessions run on branches of {repository}.", with
  **Choose another branch**.
- A private project of a Free workspace starts no session, as
  [Billing plan gates](./billing-plan-gates.md#plan-gated-writes) defines. Its
  panel shows the Team card of [Billing](./billing.md#copy).
- The pools of [Agent usage](./agent-usage.md) bound the sandbox time and the
  Mokly credits that sessions use.

## Turns

A turn is one message of the starter and the agent's work on it.

- A message during a turn steers the running turn. **Stop** takes the place of
  **Send** while a turn runs, and it stops the turn.
- Each turn picks its login when it starts, as
  [Agent logins](./agent-logins.md#login-order) says.
- The panel's log shows a turn as the runner reports it: the message, the
  agent's steps, a diff for each changed file, and the reply as it streams.
  The newest entries stay at the log's foot. The diffs are the runner's
  [file reports](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/files-and-stats.md#file-reports).
- A subagent shows as a read-only child thread under its session.
- A stopped turn keeps the reply as far as it went, with "You stopped this
  turn.". A failed turn says "{agent} couldn’t finish this turn", with
  **Try again**.
- Mokly stops a turn after 2 hours. The log then ends the turn with "This
  turn stopped at the 2-hour limit.", and the composer is ready again.
  Decision: a 2-hour cap, rather than no cap, because a stuck turn keeps its
  sandbox running and spends the pool.

## Screens

- While the panel shows a session, the stage shows the session's screens, as
  [Viewer chrome: agents panel](./viewer-chrome-agent.md#session-on-the-stage)
  defines.
- The session's screens come live from the Mokly serve of the session. A
  session host on the catalogue domain reaches that serve through the link,
  because the screens are user content. Only a reader who can read the
  session gets its screens. Decision: the stage shows the session's live
  serve, rather than a publication that each turn uploads, because a turn
  publication is slow, works only in the cloud and is thrown away later.

## Notices

- When a session or its events change, the API sends an `agent-session` or
  an `agent-event` notice on the live channel of the API, which a separate
  plan defines.
- The panel reads the session and its events through the routes below after
  each notice. A notice that the panel missed loses nothing, because the
  events read in sequence order.

## Routes

The REST routes of sessions follow [REST transport](./rest-transport.md) for
bodies, cursors, CSRF, cache headers and error envelopes. Reads need member
access. Without it, a read answers `not-found`.

- Start a session, from the publication on screen and the chosen agent. The
  session's branch and start commit are those of that publication. The start
  needs a signed-in reader, CSRF, and an effective project role of `admin` or
  `member`. A reviewer gets `permission-denied`. A private project on Free
  gets `plan-required`, as builds do.
- List the sessions of a branch.
- Read one session.
- Read a session's events by sequence, from a given sequence number.
- Send a message, and stop the running turn. Both need the signed-in starter
  and CSRF. Another reader gets `permission-denied`.
- End a session. It needs CSRF, and the signed-in starter or a reader with
  the effective project role `admin`. Another reader gets `permission-denied`.
- Publish the session's change. It needs the signed-in starter and CSRF.

## Publish

- Only the starter sees Publish, and only while the session holds unpublished
  changes. Publish is the panel's one filled action, so Send keeps the
  secondary tone.
- The control reads **Publish to {branch}**. While its write runs, it reads
  **Publishing…**, and assistive technology hears "Publishing the change".
- Where Publish opens a pull request, the line "Opens a pull request" under
  Publish says so before the press.
- A commit adds "Published to {branch}" and the commit's short SHA to the log,
  with **View commit**. A pull request adds "Opened pull request #{number}
  from {branch}", with **View pull request**. The session then moves to the
  pull request's branch, and the bar keeps the branch of the address.
- Publish needs no sandbox. The API commits from the session's stored file
  reports, which hold whole files, so Publish also works after the session
  ended and after a Free pool's minutes ran out. Decision: Publish commits
  from the stored reports, rather than resuming the sandbox for the commit or
  waiting for the pool's reset, so that neither an end nor a spent pool loses
  the change.
- When the branch has new commits that the session does not have, Publish
  refuses. The panel says "{branch} has new commits." and offers
  **Update session**.
- Update session runs as a turn: the agent moves the change onto the branch's
  new head and resolves each overlap. The member's message reads "Update
  session to {commit}". The agent's steps read "Moved the change onto
  {commit}" and "Resolved an overlap in {file}", with the diff of that file.
  While the turn runs, **Stop** takes the place of **Send**, and Publish
  waits. Decision: the agent updates the change, rather than refusing on an
  overlap with an offer of a pull request, or never updating, so that the
  change stays publishable when its branch moves.
- When GitHub refuses a commit that the branch rules allowed, the panel says
  "{branch} is protected, so GitHub refused the commit." and offers
  **Open pull request**.
- When the GitHub App cannot write to the repository, Publish shows the write
  failure "The Mokly app can’t change files in {repository} yet.", with
  **Review the permission on GitHub**, which opens the installation's page.
