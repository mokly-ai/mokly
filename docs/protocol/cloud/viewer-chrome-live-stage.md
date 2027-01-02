# Viewer Chrome: Live Stage

This is the live stage sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage): what
the stage and the publication pill show on an agent branch, on a reference
that shows a [view sandbox](./view-sandboxes.md), on
[stored screens that a prop edit makes live](#live-screens-over-stored-screens),
and while [the newest commit](#the-newest-commit) gets ready.

## The Stage And The Pill

- The stage shows the live screens of an agent branch while its sandbox starts
  or runs, its link is online and Serve is ready. The
  [session host](./catalogue-session-host.md) serves the live screens.
- The stage confirms the screen cookie before it mounts the live viewer. The
  app's [host transport](./viewer-host.md#live-screens) carries the live reads.
- When the branch opens without live screens, or live screens stop for a
  reason other than an offline link, the stage uses the branch row's
  [ready target](./viewer-read-model.md#ready-target), then its start branch
  row's ready target. An upload from a different reference can be the target.
  Publication history does not supply a fallback.
- If neither branch has a ready publication, use the agent branch's
  [Viewer builds order](./viewer-builds.md#references-without-a-ready-publication).
  So a queued or running build of the agent branch shows its build card only
  while the stage shows no live screens and neither branch has a ready
  publication. When the build publishes, the stage resolves again at the
  same branch address.
- While the tab is visible, read the agent branch every 60 seconds when the
  notice socket is down or live screens are absent, and also until the viewer
  has installed them, during an access check and behind its failed card.
  Resolve the publication
  candidates when live screens are absent. If a poll, notice, or resync
  finds a newer publication, keep the current publication and selection
  and offer **View latest**. On an agent branch, **View latest** resolves
  the stage again at the branch address and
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
- When the [session host](./catalogue-session-host.md#answers) answers an
  access check with 503, the app starts one new check when a later read says
  that the link is online. Another check without **Try again** needs a read
  that says that the link is offline, and then its return. An online read that
  came while the refused check ran does not count as the return. It starts a
  check too, but only one before the return. No other refusal starts a new
  check. The same rule holds for a view sandbox, also over stored screens.
  [Viewer host](./viewer-host.md#live-screens) gives the display of a failed
  check.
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
  chooses it. The app starts or resumes it with the address's commit, or the
  resolved reference's observed head when the address has no commit. Only
  when neither is known does the viewer start with null. A reader with no
  credential of a public project starts it too.
- While the sandbox starts, the stage shows the card "Opening live screens"
  over the [setup steps](./viewer-chrome-cloud.md#setup-steps) of its start,
  with the current step from the read.
- When the sandbox runs, its link is online and serve is ready, the stage
  confirms the screen cookie of the view sandbox's session host and shows the
  live screens, with no tag, as the [tag row](#tag-row) says. The pill names
  the reference and the short SHA of the installed screens: the pinned
  commit, or the checked-out head for a start without a pin. If that head is
  still unknown, the pill names no SHA.
- While the sandbox is paused, the app resumes it through the start route.
  The stage shows the start's card until serve is ready again.
- A refused resume shows the card of its refusal, as a refused start does.
  The card stays until **Try again**, or until a read says that the sandbox
  starts or runs. Until then, the app does not call the start route again.
- When the sandbox is `lost` after a start, the stage shows "The live screens
  couldn’t start" with **Try again**, which calls the start route again.
- A start refused with `agent-minutes-spent` shows "Live screens resume on
  {date}" with the minutes used, and an owner's **Upgrade to Team**. A start
  refused for repository access, and a project whose repository is not
  connected, show "Mokly can’t reach this repository" with "Check the GitHub
  installation, then try again." and **Try again**. The app does not call the
  start route for a project whose repository is not connected.
- While the stage shows the view sandbox, the app reports a reader once a
  minute from a visible tab, also while a new commit prepares. It reads the view sandbox as
  [Live notices](./view-sandboxes.md#live-notices) says.
- While the stage shows an opening, failed, minutes or repository card, a
  ready publication of the card's exact commit replaces the card. The card
  uses the pinned commit, or the checked-out head of a sandbox without a pin.
  Once the stage shows live screens, it stays
  live until the reader opens another commit or loads the page again. A build
  that publishes moves nobody from live screens to stored screens, because the
  two show the same commit and a change would drop the reader's prop edits.
  The next open of the address shows the publication.

## Live Screens Over Stored Screens

- On the stored screens of a commit, the first prop edit starts the view
  sandbox of the reference pinned to that commit, through the start route.
  The app never starts it when the page opens. The address stays. Every
  project reader can do it; the Agent tab stays with members. Decision: the
  first prop edit starts live screens, with no separate press, and a pinned
  commit, so that a push never changes the screens under the edit.
- A reader who can have no view sandbox gets read-only props, with no start:
  in a deployment without `branchSandboxes`, on a pull request from a fork or
  a closed one, and in a project whose `repositoryConnected` or
  `publishingAllowed` is false.
- While the sandbox starts, the stored screens stay in view, clear and not
  dimmed. The package shows "Updating preview…" at the top of the canvas,
  where it puts each edit whose render waits, and the bar's
  [cloud](./viewer-chrome-cloud.md) starts. Later edits wait too.
- When the sandbox is `running` after its install and serve is ready, the
  stage shows the live screens of the same commit in place, in the same viewer, as
  [Viewer host](./viewer-host.md#one-viewer-for-each-address) says, and the
  waiting edits render.
- A start that fails or ends `lost` keeps the stored screens. Props keeps the
  edits and says "Editing could not start." with Try again, which calls the
  start route again. A start refused with `agent-minutes-spent` makes Props
  show the saved props, read-only, with "Live screens resume on {date}".
  A resume that is refused while the live screens start does the same.
- A ready answer does not show the live screens yet: the access check and the
  install of the viewer follow it. A sandbox that pauses before that install
  resumes without a press.
- While the live screens show, they stay while serve starts again or the
  link is offline. When serve stops or the sandbox stops running, the stage
  shows the stored screens of that commit again, keeps the prop edits, and
  Props offers Try again. The app then starts the sandbox again only after
  that press. When a read finds serve ready again, the live screens show.
- Decision: the live screens wait for `running` and a ready Serve. The
  sandbox can run before [Connect selects the CLI after the install](../mokly-connect.md#serve).
  Until that selection ends, Connect reports `starting`. On an older
  template that does not replace Serve after the install, its first `ready`
  is final.

## The Newest Commit

- At an alias or a project address, when the head of the reference, its
  `headSha`, has no ready publication and an earlier commit has one, the stage
  shows that [ready target](./viewer-read-model.md#ready-target) at once, and
  the pill names its short SHA. An agent branch follows
  [The Stage And The Pill](#the-stage-and-the-pill) instead.
- In a visible tab, the app asks for the newest commit of the shown reference
  as the page opens, and then every 60 seconds. At a project address, it asks
  about the branch that the address
  [shows on open](./viewer-address-state.md#entry-and-resolution). When that is
  another branch than the shown one, the bar offers the commit of its ready
  target first, also when the stage shows the same commit, and View latest
  shows that branch. Otherwise the offer follows the head of that branch.
  Over the screens of an agent branch, this poll offers only another branch,
  before a newer publication of the agent branch.
- The ask as the page opens, or as the stage changes its commit or reference,
  offers only a commit that is ready. It shows nothing of another commit and
  starts nothing for it. The next ask does that, 60 seconds later or when the
  tab becomes visible. Decision: a short visit starts no view sandbox.
- A push does not change the live screens of a pinned view sandbox, even after
  a resume. The viewer prepares and offers the new commit instead.
- A visible viewer that finds a head with no ready publication asks the
  [background start route](./view-sandboxes.md#routes) about that exact
  commit. It waits for a build or follows the sandbox record that the route
  returns. Each viewer asks for itself when it finds the head. It keeps
  following a returned sandbox when that sandbox's `open` build begins.
  It reports no reader. A paused sandbox stays paused and its reads wait
  60 seconds between polls.
- Beside the pill, the full bar says "{short SHA} getting ready" with a
  turning glyph, as a polite status. The compact bar has no room, so a small
  note says the same above the dock of a phone and above the canvas controls
  of a narrow window. It stands above the
  [change stepper](../mokly-changes-controls.md#change-stepper) and the pill
  that names the selection, so it covers neither.
- When the head is ready, because its publication is ready or its view
  sandbox has live screens ready after install, the words become View latest.
  A paused record also offers View latest.
- When its build fails, its view sandbox cannot start, or the reader can have
  no view sandbox, the bar and the note say "{short SHA} couldn’t get ready"
  with View latest.
- When the alias's ready target shows the offered commit, View latest
  resolves the alias or project address again, with the selection and
  without its snapshot. At one commit, it opens the alias.
- When a project address then shows another branch or commit than the offer
  named, the screens stay, and the bar offers what the address shows now.
  When that read fails, the screens and the offer stay.
- During an in-place change of commit, the installed screens, pill, comment
  scope and presence place stay on the old commit. The bar or note says
  "{short SHA} getting ready" until the new screens install. An unsent draft,
  a changed comment edit, Go to, Follow or navigation to another screen cancels
  the pending change. The viewer keeps the installed screens and offers View
  latest again. The next press asks before it discards an unsent draft or edit.
  A failed candidate also leaves the installed screens and the offer. These
  rules do not apply to opening live screens of the same commit.
- Otherwise, View latest opens the offered commit's address. This includes
  a ready publication when the alias still points to another commit,
  a head that only its view sandbox gets ready, and a head that couldn’t
  get ready. The commit's stage
  shows the running view sandbox of the head, or the stage that the
  [reference order](./viewer-builds.md#references-without-a-ready-publication)
  chooses, which says why. Decision: the address of the commit, because it
  opens the same pinned sandbox that got the head ready.
- A pinned visit does not move the reader without a press. Decision: show the stored commit
  at once and get the head ready behind it (Cal, 2026-12-23), with the offer
  beside the branch name and in a note on a phone (Cal, 2026-12-24).
