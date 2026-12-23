# Agent Sessions: Ended Sandboxes

Status: Mokly does not remove a paused sandbox yet, so a paused sandbox stays until it is lost. Milestone 4 of the Branch sandbox cleanup plan (`plans/branch-sandbox-cleanup.md#milestone-4-passes`) in `mokly-ai/mokly-cloud` builds the removal and its causes `idle`, `branch-merged` and `branch-deleted`.

This is the sub-contract of [Agent sessions: branch sandboxes](./agent-sessions-sandbox.md)
for the end of a branch's sandbox. It owns a lost sandbox, the removal of a
paused sandbox, the turns and the waiting messages at the end, and the line
of each end in the log. Its [Start](./agent-sessions-sandbox.md#start)
section owns a failed start.

## A Lost Sandbox

- A running sandbox is lost when its link stays offline for 5 minutes and the
  provider reports no paused sandbox, or when the provider no longer has it.
  A sandbox that the provider paused on its own becomes `paused`. Reason: a
  reconnect after a deploy or a resume takes at most about 90 seconds, as the
  [delays of the link](../mokly-connect-link-closes.md#retries) say.
- When a branch's sandbox is lost, its place in the limit frees at once, its
  session minutes stop, and each session of the branch gets the line of
  `lost`.
- The next message starts a new sandbox from the agent branch as pushed.
  When the agent branch was never pushed, the new sandbox starts from the
  newest commit of the start branch.
- Decision: the next message starts the new sandbox, as a message resumes a
  paused sandbox, rather than a Restart control or an automatic restart.

## A Removed Sandbox

- Mokly removes a paused sandbox 14 days after its pause when no message
  resumed it in that time. The cause is `idle`.
- Mokly removes a paused sandbox at once when GitHub reports its agent
  branch merged or deleted. The cause is `branch-merged` or
  `branch-deleted`. A merge counts only for a pull request from the
  project's repository whose head is the agent branch.
- When more than one cause holds, a merge wins over a deletion, and a merge
  or a deletion wins over `idle`. Reason: GitHub can delete the branch at
  its merge, and the merge tells the member that the work is on the base
  branch.
- A deletion waits while Mokly holds an open pull request from the agent
  branch. GitHub closes that pull request when it deletes the branch. When
  GitHub reports the close, the sandbox ends with `branch-merged` if the
  pull request merged, and with `branch-deleted` if not. Reason: GitHub can
  report the deletion of a merged branch before the merge.
- Mokly removes only a paused sandbox that no start, resume or turn uses.
  When GitHub reports the merge or the deletion while the sandbox runs, the
  sandbox ends after its [idle pause](./agent-sessions-sandbox.md#pause-and-resume).
- A removal ends the sandbox as a loss ends it, and each session of the
  branch gets the line of the cause.
- The next message starts a new sandbox from the agent branch as pushed, as
  for a lost sandbox. When GitHub does not have the agent branch, as after a
  deletion, the new sandbox starts from the newest commit of the start
  branch.
- Decision: a paused sandbox ends after 14 days with no message and at a
  merge or a deletion of its branch, rather than a paused sandbox that stays
  until it is lost, or the idle end alone. A merged or deleted branch does
  not need its sandbox again, and the idle end removes the rest.
- Decision: a fixed lifetime from the start was rejected, because it can end
  a sandbox in use.
- Decision: a removal never ends a running sandbox, so that it never stops a
  turn or a start.

## Turns At The End

- When a branch's sandbox ends, Mokly ends each running turn of the sandbox
  before the `sandbox` event.
  [Ends Of A Turn](./agent-sessions-turns.md#ends-of-a-turn) gives the end and
  the cause of each turn.
- The end also drops the waiting messages of the branch's sessions.
- Reason: the runner is gone, and the next message starts a new sandbox with
  only that message (decision 151 A).

## Log Lines

When a branch's sandbox ends, each session of the branch gets one `sandbox`
event with the cause of the end. The event has no actor. The log shows the
line of its cause. The start steps leave no line, because the branch read
gives them while they run.

| Cause                       | Line                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `lost`                      | "The sandbox was lost. Edits that were not pushed are lost."                                                |
| `idle`                      | "The sandbox was removed after 14 days without use. Edits that were not pushed are lost."                   |
| `branch-merged`             | "The branch was merged, so its sandbox was removed. Edits that were not pushed are lost."                   |
| `branch-deleted`            | "The branch was deleted on GitHub, so its sandbox was removed. Edits that were not pushed are lost."        |
| `start-branch-missing`      | "The start branch is no longer on GitHub. Restore it, then send a message."                                 |
| `clone-failed`              | "The sandbox couldn’t clone the branch. Send a message to try again."                                       |
| `start-failed`              | "The sandbox didn’t start. Send a message to try again."                                                    |
| `no-repository`             | "This project has no GitHub repository. Connect one, then send a message."                                  |
| `repository-not-selected`   | "The Mokly app can no longer read this repository. Allow it on GitHub, then send a message."                |
| `installation-missing`      | "The Mokly app isn’t installed for this repository. Install it, then send a message."                       |
| `installation-suspended`    | "This repository’s GitHub account is suspended. Resume it on GitHub, then send a message."                  |
| `installation-disconnected` | "This repository’s GitHub account isn’t connected to Mokly. Connect it, then send a message."               |
| `installation-elsewhere`    | "This repository’s GitHub account is connected to another workspace. Connect it here, then send a message." |

Decision: every session of the branch gets the line, rather than only the
session whose message started the sandbox, because the sessions share the
sandbox and a reader of any of them must see why it stopped.
