# Viewer Chrome: Live Stage

This is the live stage sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage): what
the stage and the publication pill show on an agent branch, and on a
reference that shows a [view sandbox](./view-sandboxes.md).

## The Stage And The Pill

- The stage shows the live screens of an agent branch while its sandbox starts
  or runs, its link is online and Serve is ready. The
  [session host](./catalogue-session-host.md) serves the live screens.
- The stage confirms the screen cookie before it mounts the live viewer. The
  app's [host transport](./viewer-host.md#live-screens) carries the live reads.
- When the branch opens without live screens, or live screens stop for a
  reason other than an offline link, the stage chooses the newest ready
  publication of the agent branch, then of its start branch. For each branch, it uses the first ready row with a catalogue URL
  from that branch's publication history, across all pages.
- If neither branch has a ready publication, use the agent branch's
  [Viewer builds order](./viewer-builds.md#references-without-a-ready-publication).
  So a queued or running build of the agent branch shows its build card only
  while the stage shows no live screens and neither branch has a ready
  publication. When the build publishes, the stage resolves again at the
  same branch address.
- While the tab is visible, read the agent branch every 60 seconds when the
  notice socket is down or live screens are absent. Resolve the publication
  candidates when live screens are absent. If a poll, notice, or resync
  finds a newer publication, keep the current publication and selection
  and offer **View latest**, as
  [Viewer address state](./viewer-address-state.md#panels-settings-and-history)
  says. **View latest** resolves the stage again at the branch address and
  keeps the selection. A card switches when a publication is ready. Live
  screens replace the current stage as soon as they are ready.
- A failed background read keeps the last good stage and its notice
  subscription. While the tab is visible, retry after one second and double
  the delay after each failure, up to 60 seconds. A failed first branch read
  shows **Try again**.
- At an agent branch's address, the publication pill names the branch and,
  while the stage shows a publication, that publication's short SHA. The
  pill names no state: no Live, Starting or Paused, and no mark. The live
  screens show no short SHA, because they have no commit of their own.
  Decision: the pill names only the reference and its SHA (Cal, 2026-12-21).
  The bar's [cloud](./viewer-chrome-cloud.md) names the state of the machine.
- While the link of a `running` sandbox is offline, the stage keeps what it
  shows, the live screens or a publication, until the link is back or the
  sandbox is lost. Reason: the link of a running sandbox comes back within
  about 90 seconds after a deploy or a resume. A switch to the newest
  publication would flash at each reconnect.
- While the sandbox starts, resumes or starts again and the stage shows the
  start branch's screens, as while the first sandbox of a branch starts, the stage dims
  them under the note "Screens of {start branch} until the live screens
  start". The note takes no pointer, so the reader still pans and picks the
  dimmed screens. Once serve is ready, the stage shows the live screens.
- When a paused or lost sandbox resumes or starts again, the stage keeps
  that publication until serve is ready, and then shows the live screens.

## Tag Row

The stage's tag row adds nothing after the screen's change status: no Live
and no "Build failed", on an agent branch and on a view sandbox. The app
does not read serve's [build state](../mokly-serve-build-state.md).
Decision: no tag (Cal, 2026-12-21, B, over A, which kept "Build failed"
alone). Reason: the pill and the stage already show what the reader sees, and
the agent reads serve's errors through its Mokly MCP server
(`docs/protocol/cloud/agent-sessions-sandbox-tools.md#the-mokly-mcp-server`).

## View Sandboxes

- A reference with no ready publication, or the address of one commit of it
  with none, shows a project reader its [view sandbox](./view-sandboxes.md)
  where the
  [Viewer builds order](./viewer-builds.md#references-without-a-ready-publication)
  chooses it. When the stage chooses it, the app starts the view sandbox, or
  resumes it, through the start route, with the address's commit or null. A
  reader with no credential of a public project starts it too.
- While the sandbox starts, the stage shows the card "Opening live screens"
  over the [setup steps](./viewer-chrome-cloud.md#setup-steps) of its start,
  with the current step from the read.
- When the sandbox runs, its link is online and serve is ready, the stage
  confirms the screen cookie of the view sandbox's session host and shows the
  live screens, with no tag, as the [tag row](#tag-row) says. The pill names
  the reference and the short SHA of the read's `headSha`, and no SHA while
  `headSha` is null.
- While the sandbox is paused, the app resumes it through the start route.
  The stage shows the start's card until serve is ready again.
- When the sandbox is `lost` after a start, the stage shows "The live screens
  couldn’t start" with **Try again**, which calls the start route again.
- A start refused with `agent-minutes-spent` shows "Live screens resume on
  {date}" with the minutes used, and an owner's **Upgrade to Team**. A start
  refused for repository access, and a project whose repository is not
  connected, show "Mokly can’t reach this repository" with "Check the GitHub
  installation, then try again." and **Try again**. The app does not call the
  start route for a project whose repository is not connected.
- While the stage shows the view sandbox, the app reports a reader once a
  minute from a visible tab, and reads the view sandbox as
  [Live notices](./view-sandboxes.md#live-notices) says.
- When a publication of the reference is ready, the stage resolves again and
  shows it, so a published reference shows no view sandbox. A view sandbox
  with a pinned commit keeps its address, which resolves to a publication of
  that commit only when the reader opens it again.
