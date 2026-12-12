# Agent Sessions: Branch Sandboxes

Status: The [follow-up item on provider failures in the clone](../../../plans/follow-ups/branch-clone-provider-failure-ends-start.md) adds the three attempts of a provider failure during the clone.

This is the sandbox sub-contract of [Agent sessions](./agent-sessions.md): the
Mokly sandbox of each agent branch, and the runner and the link in it.
[Agent sessions: sandbox screens and tools](./agent-sessions-sandbox-tools.md)
owns the live screens, `git` and `gh`, and the Mokly MCP server of the
sandbox. [Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage)
owns what the stage and the pill show of it, and
[GitHub App requests](./github-app-requests.md#agent-branches) owns the
GitHub token of a turn and the commit author.

## What The Sandbox Runs

- Each agent branch has one Mokly sandbox. The sandbox holds the repository
  on the agent branch, `git`, `gh`, the Mokly MCP server, `mokly connect` with
  the runner and Mokly serve, and Claude. It also holds Chromium, for the
  pictures of the MCP server.
- The browser of each picture starts in Chromium's own sandbox: the agent
  runs as a user that is not root, and the sandbox gives that user its own
  user namespaces. Reason: a picture can load content from other sites, and
  Chromium's sandbox keeps it away from the rights of the agent, as the
  [browser rules](../mokly-mcp-pictures.md#browser) of the MCP server say.
- Every session of the branch runs in that one sandbox, so the sessions of a
  branch share its files, its serve and its MCP server.
- The sessions of several members share the sandbox of their branch. While a
  turn runs, code of another session in the same sandbox can use the turn
  token and the GitHub token of that turn.
- Decision: one shared sandbox for each branch, rather than one member for
  each sandbox or one sandbox for each member, so that a branch stays shared
  work.
- The sandbox's template pins the versions of the Mokly CLI, `claude`, `gh`,
  Node and Chromium. Git comes with the Debian packages of the build template,
  at the version that Debian has when the release is built, so each template
  release fixes its Git. That Git meets the
  [floor of the build template](./cloud-build-template.md#tools). The runner
  never updates itself. Reason: a template rebuild then changes every version
  at once, as the build template does.

## Network Reach

- A branch sandbox has public egress, because the clone, the install, the
  link and the model gateway need the network.
- It cannot reach what the sandbox provider's own hardening and deny rules
  close, the private, loopback, link-local (with the cloud metadata address)
  and multicast ranges that the E2B adapter denies, or the fixed ranges
  `240.0.0.0/4`, `64:ff9b::/96` and `ff00::/8`.
- The operator's deny list, `MKC_E2B_DENIED_DESTINATIONS` from the app config
  value `builds.deniedDestinations`, applies to
  [build sandboxes](./cloud-build-sandbox.md) only.
- Decision: no operator list for branch sandboxes, because the sandbox
  provider already hardens each sandbox and applies its own deny rules. An
  operator list for branch sandboxes stays optional extra safety.

## The Runner

Claude runs in `agent-runner` of the public repository
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner). The API
speaks its [runner protocol](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/protocol.md),
and the runner's
[turns and agents](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/turns-and-agents.md)
page owns the turns, steering and the agent programs. Mokly uses agent-runner
at one pinned commit, and each agent-runner link of these pages names that
commit. Decision: one runner runs the agent in every place, rather than an
agent loop of Mokly's own in the API, because the vendors' agent programs
already do that work and a session on a member's own computer would then need
the cloud.

- `mokly connect`, the outbound link of the Mokly CLI that a separate plan
  defines, runs the runner in each branch sandbox. It carries the runner
  protocol and the screen requests of the branch between the sandbox and the
  API.
- Sessions run only in Mokly's branch sandboxes. Decision: Mokly's sandboxes
  run `mokly connect`, the one link of every machine, rather than a path of
  their own, so that a session can work the same way on a member's own
  machine later.
- The link carries no model login. Each turn carries its own turn credential,
  as [Model gateway](./model-gateway.md#turn-tokens) says.
- No event of a turn is lost when an API replica stops, and each turn ends
  exactly once. The API confirms an event of the runner's
  [outbox](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/protocol.md#the-outbox)
  only after it stores the event.
- A command that any API replica takes reaches the runner of the branch's
  sandbox. While the link is down, the command waits for the link, as
  [Connected machines](./connected-machines.md#replicas) says.
- The API accepts the runner with no capability, no extension and no backend
  tool of the runner protocol.
- The runner of one branch sandbox never reads or writes the runner records
  of another sandbox.

## States

- A branch's sandbox is `starting`, `running`, `paused` or `lost`. A branch
  with no sandbox that has not ended counts as `lost`.
- `starting` lasts from a start or a resume until the provider work is done
  and the sandbox's link is online, so that the first turn can wait for
  `running`. While a start clones, starts `connect` or installs, the branch
  read names the step: `cloning`, `starting-screens` or `installing`.
- The branch read also gives `link`: the
  [current link](./connected-machines.md#notices) of the branch's sandbox,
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
- The start applies the
  [repository access rule](./github-app.md#repository-access) again at the
  clone, and it takes the installation of its clone from the rule. When the
  rule fails, the start fails with the rule's cause: `no-repository`,
  `repository-not-selected`, `installation-missing`,
  `installation-suspended`, `installation-disconnected` or
  `installation-elsewhere`. The new sandbox of a lost branch does the same.
- The clone uses a Contents read token of that one repository, as a build
  does. Reason: an installation token, because no turn runs yet, and the Git
  credential route answers only while a turn runs, as
  [The GitHub Token Of A Turn](./github-app-requests.md#the-github-token-of-a-turn)
  says.
- When the start branch no longer exists, the start fails with
  `start-branch-missing`. When GitHub refuses the token or the clone fails in
  another way, it fails with `clone-failed`. Decision: the clone step fails,
  rather than a refusal of the start by the API, because the Start from list
  offers only branches that exist, so the case is rare.
- Right after the clone, before any code of the branch runs, the sandbox
  starts `mokly connect` with a one-use code, from a folder outside the work
  tree, with an absolute configuration path, with a `PATH` of system folders
  only, and with no `LD_` or `DYLD_` variable. `mokly connect` starts Mokly
  serve. Reason: no code of the branch can then change what `connect` runs.
- The sandbox then installs the dependencies in the lockfile order of the
  cloud builds, with a 10-minute limit. A failed or late install does not fail
  the start, because serve runs from the bundled CLI and Claude can install
  again.
- The start is done when the sandbox's link is online. When the link is not
  online 3 minutes after the install, the start fails with `start-failed`. A
  provider failure that three attempts do not overcome fails it with
  `start-failed` too.
- A failed start ends the sandbox, as a lost one ends, with the
  [line of its cause](./agent-sessions-sandbox-ends.md#log-lines). A sandbox that pauses while it starts goes on from its step when it
  resumes.
- While the sandbox starts, the Agent tab's log names its steps, as
  [The Agent tab](./viewer-chrome-agent.md#the-agent-tab) says.

## Pause And Resume

- A running sandbox pauses 10 minutes after the latest of its start or
  resume, the newest event of a session of the branch, the end of the newest
  turn of the branch, and the newest report of a reader that shows the branch,
  unless the sandbox is [busy](#the-limit-of-two). A check each minute pauses
  each such sandbox.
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
- Decision: only a message resumes the sandbox, rather than the opening of
  the branch too, so that a reader who only looks never pauses another
  member's sandbox at the limit of two.
- A resume is done when the sandbox's link is online again. When the provider
  no longer has the sandbox, or its link is not online 3 minutes after the
  provider resumed it, the sandbox is lost.
- The provider pauses a sandbox on its own 15 minutes after its last renewal.
  The API renews it every 5 minutes while the sandbox runs. Reason: when every
  API replica stops, each sandbox pauses within 15 minutes, so no sandbox runs
  unwatched.
- When the workspace gets no new sandbox time, each of its sandboxes that
  starts or runs pauses at once, also while a turn runs or a reader shows the
  branch, as [Agent usage](./agent-usage.md#spent-pools) says. Until sandbox
  time comes back, a message resumes or starts no sandbox, and it gets the
  [minutes refusal](./agent-usage.md#the-minutes-refusal).
- Paused time uses no session minutes, as
  [Agent usage](./agent-usage.md#the-meter) says.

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
  project where the caller has member access, oldest branch first. Each row
  gives the branch and the session as the read routes give them, except that
  the session's `credits` is always null, as
  [The Credit Facts](./agent-usage-notices.md#the-credit-facts) says.
  `session` is the session whose turn runs. Else it is
  the session of the oldest waiting message, and else the session whose
  message started or resumed the sandbox. The rows come from the transaction
  that counted the sandboxes.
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

## The End Of A Sandbox

[Agent sessions: ended sandboxes](./agent-sessions-sandbox-ends.md) owns a
lost sandbox and the log line of each end of a sandbox.
