# Agent Sessions: Diffs

Status: The follow-up item [A diff read of an older holder gives internal-error](../../../plans/follow-ups/diff-read-of-an-older-holder-gives-internal-error.md) gives `agent-runner-unavailable` when the replica that holds the link runs a version without the diff read.

This is the diffs sub-contract of
[Agent sessions: routes](./agent-sessions-routes.md) and of
[Agent sessions: turns](./agent-sessions-turns.md). The routes page owns the
REST routes of agent branches and their sessions. The turns page owns the
turns and their changed files. This page owns the diff read of a changed file
of a turn. [Connected machines](./connected-machines.md#replicas) owns the
path of the read between the API replicas.

## The Read

- `GET /v1/projects/{projectId}/agent-sessions/{sessionId}/turns/{turnId}/files/{index}/diff`
  reads the diff of one changed file of a turn. Its operation is
  `getAgentTurnFileDiff`.
- `turnId` is the UUID of a turn of the session.
- `index` is the place of the file, from 0, in the `files` of that turn's
  `turn-end` event, as [Changed Files](./agent-sessions-turns.md#changed-files)
  defines them.
- The read follows [REST transport](./rest-transport.md) for cache headers and
  error envelopes.
- Each reader with [member access](./agent-sessions.md#roles) may read the
  diff, as each such reader reads the log.
- Decision: the read names the file by its place in the turn's list. Reason:
  the runner's report names a file of a turn only by its root, its real path
  and its place, and the log keeps the place.
- Not chosen: the shown path in a query, because one masked display copy can
  stand for two real paths. Also not chosen: the sequence of the `turn-end`
  event, because the turn already names the runner's end.
- Only a turn of the session's own thread has files to read. Reason: the
  runner ends each subagent turn with no file report.

## Checks

- The read follows the rules of
  [Agent sessions: routes](./agent-sessions-routes.md) for the signed-in
  reader and member access, and [REST transport](./rest-transport.md) for its
  body.
- The read checks, in this order: a signed-in reader, the input, member
  access, the session, and the turn.
- A `turnId` that is not a UUID, an `index` that is not a whole number from 0
  to 2^53 − 1, a query, or a body inside the body limit gets
  `validation-failed`.
- The turn must be a turn of the session whose `turn-end` event the
  runner's own end gave, and that end must list a file at `index`.
- Without member access, and for an unknown session, turn or file, the read
  answers `not-found`.
- Then the read checks the sandbox that ran the turn, and then the runner, as
  [Refusals](#refusals) says.

## The File

- The read finds the file in the runner's own end of the turn: the end that
  gave the turn's `turn-end` event in the log. A turn that Mokly ended
  itself, such as at the expiry of its turn token, has no such end, so its
  read answers `not-found`, also when the runner's end comes later.
- The read takes the file at the same place in the `files` of that end. It
  asks the runner for that file by its root and its real path.
- The read never finds the file from the shown path, and it never sends the
  shown path to the runner.
- Decision: the read takes the real path from the runner's own end, rather
  than from a copy of the real paths beside the log. Reason: the log keeps
  only the display copies, because every reader of the session reads the log.

## The Answer

- The read answers 200 with `result`. `result` is `diff`, `file-not-found`,
  `file-unavailable` or `file-too-large`.
- `diff` gives `path`, `baseBranch`, `patch` and `binary`.
- `path` and `baseBranch` are the runner's display copies, as
  [Changed Files](./agent-sessions-turns.md#changed-files) says of the log.
  `baseBranch` is null when the runner has no base.
- `patch` is the runner's patch text of the file. `binary` is true for a
  binary file.
- `file-not-found`, `file-unavailable` and `file-too-large` are the runner's
  three failures, as its
  [reads and diffs](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/files-and-stats.md#reads-and-diffs)
  define them.
- `file-not-found`, `file-unavailable` and `file-too-large` give nothing
  more.
- Decision: `file-too-large` gives no size, rather than the runner's
  `sizeBytes` and `limitBytes`. Reason: the runner's counts measure different
  data, a version of the file, the patch up to its limit, or the whole reply,
  and no screen shows a size.
- Accepted cost: the runner's reply holds both versions of the file and the
  patch inside its message limit of 8 MiB, so a text file of more than about
  4 MiB gets `file-too-large`, although the answer leaves the versions out.
- The answer leaves out the two versions of the file and the runner's error
  text. Reason: the panel draws the lines of the patch, and each version can
  hold 5 MiB. The error text is the runner's own words.
- Decision: a failure of the runner is a `result` of the 200 answer, rather
  than a refusal for each failure. Reason: the runner answered about the
  file, and the read did not fail.

## The Diff Now

- The diff is the runner's diff of the file now, against the branch's base.
  Reason: the runner keeps no diff of a turn, and Mokly stores no file list of
  the branch.
- Accepted cost: after later edits, a diff can differ from the counts on the
  turn's chip.
- The diff comes only from the runner of the sandbox that ran the turn. A
  turn whose sandbox ended gets `agent-sandbox-lost`, also when the branch
  has a newer sandbox.
- Decision: only the turn's own runner answers, rather than the runner of a
  newer sandbox. Reason: a runner masks only the values that it knows, such
  as the tokens of its own turns. A newer runner would show a value in the
  path or in the patch that the log masked.

## Refusals

- A turn whose sandbox ended gets `agent-sandbox-lost`,
  `failed-precondition` 400, with no data. A branch with no sandbox that has
  not ended is such a case.
- A turn whose sandbox is paused gets `agent-sandbox-paused`,
  `failed-precondition` 400, with no data.
- A turn whose sandbox starts or runs gets `agent-runner-unavailable`,
  `unavailable` 503, with no data, in these cases:
  - It has no current link, or its current link is offline.
  - The replica that holds the link has no open runner channel of the link.
  - The replica that holds the link does not answer.
  - The runner does not answer within 10 seconds.
- Reason: a message resumes a paused sandbox, and a retry can reach a runner
  that reconnects. A sandbox that ended never comes back, so the diffs of its
  turns stay unavailable.
- Decision: a reason for each state, rather than one reason with the state as
  data. Reason: the branch read gives the state of the current sandbox, and
  each reason keeps one meaning.
- The 10 seconds start at the send of the command to the runner. They include
  the wait for a slot of the runner's
  [command budget](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/protocol.md#command-budget).
  Reason: the read answers inside the load balancer's limit of 30 seconds, and
  the runner answers a diff without a wait for its scans.
- Decision: `agent-runner-unavailable` for a runner that does not answer,
  rather than `deadline-exceeded` 504. Reason: an offline runner gets the same
  refusal at once, and the same retry helps both.
- The branch sandbox settings do not gate the read, as they do not gate the
  reader and screen grant routes.
- Decision: no gate, rather than the gate of the starts. Reason: the read
  starts no sandbox, and its refusals already cover a sandbox that does not
  run.
