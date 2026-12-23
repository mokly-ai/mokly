# Agent Sessions: Branch Sandboxes

Status: The follow-up item Restart commit count falls after a push (`plans/follow-ups/restart-commit-count-falls-after-push.md`) adds the count after a push, and the base of `gh`, in a new sandbox whose start branch is gone. Milestone 4 of the Branch sandbox cleanup plan (`plans/branch-sandbox-cleanup.md#milestone-4-passes`) in `mokly-ai/mokly-cloud` adds the removal of a paused sandbox and the count of the agent branch as pushed while the branch has no sandbox. Until then, a paused sandbox stays until it is lost, and the count is 0 while the branch has no sandbox.

This is the sandbox sub-contract of [Agent sessions](./agent-sessions.md): the
states of the Mokly sandbox of each agent branch, its start, its pause, its
limit, its live screens and its commit count.
Agent sessions: sandbox runtime (`docs/protocol/cloud/agent-sessions-sandbox-runtime.md`)
owns what the sandbox runs, its network reach, and the runner and the link in
it.
Agent sessions: sandbox screens and tools (`docs/protocol/cloud/agent-sessions-sandbox-tools.md`)
owns `git` and `gh`, and the Mokly MCP server of the
sandbox. [Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage)
owns what the stage and the pill show of it.
[GitHub App requests](./github-app-requests.md#agent-branches) owns the commit
author, and GitHub App requests: server
(`docs/protocol/cloud/github-app-requests-server.md#the-github-token-of-a-turn`)
owns the GitHub token of a turn.

## States

- A branch's sandbox is `starting`, `running`, `paused` or `lost`. A branch
  with no sandbox that has not ended counts as `lost`.
- `starting` lasts from a start or a resume until the sandbox's link is
  online, so that the first turn can wait for `running`. While a start clones,
  starts `connect` or installs, the branch read names the step: `cloning`,
  `starting-screens` or `installing`.
- The sandbox of an agent branch is `running` as soon as its link is online,
  also while its dependencies still install. Decision: the first turn does not
  wait for the install (Calum, 2026-12-22), because Claude can read and edit
  files without the dependencies. A
  [view sandbox](./view-sandboxes.md#the-view-sandbox) is `running` only after
  its install.
- The branch read also gives `link`: the
  [current link](./connected-machines-routes.md#notices) of the branch's sandbox,
  with its `id` and whether it is `online`, or null while the
  sandbox has no link. So the panel shows when the link drops or comes back.
- `link` also holds `serve`, the latest serve state of the link: `starting`,
  `ready` or `stopped`. It is null before the first serve line of the link.
  The [status channel](../mokly-connect-link.md#status-channel) of the connect link defines the serve lines.
- Decision: the branch read gives the serve state, because the stage switches
  to the live screens when serve is ready, and a `connect-link` notice follows
  each change of it.

## Start

- The first message of an agent branch starts its sandbox. The sandbox clones
  the start branch at its newest commit, and it makes the agent branch there.
- The sandbox of an adopted branch clones the start branch, and then takes
  the adopted branch at its newest commit on GitHub, as a new sandbox after a
  loss takes a pushed agent branch. When GitHub no longer has the adopted
  branch, the sandbox makes it from the start branch.
- The start applies the
  [repository access rule](./github-app.md#repository-access) again at the
  clone, and it takes the installation of its clone from the rule. When the
  rule fails, the start fails with the rule's cause: `no-repository`,
  `repository-not-selected`, `installation-missing`,
  `installation-suspended`, `installation-disconnected` or
  `installation-elsewhere`. The new sandbox of a lost branch does the same.
- When the start branch no longer exists, the start fails with
  `start-branch-missing`. When GitHub refuses the token or the clone fails in
  another way, it fails with `clone-failed`. Decision: the clone step fails,
  rather than a refusal of the start by the API, because the Start from list
  offers only branches that exist, so the case is rare.
- The start is done when the sandbox's link is online. When the link is not
  online 3 minutes after the install, the start fails with `start-failed`.
- A failed start ends the sandbox, as a lost one ends, with the
  [line of its cause](./agent-sessions-sandbox-ends.md#log-lines). A sandbox that pauses while it starts goes on from its step when it
  resumes.
- While the sandbox starts, the Agent tab's log shows "Working", as
  [The Agent tab](./viewer-chrome-agent.md#the-agent-tab) says.

## Pause And Resume

- A running sandbox pauses 10 minutes after the latest of its start or
  resume, the newest event of a session of the branch, the end of the newest
  turn of the branch, and the newest report of a reader that shows the branch,
  unless the sandbox is [busy](#the-limit-of-two). Such a sandbox pauses
  within a minute of that time.
- The app reports a reader to the reader route of
  [Agent sessions: routes](./agent-sessions-routes.md) when it shows the
  branch, and once a minute while it shows it, so that the sandbox pauses
  only about 10 minutes after the last reader leaves.
- The app reports only from a visible tab. A hidden tab sends no report, and
  the app reports at once when the tab shows again. Reason: a reader of a
  hidden tab does not watch the screens, so the sandbox can pause 10 minutes
  after the tab hides.
- Decision: the app reports each reader, rather than the API taking a reader
  from the screen requests, the live channel or the reads, because the live
  stage holds one event stream open, the live channel names no branch, and a
  read writes nothing.
- The next message resumes a paused sandbox. Opening the branch does not
  resume it.
- A paused sandbox stays until a message resumes it, or until Mokly removes
  it: 14 days after its pause, or at once when GitHub reports its agent
  branch merged or deleted.
  [A Removed Sandbox](./agent-sessions-sandbox-ends.md#a-removed-sandbox)
  gives the rules.
- Decision: only a message resumes the sandbox, rather than the opening of
  the branch too, so that a reader who only looks never pauses another
  member's sandbox at the limit of two.
- A resume is done when the sandbox's link is online again. When the provider
  no longer has the sandbox, or its link is not online 3 minutes after the
  provider resumed it, the sandbox is lost.
- When the workspace gets no new sandbox time, each of its sandboxes that
  starts or runs pauses at once, also while a turn runs or a reader shows the
  branch, as [Agent usage](./agent-usage.md#spent-pools) says. Until sandbox
  time comes back, a message resumes or starts no sandbox, and it gets the
  [minutes refusal](./agent-usage.md#the-minutes-refusal).
- Paused time uses no session minutes, as
  Agent usage (`docs/protocol/cloud/agent-usage-meter.md#the-meter`) says.

## The Limit Of Two

- A workspace runs at most two unpaused branch sandboxes, so that the cost of
  the sandboxes stays bounded.
- A sandbox is busy while it starts, while a turn of its branch runs, and
  while a message of its branch waits for a turn.
- Decision: a starting sandbox and a waiting message make the sandbox busy,
  rather than idle. Only a message resumes a sandbox, so the limit and the
  idle pause must not pause a sandbox between its start and its first turn.
- A start or a resume past the limit pauses the sandbox that is not busy and
  has been idle longest. With equal idle times, the older sandbox pauses.
- When both other unpaused sandboxes are busy, the start or the message gets
  `agent-sandbox-limit`, `failed-precondition` 400, and nothing changes. Its
  `branches` hold one `{branch, session}` row for each busy branch of a
  project where the caller has member access and whose agent records the
  caller's credential can read, oldest branch first. A credential without
  `agents:read`, or with a project list that leaves the project out, gets no
  row for it. Every busy sandbox of the workspace still counts toward the
  limit. Each row
  gives the branch and the session as the read routes give them, except that
  the session's `credits` is always null, as
  [The Credit Facts](./agent-usage-notices.md#the-credit-facts) says.
  `session` is the session whose turn runs. Else it is
  the session of the oldest waiting message, and else the session whose
  message started or resumed the sandbox.
- The panel then says "Two branches are running turns in this workspace. Try
  again when a turn ends.". It lists one row for each of those branches that
  the reader can read: the branch, its start branch and its running session.
  The rows are not links.
- On a message to a paused branch, the refusal shows in the Agent tab by the
  [Write failure](./folio-chrome.md#compositions) rule, with the composer as
  the control: the rows, then the cause directly above the composer,
  announced as an alert, the composer, and Details with the request reference
  beneath it. The composer keeps the message, and its Send is named Try
  again, because the same send passes once a turn ends.
- Decision: the limit counts unpaused sandboxes and pauses the one idle
  longest, rather than counting paused sandboxes with a Stop sandbox control
  in the notice, or no limit, so that a start waits only while both
  sandboxes are busy.
- Decision: the refusal has a code of its own with the readable branches as
  its data, rather than the branch names only, or one shared code with a
  cause.

## Live Screens

- The stage shows the branch's live screens from the Mokly serve that
  `mokly connect` runs in the sandbox. A
  [session host](./catalogue-session-host.md) on the catalogue domain reaches
  that serve through the link, because the screens are user content.
- Only a reader with [member access](./agent-sessions.md#roles) gets the live
  screens.
- The live screens never wait for a push, because serve reads the files of
  the sandbox.
- Decision: the stage shows live serve, rather than a publication that each
  turn uploads, so that the screens change as Claude edits, with no commit
  and no build.
- [The live stage](./viewer-chrome-agent.md#the-live-stage) says what the
  stage shows while the sandbox starts and while it is paused.

## The Commit Count

- The branch line counts the commits of the agent branch that its start
  branch lacks. The branch read gives this count as `commits`.
- While the branch has a sandbox that has not ended, the newest changes
  report of the runner gives the count. A push does not lower it. The count
  is 0 until the first changes report of the sandbox. Reason: a new branch
  has no commit of its own, and the first report of a new sandbox comes
  within seconds.
- Reason: the runner counts the commits that no remote branch holds, and a
  push from such a checkout makes no remote branch of the agent branch.
- The accepted cost: a fetch of the agent branch into a remote branch lowers
  the count until that sandbox ends. A new sandbox whose start branch is
  gone counts only the commits since its start.
- While the branch has no sandbox that has not ended, the count is the
  pushed count: the commits of the agent branch that its start branch lacks,
  as GitHub's compare of the two branches gave them at the newest push that
  left a commit on the agent branch. A push to the start branch, a merge and
  a deletion of the agent branch do not change the pushed count. So a merged
  or deleted branch keeps the count of its newest such push.
- A branch that was never pushed then counts 0, and the line says "No
  commits yet". This is true, because the edits that were not pushed ended
  with the sandbox.
- Decision: the count comes from GitHub while no sandbox counts, rather than
  0, or no count while the sandbox is `lost`, so that a branch whose sandbox
  ended still shows the commits that it keeps (user, 2026-12-23).

## The End Of A Sandbox

[Agent sessions: ended sandboxes](./agent-sessions-sandbox-ends.md) owns a
lost sandbox, the removal of a paused sandbox and the log line of each end of
a sandbox.
