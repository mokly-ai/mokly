# Viewer Chrome: Cloud Machine

Status: The bar draws no cloud over stored screens, until Milestone 7 of the commit-keyed viewer plan (`plans/commit-keyed-viewer.md#milestone-7-live-start-and-the-newest-commit-viewer`) in `mokly-ai/mokly-cloud`.

This is the cloud machine sub-contract of [Viewer chrome](./viewer-chrome.md):
the `cloud` trigger in the bar and the status that it opens. The cloud machine
is the sandbox behind the open reference: the
[branch sandbox](./agent-sessions-sandbox.md) of an agent branch, or a
[view sandbox](./view-sandboxes.md) of the reference: the one that the stage
shows, the one that a prop edit on stored screens starts, or the one that gets
[the newest commit](./viewer-chrome-live-stage.md#the-newest-commit) ready.

## The Cloud

- The full bar draws a cloud outline before History, after the people who have
  the project open. Every reader of the reference sees it.
- The bar draws the cloud only while the open reference has a cloud machine
  that starts or runs, also over stored screens. Stored screens with no such
  machine have none. A lost or removed branch sandbox has none, and neither
  has a view sandbox whose start was refused or failed.
- The colour of the outline shows the state of the machine:

| State    | When                                                                                                       | The outline                |
| -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------- |
| Running  | The sandbox is `running`, or its live screens are ready to open                                            | `signalDeep`, the green    |
| Starting | The sandbox is `starting`, or it is a view sandbox whose live screens are not ready, also while it resumes | Muted, with a moving sheen |
| Paused   | The branch sandbox is `paused`                                                                             | Muted                      |

- The sheen is that of the skeleton: a brighter band sweeps over the muted
  outline from its start to its end, in 1.3 seconds, again and again. For a
  reader who asks for reduced motion, the band stands still in the middle.
- The trigger's accessible name and its tooltip are "Cloud machine, {state}",
  so the colour is never the only sign of the state.
- Decision: a plain outline that changes its colour, with a sheen while the
  machine starts (Cal, 2026-12-23, over a dot on the cloud, a filled cloud and
  a symbol inside it).
- Decision: the bar shows the cloud and the pill still names no state, as
  [The stage and the pill](./viewer-chrome-live-stage.md#the-stage-and-the-pill)
  says, because the pill names what the stage shows and the cloud names the
  machine behind it.

## The Status

The cloud opens the status of the machine, a popover in the look of the bar's
menus. It starts with "Cloud machine" and the state, and then shows:

| State    | Rows                                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| Running  | "Showing", with "Live screens" or "Published screens", and "Pauses", with "After 10 min idle"                     |
| Starting | The [setup steps](#setup-steps)                                                                                   |
| Paused   | "Showing", with "Published screens", "Commit", with the short SHA, and "Send Claude a message to start it again." |

- "Showing" and "Commit" name the catalogue that the stage opened. While the
  stage opens it, and after it could not open, the status leaves these rows
  out, because the stage says so itself. One preview that does not load changes
  neither row.
- The sentence about the message shows only to a reader whose message starts
  the machine: a reader who can start sessions, with a usable GitHub sign-in,
  while the workspace has session minutes, messages are not paused, and no
  notice of a refused message stands.
- The 10 minutes are those of
  [Pause and resume](./agent-sessions-sandbox.md#pause-and-resume) and of
  [Pause and minutes](./view-sandboxes.md#pause-and-minutes).
- The status follows the machine while it is open. It closes when the machine
  goes away, and stays closed when the machine comes back.
- The status holds no action and no usage figures. Decision: the state with a
  few details (Cal, 2026-12-23, over the state alone, and over CPU and memory
  with a button that starts the machine). Only a message resumes a branch
  sandbox, and the reads give no usage.
- The trigger uses `aria-haspopup="dialog"` and says whether the status is
  open. The status is one of the bar's menus, so one of them is open at most.
  It takes the focus as it opens. Escape and a press outside close it and
  return the focus to the cloud. A preview frame that takes the focus from a
  press closes it too, and keeps the focus.

## Setup Steps

A start has three steps, in this order: "Cloning {repository}", "Installing
dependencies" and "Starting live screens". The status and the stage's
[start card](./viewer-chrome-live-stage.md#view-sandboxes) show the same steps,
from the step of the newest read:

| The read's step                    | The step that runs      |
| ---------------------------------- | ----------------------- |
| None read yet, or `cloning`        | Cloning {repository}    |
| `starting-screens` or `installing` | Installing dependencies |
| null                               | Starting live screens   |

The steps before it are done, and the steps after it wait. In the status, each
step also says its state to assistive technology, as "Done", "Running" or
"Waiting", and the one that runs is the current step. Reason: the sandbox
connects before it installs, so the read names `starting-screens` before
`installing`, and it names no step while the live screens build. With one step
for the first two, no step goes back.

## More

The compact bar draws no cloud. **More** starts with the same status, over a
divider, on a narrow window and in the bottom sheet of a phone.

## Mockups

`app/viewer/menus/cloud-machine` draws the status of a running machine, and
its variants `starting` and `paused` the other two states. Each draws the
popover under the cloud, **More** on a compact bar, and the sheet of a phone.
The drawings of an agent branch and of a view sandbox draw the cloud in their
bar.
