# Canvas active frame

Status: Active. On branch `calummoore/zoom-issue-mockup-interaction-uuoa`, no
pull request yet. The pull request that completes the work deletes this plan,
as the `plans` skill says.

The canvas of the Browse shell shows each view in a canvas frame, an iframe.
Today the wheel over a frame scrolls that frame's document and never pans the
canvas. The frame probe forwards only ⌘ or Ctrl with the wheel and a pinch, so
a reader who scrolls over the canvas stops as soon as the pointer reaches a
frame. This change adds an active frame. Only the active frame takes the plain
wheel as its own scroll. Over every other frame the plain wheel pans the
canvas, as it does over the empty canvas. Clicks, hover and keys reach every
frame as they do today, so one click on an element of an inactive frame
activates the frame and also clicks the element. A selected or active frame
keeps today's behaviour: the plain wheel scrolls its document, and ⌘ or Ctrl
with the wheel and a pinch zoom the canvas.

The change does not cover touch swipes in the wide layout, the frame drag, or
a visible mark for an active frame.

Contract owners:

- [Canvas stage](../docs/protocol/mokly-shell-canvas-stage.md#pan-zoom-and-fit).
- [Frame canvas input](../docs/protocol/mokly-frame-canvas-input.md).
- [Frame probe wire](../docs/protocol/mokly-frame-probe-wire.md).
- [Viewer frame adapter](../docs/protocol/mokly-frame-adapter.md).
- [Format versions](../docs/protocol/mokly-format-versions.md).
- [Shell canvas frames and compact layout](../docs/protocol/mokly-shell-device-chrome.md#compact-layout).
- The [frame package README](../packages/frame/README.md), the
  [probe README](../packages/frame/src/probe/README.md) and the
  [shell README](../packages/viewer/src/shell/README.md).

Replaced ways:

- Frame probe wire version 4 → version 5. Consumers: the probe schema, the
  post-message adapter, the earlier-probe handshake, the frame package tests,
  the browser frame adapter fixtures, the upgrade guide, the format versions
  table, and the cloud contract fixtures. Moved in Milestone 2. The adapter
  keeps a version 4 session for pages that the released Mokly built, by
  decision 4.

## Decisions

### 1. How unselected frames give the wheel to the canvas

Decision (2026-12-01, user, option B): the probe forwards the plain wheel to
the canvas while its frame is not active, and cancels the scroll. This needs
frame probe wire version 5.

Rejected: option A, a clear cover over each inactive frame. It needs no wire
change, but the page does not get the click and inactive frames show no hover.
Rejected: an extension of version 4 without a bump, because both peers reject
unknown fields and event names.

### 2. Which frame can scroll, in each tab

Decision (2026-12-01, user, option C): a separate active frame in both tabs.
A click on a frame makes it active. A click on the empty canvas, Escape, or a
click on another frame ends it. In Inspect, selecting an instance or a frame
also activates that frame. In Changes, the panes of one comparison frame,
Before and Current, are active together.

Rejected: option A, only the frame that holds the selection scrolls, because
Changes selects nothing and its frames could then never scroll. Rejected:
option B, today's behaviour in Changes, because the two tabs would then feel
different.

### 3. The compact layout

Decision (2026-12-01, user, option B): the one frame of the compact layout is
always active. Rejected: option A, a tap before each scroll, because the one
frame fills the screen there.

### 4. Pages built with wire version 4

Decision (2026-12-01, user, option D): a version 5 adapter also runs a
version 4 session, without `canvas-scroll` and `canvas-press`. A page that
Mokly 0.22.0 or 0.23.0 built works as today: its frames always scroll. The
viewer still rejects a version 3 page with `version`. The decision of
2026-11-27 rejected version 3 sessions because they lose measurement and
canvas input. A version 4 session loses only the plain-wheel pan.

Rejected: option B, reject version 4 pages as version 3 pages are rejected,
because every page that the released Mokly built would then show the
outdated note. Left out: option E, a `subscribe` reply that lists the names
that the probe accepts, so that a later event needs no bump. It is the wider
fix, but no later event is planned.

### 5. The probe size budget

Open. Found while building Milestone 2 on 2026-12-01. The built probe is
12,580 bytes, minified and uncompressed. The budget is 12,288 bytes. The probe
of `origin/main` was 12,251 bytes. The scroll forwarding and the press report
add about 330 bytes after the agent compacted the new wheel code.

- **Root question:** How does the probe keep a size budget with the scroll
  forwarding and the press report in it?
- **A.** Raise the budget to 13 KiB, 13,312 bytes, in
  `mokly-frame-probe.md` and its two tests. Effort: Small.
- **B.** Cut about 300 bytes of the existing probe code, without a change of
  behaviour. The probe is already minified with a string pool, so the cut
  needs a search for code to remove or merge. Effort: Medium.
- **C.** Drop `canvas-press` and activate on a visible or pointer
  `canvas-focus`, which the probe already reports. This brings back the
  defects that design call 6B fixed. Effort: Medium.
- **Recommendation:** A. The probe stays a small fraction of a page, and B
  only buys back a few hundred bytes at a real risk to the probe.

## Design

- The probe gets the new subscription name `canvas-scroll`. While the
  subscription names it, the probe cancels each wheel without ⌘ or Ctrl and
  reports `canvas-scroll` with `deltaX`, `deltaY` and `deltaMode`. It batches
  and limits the reports as it does for `canvas-wheel`. With Shift held and no
  horizontal delta, it reports the vertical delta as horizontal, as the
  canvas's own wheel does. The canvas pans by the negated deltas.
- `FrameMount.canvasScroll` gives the initial choice of a mount, and the
  optional `MountedFrame.canvasScroll(forward)` changes it. Both adapters add
  or remove `canvas-scroll` in the subscription. `listenForCanvasInput` takes
  the same choice for the documents that the viewer reads without an adapter,
  the previous versions and the comparison panes.
- Design call (2026-12-01, agent, options check option 4B): while it forwards
  `canvas-scroll`, the probe also stops the wheel's propagation, so the
  page's own wheel code does not run while the canvas pans. An inactive frame
  then ignores the wheel as the user asked.
- Design call (2026-12-01, agent, options check option 6B): a frame becomes
  active on a press in its document. The probe reports the new event
  `canvas-press` from a capturing `pointerdown`, and `listenForCanvasInput`
  hears it in the same way. A `canvas-focus` with `visible: true`, a move by
  Tab, also activates the frame. Rejected: activation on any `canvas-focus`,
  because a page that cancels `mousedown` keeps focus away, and a document
  that already holds focus sends no new report. A blur does not end the
  active frame, so a reader can edit Props in the right panel and then scroll
  the same frame.
- Design call (2026-12-01, agent, options check option 7B): the canvas stage
  holds the active frame as one key. The caller of `useCanvasFrameInput`
  passes a stable key: the frame identity for a live frame, and the
  comparison frame for both panes of Side by side, so Before and Current
  activate together. Rejected: one id for each hook, because Side by side
  calls the hook once for each pane. Rejected for now: the active frame in
  the shell store, because only the canvas reads it.
- Design call (2026-12-01, agent): the viewer does not move focus when the
  active frame ends, because a press activates a frame again without a new
  focus.
- Design call (2026-12-01, agent): an Escape that ends Highlight components
  or a pick keeps the active frame, as it keeps the selection. A change
  between the compact and the wide layout ends the active frame.
- Design call (2026-12-01, agent): a step frame of a use case now forwards its
  canvas input too, so its wheel, pinch and zoom keys act on the canvas and it
  takes part in the active frame. Before, a step frame forwarded nothing,
  which the stage contract did not intend, since a use case pans and zooms as
  a screen's section does.
- Design call (2026-12-01, agent): one batch queue holds the zoom wheel and
  the scroll, so the probe sends at most one of the two per animation frame.
  It keeps the probe smaller, and the canvas input contract allows it.
- Design call (2026-12-01, agent): no mockup and no visual mark. The scope
  excludes a mark. The reader sees the active frame because it scrolls.
- Design call (2026-12-01, agent): a touch swipe over an inactive frame in the
  wide layout keeps scrolling its document. The probe forwards wheel events
  only, the wide layout on a touch screen is rare, and the compact layout is
  always active.

## Milestone 1: Documentation and protocol

Depends on: none

State the active frame, the plain-wheel rule, wire version 5 and the adapter
choice in the protocol docs.

- [x] `mokly-shell-canvas-stage.md`: replace the rule that the wheel over a
      frame scrolls its document with the active frame rules, and record the
      decisions in force.
- [x] `mokly-shell-device-chrome.md`: the one frame of the compact layout is
      always active.
- [x] `mokly-frame-canvas-input.md`: the `canvas-scroll` and `canvas-press`
      subscriptions and reports.
- [x] `mokly-frame-probe-wire.md`: the wire version 5 section, its handshake
      with version 3 and version 4 probes, and the subscription limit.
- [x] `mokly-frame-adapter.md`: `FrameMount.canvasScroll` and
      `MountedFrame.canvasScroll`.
- [x] `mokly-format-versions.md` and `docs/guides/start/upgrade.md`: wire
      version 5.

## Milestone 2: Frame wire version 5 and scroll forwarding

Depends on: 1

The frame package speaks wire version 5 and can forward the plain wheel. The
viewer does not ask for it yet, so the product keeps today's behaviour.

- [x] Add `canvas-scroll` to the event names, the frame event type, the wire
      schema and its version, and raise the subscription limit. Split
      `probe/schema.ts` before it passes 300 lines.
- [x] Forward the plain wheel in `probe/canvas_input.ts` while subscribed,
      and report `canvas-press` from a capturing `pointerdown`.
- [x] Send the earlier handshakes after each load. Reject the mount with
      `version` for a version 3 probe. Handle a version 4 probe as decision 4
      says.
- [x] Add `FrameMount.canvasScroll` and `MountedFrame.canvasScroll` to both
      adapters, and the choice to `listenForCanvasInput`.
- [x] Tests: the schema, the forwarded and batched scroll, the subscription
      change in both adapters, and a version 4 answer.
- [x] Move the browser frame adapter fixtures to version 5, and regenerate
      the cloud contract fixtures with `cargo xtask mokly-fixtures`.
- [x] Update the frame package README and the probe README.
- [ ] Keep the built probe within its size budget, as decision 5 says. It is
      12,580 bytes, over the 12,288-byte budget of
      `docs/protocol/mokly-frame-probe.md`.

## Milestone 3: The active frame in the viewer

Tags: ui

Depends on: 2

- [x] Add `panBy` to the `@mokly/ui` canvas stage handle.
- [x] Route `canvas-scroll` to a pan in `shell/canvas_input.ts`.
- [x] Hold the active frame id in `CanvasEntryStage`, and end it on a click on
      the empty canvas and on Escape. In the compact layout every frame is
      active.
- [x] `useCanvasFrameInput`: take a stable key, activate on `canvas-press`
      and on a visible `canvas-focus`, take the frame's selection, and return
      whether its frames forward the scroll.
- [x] `comparison_layer_listeners.ts`: a cancelled wheel does not claim the
      scroll owner of Scroll together.
- [x] Pass the choice to the live frames, the reading and step frames, the
      removed frames and the comparison panes.
- [x] Tests: the hook, the route, and a browser spec where the wheel over an
      inactive frame pans the canvas, a click activates the frame and clicks
      the element, and the wheel then scrolls the document.
- [x] Update the shell README.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`. The
      viewer, browser, cloud-typecheck and cloud-fixtures suites ran. The
      Rust tests of the repository suite need more disk than the workspace
      computer has, and no remote verification token is set, so CI runs
      them. The viewer suite fails only on the probe budget of decision 5.
- [x] Smoke-test the canvas in `npm run dev` and save a screenshot under
      `.context/canvas-active-frame/`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
