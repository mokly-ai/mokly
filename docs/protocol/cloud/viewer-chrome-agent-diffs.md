# Viewer Chrome: Diffs

This is the diffs sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-agent-tab): what the
diff of a changed file shows under its turn in the Agent tab's log. A press on
a file's chip opens that file's diff inline, under the turn, and a press on
the pressed chip closes it.
[Agent sessions: diffs](./agent-sessions-diffs.md) owns the read of the diff.

## The Diff

- The diff is a region named by the file's path, with the path at its head
  over its lines. Each press that opens a diff reads it, because the diff is
  the file's diff now (call 2817).
- The lines are those of the patch's hunks, each with its mark, without the
  patch's head, the first hunk's head and the note that the file ends without
  a line feed (call 2831). Each later hunk starts with its head as a quiet
  line, so two distant edits do not read as one block (call 2836).
- The head counts the lines that the diff shows, "+{added} −{removed}", which
  can differ from the chip's counts after later edits (call 2818).
- While the read runs, the head says "Reading the diff…" in the place of the
  counts, and one line waits as a placeholder (call 2819).
- In place of the lines, with no counts and no control, the diff says
  (calls 2820 and 2839):

| Answer                                                  | Line                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| A binary file                                           | "This is a binary file."                                             |
| A text file with no changed line, such as a mode change | "This change has no lines to show."                                  |
| `file-not-found`                                        | "This file is no longer on the branch."                              |
| `file-unavailable`                                      | "The sandbox couldn’t read this file."                               |
| `file-too-large`                                        | "This diff is too large to show."                                    |
| `agent-sandbox-paused`                                  | "The sandbox is paused. The next message resumes it."                |
| `agent-sandbox-lost`                                    | "This turn’s sandbox has ended, so its diff is no longer available." |

- Decision: no Try again on these lines, rather than one on each, because the
  same read gives the same answer until the file or the sandbox changes, and
  the next press on the chip reads again.
- `agent-runner-unavailable`, or a read that fails for another reason, is an
  alert in place of the lines, "The diff couldn’t load", with Details where
  Mokly answered. It offers Try again where the same read can pass, as after
  `agent-runner-unavailable` (call 2821), and not after `not-found` or
  `validation-failed`, which the same read meets again (call 2832).
