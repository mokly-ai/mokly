# Agent Sessions: Diffs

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

- A `turnId` that is not a UUID, an `index` that is not a whole number from 0
  to 2^53 − 1, a body or a query gets `validation-failed`.
- The read checks, in this order: a signed-in reader, member access, the
  session, and the turn.
- The turn must be a turn of the session with a stored end from the runner.
  That end must list a file at `index`.
- A read with no session gets `not-found`, as the other session reads do.
  Each of the other checks also refuses with `not-found`.
- Then the read checks the branch's sandbox, and then the runner, as
  [Refusals](#refusals) says.

## The File

- The read finds the file in the runner's own end of the turn. This is the
  first end of the turn that Mokly stored from a runner of the turn's sandbox
  record.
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
- `file-not-found` and `file-unavailable` give nothing more.
- `file-too-large` gives `sizeBytes` and `limitBytes`.
- The answer leaves out the two versions of the file and the runner's error
  text. Reason: the panel draws the lines of the patch, and each version can
  hold 5 MiB. The error text is the runner's own words.
- Decision: a failure of the runner is a `result` of the 200 answer, rather
  than a refusal for each failure. Reason: the runner answered about the
  file, and the read did not fail.

## The Diff Now

- The diff is the runner's diff of the file now, against the branch's base.
- The diff comes from the runner of the branch's current sandbox. This also
  holds for a turn that an earlier sandbox ran. Reason: the root and the real
  path of the runner's report name the same file in each checkout of the
  branch.
- Reason: the runner keeps no diff of a turn, and Mokly stores no file list of
  the branch.
- Accepted cost: after later edits, a diff can differ from the counts on the
  turn's chip.

## Refusals

- A branch with no sandbox that has not ended gets `agent-sandbox-lost`,
  `failed-precondition` 400, with no data.
- A branch whose sandbox is paused gets `agent-sandbox-paused`,
  `failed-precondition` 400, with no data.
- A sandbox that starts or runs gets `agent-runner-unavailable`,
  `unavailable` 503, with no data, in these cases:
  - It has no current link, or its current link is offline.
  - The replica that holds the link has no open runner channel of the link.
  - The replica that holds the link does not answer.
  - The runner does not answer within 10 seconds.
- Reason: a message resumes a paused sandbox and starts a lost one again. A
  retry can reach a runner that reconnects.
- Decision: a reason for each state, rather than one reason with the state as
  data. Reason: the branch read gives the state, and each reason keeps one
  meaning.
- The 10 seconds start at the send of the command to the runner. They include
  the wait for a slot of the runner's
  [command budget](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/protocol.md#command-budget).
  Reason: the read answers inside the load balancer's limit of 30 seconds, and
  the runner answers a diff without a wait for its scans.
- Decision: `agent-runner-unavailable` for a runner that does not answer,
  rather than `deadline-exceeded` 504. Reason: an offline runner gets the same
  refusal at once, and the same retry helps both.
- The branch sandbox settings do not gate the read, as they do not gate the
  reader and screen grant routes. Without them no sandbox starts, so the read
  gets `agent-sandbox-lost` or `agent-runner-unavailable`.
