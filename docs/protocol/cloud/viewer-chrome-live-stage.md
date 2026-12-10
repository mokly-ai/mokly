# Viewer Chrome: Live Stage

Status: The stage shows no dimmed screens of the start branch, and the tag row has no Live tag. The [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) adds what the stage shows while the link of a running sandbox is offline. The [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the start branch's dimmed screens with their note, and the Live tag of the tag row, with what the tag row shows while the link of a running sandbox is offline.

This is the live stage sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage): what
the stage and the publication pill show on an agent branch.

## The Stage And The Pill

- The stage shows the live screens of an agent branch while its sandbox starts
  or runs, its link is online and Serve is ready. The
  [session host](./catalogue-session-host.md) serves the live screens.
- The stage confirms the screen cookie before it mounts the live viewer. The
  app's [host transport](./viewer-host.md#live-screens) carries the live reads.
- When the branch opens without live screens or live screens stop, the stage
  chooses the newest ready publication of the agent branch, then of its start
  branch. For each branch, it uses the first ready row with a catalogue URL
  from that branch's publication history, across all pages.
- If neither branch has a ready publication, use the agent branch's
  [Viewer builds order](./viewer-builds.md#references-without-a-ready-publication).
  A queued or running build shows its build card. When it publishes, the
  stage resolves again at the same branch address.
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
- On an agent branch, the publication pill names the branch. It says
  Starting while the sandbox starts, resumes or starts again, until serve is
  ready. It says Live while the stage shows the live screens, and Paused
  while the sandbox is paused or lost, also beside a build card of the
  branch. Reason: the pill says what the stage shows.
- While the link of a `running` sandbox is offline, the pill says Starting in
  place of Live, and the stage keeps what it shows until the link is back or
  the sandbox is lost. Reason: the link of a running sandbox comes back within
  about 90 seconds after a deploy or a resume, and Starting already means
  "until serve is ready". A switch to the newest publication would flash at
  each reconnect.
- Paused shows the short SHA of the publication on the stage. Starting and
  Live show no short SHA, because the live screens that they announce have
  no commit of their own.
- While the stage shows the live screens, its tag row adds Live.
- While the link of a `running` sandbox is offline, the stage's tag row drops
  Live, also while the stage keeps the live screens. Reason: Live says that
  the screens follow the sandbox, and they do not while the link is offline.
- While the first sandbox of a branch starts, the stage keeps the start
  branch's screens, dimmed, with the note "Screens of {start branch} until
  the live screens start". Once serve is ready, the stage shows the live
  screens.
- When a paused or lost sandbox resumes or starts again, the stage keeps
  that publication until serve is ready, and then shows the live screens.
