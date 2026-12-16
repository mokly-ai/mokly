# Agent Sessions: Turns

Status: The follow-up item Stop misses a turn after its token expired (`plans/follow-ups/stop-misses-turn-after-token-expiry.md`) adds the Stop of a turn whose turn token expired before Mokly ended it. The API does not check the model ID of a message against the model list yet, and it gives a message without a model or an effort no default from the default choice. In the Codex sessions plan of the private repository `mokly-ai/mokly-cloud`, Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) checks each model against the list, gives a message without a model the default model of its session's agent, and refuses a model of the other agent. No turn runs Codex until Milestone 7 (`plans/codex-sessions.md#milestone-7-branch-sandbox-template`) installs Codex in the branch sandbox.

This is the turns sub-contract of [Agent sessions](./agent-sessions.md). It
owns how a message starts, steers or waits for a turn, and Stop. It also owns
the model and the effort, the session events of a turn,
the end of each turn and its changed files.
Agent sessions: runtime (`docs/protocol/cloud/agent-sessions-runtime.md`)
owns the base instructions.
[Agent sessions: routes](./agent-sessions-routes.md) owns the message and stop
routes and their checks.
[Agent logins](./agent-logins.md#login-order) owns the login of each turn.
Agent sessions: branch sandboxes (`docs/protocol/cloud/agent-sessions-sandbox-runtime.md#the-runner`) owns the
runner that runs the turns.

## Messages

A turn is the agent's work on one or more messages of a session's starter. A
session runs at most one turn at a time.

- A message steers the running turn of its session while that turn has no
  stop cause and its turn token has not expired. A message that steers keeps
  the model and the effort of that turn. Reason: a turn whose token expired
  cannot reach the model, so a message that steered it would not run.
- Else, the message starts a turn when the branch's sandbox runs and no
  earlier turn of the session waits for its end from the runner.
- Else, the message waits. A message waits until a turn takes it or a Stop
  or an end drops it.
- Reason: the runner refuses a second turn of one thread. A Stop drops a
  message that reaches its turn, as the runner's
  [turns and agents](https://github.com/Firna-AI/agent-runner/blob/28ad3d809769ef96014f0bc1c6177854af1fd808/docs/turns-and-agents.md)
  page says.
- A turn starts with every waiting message of its session, oldest first. The
  turn takes the model and the effort of its first message.
- A turn starts only while its starter may start one, by the role and the
  Free rule that the [message route](./agent-sessions-routes.md) checks. When
  a turn of waiting messages starts after its starter lost that right, the
  turn fails with the error code `permission-denied`, or `plan-required` for
  the Free rule, and its waiting messages belong to that turn. A starter who
  lost [member access](./agent-sessions.md#roles) gets `permission-denied`.
  Reason: a turn spends sandbox time and model use as a start does, so a
  message that waited must not run on a right that its starter lost.
- A message that a turn took, but that the runner did not run, waits again
  when the turn finishes with no stop cause and its sandbox did not end. The
  next turn takes it. A message that reaches the runner just after the end of
  its turn is such a message.
- In every other case such a message never runs: when the turn stops or
  fails, when the turn has a stop cause, or when its sandbox ended. Reason: a
  stopped turn drops its messages, as the runner does, and a Stop also cancels
  a message that the runner did not run before it finished. A failed turn does
  not run its messages again, so that a failure cannot start itself again in a
  loop.
- A message that the starter sends while the sandbox starts waits. It joins
  the first turn when the sandbox runs. Decision: the composer stays ready
  while the sandbox starts, rather than waiting for the runner, because the
  waiting messages reach the runner once it is ready.

## Stop

- **Stop** stops the running turn of the session. It also drops the waiting
  messages of the session. A dropped message never runs.
- Stop gives the running turn the stop cause `member` when the turn has no
  stop cause. The first stop cause of a turn stays, and a later stop keeps it.
- The log gets a `stop` event only when the Stop stopped a turn or dropped a
  message.
- Reason: work that a Stop ended must not run later, as the runner's turn
  rules say.

## Model And Effort

- Each message carries a choice of the composer: a model and an effort, as
  [Agent models](./agent-models.md#terms) defines them.
- The model is a model ID of the [model list](./agent-models.md#the-model-list),
  and the effort is one of the efforts that the list gives for that model. The
  agent program gets the model ID unchanged.
- The model of a message belongs to its session's agent. A message whose
  model belongs to the other agent gets `validation-failed`, and so does a
  model that the list does not hold or an effort that the list does not give
  for the model.
- Decision: `validation-failed`, rather than the default model of the
  session's agent or a new session that the API makes (Codex sessions
  decision 5 A). Reason: a session keeps its agent, as
  [Sessions](./agent-sessions.md#sessions) says, and a silent change of the
  model would run a model that the member did not pick. The
  [model menu](./viewer-chrome-agent-model-menu.md#a-model-of-the-other-agent)
  opens a new session for such a model.
- A message without a model uses the
  [default model](./agent-models.md#the-default-choice) of its session's
  agent. A message without an effort uses the
  [nearest effort](./agent-models.md#terms) of its model for the effort of the
  default choice. A message without a model gets `validation-failed` when the
  model list holds no model of its session's agent.
- The first message of a start without a model uses the model of the default
  choice, and the new session takes its agent, as
  [Agent sessions: routes](./agent-sessions-routes.md) says.
- The effort is `low`, `medium`, `high`, `xhigh` or `max`, for both agents. A
  Codex turn passes its effort to Codex unchanged.
- Fast mode stays off.
- Decision: these five efforts, rather than also `none` or `ultra`. `none`
  leaves the effort to Claude Code, and `ultra` turns on a Claude Code mode
  that the composer does not offer.

## The Log

The log of a session shows its events in sequence order, as the
[events read](./agent-sessions-routes.md) gives them. The newest entries stay
at the log's foot. Every event has `kind`, `sequence` and `createdAt`.
[Notices](./agent-sessions-notices.md#notice-kinds) owns the `message`, `stop` and
`sandbox` events. A turn writes these kinds:

- `turn`: a turn started. It holds `turnId`, the turn's UUID, its `model`, a
  model ID, its `effort`, and `messageIds`, the UUIDs of the messages that
  started the turn.
- `text`: the next part of a reply, as it streams. It holds `turnId`,
  `thread`, `messageId` and `text`.
- `reply`: a whole reply. It holds `turnId`, `thread`, `messageId`, `text` and
  `answers`, the IDs of the member's messages that the reply answers.
- `tool`: a step of the agent. It holds `turnId`, `thread` and `tool`, with the
  step's `id`, `name`, `kind`, `target` and `state`.
- `subagent`: a subagent started. It holds `turnId`, the parent turn, `thread`,
  the child thread, `parentThread` and `description`.
- `turn-end`: a turn ended, as [Ends Of A Turn](#ends-of-a-turn) says.

The fields have these values:

- In each kind other than `turn`, `turnId` is a string, as the runner gives
  it. `messageId` is a string that names the agent's reply.
- `thread` is null for the session's own thread. In the events of a subagent,
  `thread` names the child thread.
- `parentThread` is null when the parent of the subagent is the session's own
  thread. `description` is a string or null.
- The `kind` of a tool is `read`, `search`, `create`, `edit`, `run`,
  `computer` or `other`. Its `state` is `running`, `done`, `stopped` or
  `failed`.
- One `text` event can hold several parts of a reply. One `tool` event can
  hold several updates of one step.
- The events keep no tool detail and no thinking. Reason: the panel shows each
  step by its kind and its target, the reply as it streams, and the end with
  its time and its files. The runner's records keep the rest.
- A subagent shows as a read-only child thread under its session.

## Ends Of A Turn

Each turn ends once, with one `turn-end` event. The event holds `turnId`,
`thread`, `state`, `cause`, `durationMs`, `files`, `omittedFileCount`,
`filesUnavailable`, `error` and `endReason`.

- `state` is `finished`, `stopped` or `failed`.
- `cause` is the first stop cause of the turn: `member`, `time-limit`,
  `minutes` or `credits`. A turn with no stop cause gets the cause of the end
  by Mokly below, or null when the runner ended it.
- `durationMs` is the time of the turn in milliseconds.
- `error` holds the `code` and the `message` of a failed turn, or is null.
- `endReason` is `background-work-limit` when the runner ended a turn at its
  limit of background work. Else it is null.
- When Mokly refuses the runner's end of a turn, the turn fails with the
  error code `end-refused`.

A turn shows the line of its cause:

| Cause        | Line                                                      |
| ------------ | --------------------------------------------------------- |
| `member`     | "You stopped this turn."                                  |
| `time-limit` | "This turn stopped at the 2-hour limit."                  |
| `minutes`    | "This turn stopped when the session minutes ran out."     |
| `credits`    | "This turn stopped when the Mokly credits ran out."       |
| `sandbox`    | The line of the sandbox's end, which the next event gives |

- A failed turn with no cause says "{agent} couldn’t finish this turn", with
  the name of the session's agent, Claude or Codex, in place of {agent}, and
  its error's `message` in a closed **Details**. It offers **Try again**
  unless its error code is `login-required`, `permission-denied` or
  `plan-required`, or a message that started it is not in the log.
- Decision: no Try again after those codes, rather than after every failed
  turn, because the same message then meets the same refusal: no login can
  run it, or its starter lost the right to start a turn (call 2750).
- **Try again** sends each message that started the turn again, oldest first,
  each after the answer to the one before: the first starts a turn or waits,
  and each later one steers that turn or waits with it. A refusal stands at
  the composer, as for its own message, and its **Try again** sends the
  refused message and those after it (call 2772). Decision: one send for
  each, rather than one joined message, which can pass the body limit.
- A stopped turn keeps the reply as far as it went.
- After the end of a turn, the composer is ready again.
- Mokly ends a turn itself when its runner cannot report the end: when its
  sandbox ends, when the workspace's sandbox time ends, and when its turn
  token expired with no end. A later end from the runner then changes nothing.
- An end by Mokly comes after every runner event of the turn that Mokly stored
  before it, so the log keeps the reply and the runner's own end when they
  came first. When Mokly cannot read those stored events, it ends the turn
  anyway, and the log never gets them. Reason: a stored event that Mokly
  cannot read must not keep a sandbox from its pause or its end.
- Reason: the log and the composer must not show a running turn in a paused
  or lost sandbox.
- An end by Mokly has the state `stopped` and no changed files, so
  `filesUnavailable` is true.
- A turn with no stop cause then gets the cause `sandbox` when its sandbox
  ends, `minutes` when the sandbox time ends, and `time-limit` when its token
  expired. A turn with a stop cause keeps it. Reason: the first stop cause
  stays, so a member who pressed Stop just before the sandbox ended reads "You
  stopped this turn.".

Mokly stops a turn for these causes:

- Mokly stops each turn that started 2 hours ago or more and has no stop
  cause, within a minute, with `time-limit`. While the link is down, the stop
  waits for the link, and the expiry of the turn token ends the model
  requests of the turn.
- Decision: a 2-hour cap, rather than no cap, because a stuck turn keeps its
  sandbox running and spends the pool (decision 42 B).
- When the gateway refuses a request of a turn on Mokly credits because the
  credits are spent, Mokly stops the turn with `credits`. A refusal for
  another cause, such as a body whose cost has no bound, stops nothing.
- When the workspace gets no new sandbox time, each running turn of its
  sandboxes stops with `minutes`, as
  [Agent usage](./agent-usage.md#spent-pools) says. The waiting messages of
  the sessions of those sandboxes are dropped.
- When a sandbox ends, its running turns end and the waiting messages of its
  branch are dropped, as
  [Ended sandboxes](./agent-sessions-sandbox-ends.md#turns-at-the-end) says.

## Changed Files

- The `files` of a turn's `turn-end` event list the files that the turn
  changed, as the runner reports them in
  [Changed files of a turn](https://github.com/Firna-AI/agent-runner/blob/28ad3d809769ef96014f0bc1c6177854af1fd808/docs/files-and-stats.md#changed-files-of-a-turn).
- Each file has `path`, `previousPath` or null, `change`, and the `added` and
  `removed` line counts. `change` is `added`, `modified`, `deleted`, `renamed`
  or `untracked`.
- `path` and `previousPath` are the runner's display copies when the runner
  gives them, and the real paths otherwise, as the runner's
  [Paths](https://github.com/Firna-AI/agent-runner/blob/28ad3d809769ef96014f0bc1c6177854af1fd808/docs/files-and-stats.md#paths)
  rule says. Reason: the runner masks a secret in a path only in its display
  copy, and every reader of the session reads the log.
- `omittedFileCount` counts the changed files that the list leaves out.
- `filesUnavailable` is true when the runner could not read the changed files
  of the turn, or when Mokly took no end of the turn from the runner. The list
  is then empty.
- The log shows each changed file's [diff](./agent-sessions-diffs.md).
- Mokly stores no file list of the branch. The branch read gives the count of
  the branch's commits, as
  [Agent sessions: routes](./agent-sessions-routes.md) says.
- Reason: the panel shows only the files of each turn and the commit count.
