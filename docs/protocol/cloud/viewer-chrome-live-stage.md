# Viewer Chrome: Live Stage

Status: When the tab shows again while a read of the build state runs, the app does not read the build state again before the next 10-second read. A read that never answers stops all later reads. The follow-up item for the build state's reads (`plans/follow-ups/build-state-return-waits-for-a-running-read.md`) decides how the next read starts in both cases.

This is the live stage sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage): what
the stage and the publication pill show on an agent branch.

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
- At an agent branch's address, the publication pill names the branch, and
  the rule that chooses the stage also gives the pill its state. The pill
  says Live while the stage shows the live screens and they follow the
  sandbox, and Paused while the sandbox is paused or lost, also beside a
  build card of the branch. Otherwise it says Starting, as while the sandbox
  starts, resumes or starts again, until serve is ready. Reason: the pill
  says what the stage shows, and one rule cannot let the two disagree.
- Each of the three states takes the [mark](./folio-viewer.md#compositions) of the
  publication state with the same meaning and tone: Live the check of ready,
  Starting the clock of publishing, and Paused the dash of none. The pill
  shows the state's word beside its mark, because only a ready publication's
  mark stands for its word. Decision: the three states reuse the marks of the
  publication states, rather than three new glyphs, so each glyph keeps one
  meaning in the pill.
- At the address of one of the branch's publications, the stage shows that
  publication, so the pill says that publication's state.
- While the link of a `running` sandbox is offline, the pill says Starting in
  place of Live, and the stage keeps what it shows, the live screens or a
  publication, until the link is back or the sandbox is lost. Reason: the
  link of a running sandbox comes back within about 90 seconds after a
  deploy or a resume, and Starting already means "until serve is ready". A
  switch to the newest publication would flash at each reconnect.
- Paused shows the short SHA of the publication on the stage. Starting and
  Live show no short SHA, because the live screens that they announce have
  no commit of their own.
- While the stage shows the live screens, its tag row adds Live after the
  screen's change status.
- While the link of a `running` sandbox is offline, the stage's tag row drops
  Live, also while the stage keeps the live screens. Reason: Live says that
  the screens follow the sandbox, and they do not while the link is offline.
- While the stage shows the live screens, the app reads serve's
  [build state](../mokly-serve-build-state.md) through the live transport,
  once when the screens show, every 10 seconds while the tab is visible, and
  when the tab shows again, one read at a time (call 2826). The reads stop
  when the live screens stop.
  While the newest rebuild failed and no rebuild waits or runs, the tag row
  says "Build failed" in place of Live, and the pill keeps Live. Reason:
  serve still serves the last good screens, so the pill stays true, and the
  tag row tells the reader that the screens miss the newest edit (call 2771).
- A 404 from a serve without the route, a failed read, and a state that the
  app cannot read, such as another format version, keep Live, also after a
  read that said "Build failed". Reason: the tag names a failure only while
  the newest read reports one (call 2827).
- "Build failed" takes the frame of Live in the failure tone, the danger ink
  on its soft tint, with no glyph, as the change status beside it has none
  (call 2810).
- The tag is its words alone, with no control, no tooltip and none of serve's
  errors. Decision: the words alone, rather than the errors of the build state
  behind the tag, because the reader acts through the agent, whose
  Mokly MCP server (`docs/protocol/cloud/agent-sessions-sandbox-tools.md#the-mokly-mcp-server`)
  reads the same errors, and the errors are a developer's detail that
  [Product copy](./product-copy.md#voice) keeps out of primary copy
  (call 2811).
- While the pill says Starting and the stage shows the start branch's
  screens, as while the first sandbox of a branch starts, the stage dims
  them under the note "Screens of {start branch} until the live screens
  start". The note takes no pointer, so the reader still pans and picks the
  dimmed screens. Once serve is ready, the stage shows the live screens.
- When a paused or lost sandbox resumes or starts again, the stage keeps
  that publication until serve is ready, and then shows the live screens.
