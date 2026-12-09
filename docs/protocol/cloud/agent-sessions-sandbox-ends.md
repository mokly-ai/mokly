# Agent Sessions: Ended Sandboxes

Status: The end of a sandbox ends no turn and drops no message yet. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) adds that.

This is the sub-contract of [Agent sessions: branch sandboxes](./agent-sessions-sandbox.md)
for the end of a branch's sandbox. It owns a lost sandbox, the turns and the
waiting messages at the end, and the line of each end in the log. Its
[Start](./agent-sessions-sandbox.md#start) section owns a failed start.

## A Lost Sandbox

- A running sandbox is lost when its link stays offline for 5 minutes and the
  provider reports no paused sandbox, or when the provider no longer has it.
  A sandbox that the provider paused on its own becomes `paused`. Reason: a
  reconnect after a deploy or a resume takes at most about 90 seconds, as the
  [delays of the link](../mokly-connect-link.md#the-socket) say.
- When a branch's sandbox is lost, its place in the limit frees at once, its
  session minutes stop, each session of the branch gets the line of `lost`,
  and Mokly destroys the provider sandbox.
- The next message starts a new sandbox from the agent branch as pushed.
  When the agent branch was never pushed, the new sandbox starts from the
  newest commit of the start branch.
- Decision: the next message starts the new sandbox, as a message resumes a
  paused sandbox, rather than a Restart control or an automatic restart.

## Turns At The End

- When a branch's sandbox ends, each running turn of the sandbox ends with the
  cause `sandbox`, before the `sandbox` event, as
  [Ends Of A Turn](./agent-sessions-turns.md#ends-of-a-turn) says.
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
