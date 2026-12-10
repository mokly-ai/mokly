# Canvas Active Frame Dimming

Status: Active. On branch `calummoore/scrollable-screen-indication-zl22`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

A click in a frame of the canvas makes that frame the active frame, and only
the active frame scrolls its page with the wheel. The canvas shows nothing of
that state, so a reader cannot see which frame scrolls. This change dims every
other frame of the canvas while one frame is active. The change keeps every
rule of activation: what makes a frame active, what ends it, and what the
wheel does. It does not cover a hint that teaches the rule before the first
click.

Decision by Cal on 2026-12-10: dim every frame that is not active (option C
of the brainstorm), not a mark on the active frame. The alternatives were:

- A. A dark ring around the active frame.
- B. A `Scrolls` tag in the active frame's label.
- D. A status chip beside the zoom pill that names the active frame.
- E. The ring and a one-time `Click to scroll` hint.
- F. A scroll toggle in the label of every frame.
- G. A neutral scroll track beside each frame, which needs a new probe wire.

The brainstorm recommended A. It noted that C changes the colours of the
frames that the canvas compares, and that in Inspect the other frames stay
dim almost all the time, because a selection makes its frame active. This
replaces the design call of the active frame change of 2026-12-01, "no
mockup and no visual mark", which was an agent's call. The sketches of every
option are under `.context/active-frame-indication/`.

Design calls (agent, 2026-12-10):

- The dimming holds in every tab: Browse, Inspect, and Changes. The active
  frame contract already holds one active frame in every tab (Cal's decision
  of 2026-12-03), so the sign of that state follows the same rule.
- Nothing dims while no frame is active, and nothing dims in the compact
  layout, where every frame is active.
- In Changes, both versions of the active comparison frame stay clear, because
  both are active together.
- The dimming follows the active frame only. A held page of the active frame
  stays clear, and a held page of another frame dims like any other frame.
- A dimmed frame's label dims with it. The entry header and the section
  chrome do not dim.
- The veil lies over the frame's document inside its box. It takes no input,
  so a press on a dimmed frame still reaches its page and makes it active.
  Marks drawn outside the box, such as the selection outline, stay above it.
  The marks that the frame draws over its document, such as the pointer's
  hover outline and the Swipe divider, also stay above it.
- The veil has the canvas colour, the canvas background behind the section,
  at 25% opacity, and a dimmed frame's label takes 50% opacity. At 30% and
  more, a dark frame on the light canvas turns mid grey. At 20%, a light frame
  on the light canvas barely changes.
- Design call of 2026-12-10, which refines the call above: the veil is 40%
  over a dimmed frame whose scheme matches the canvas appearance, and stays
  25% over a frame of the other scheme. A frame of the canvas's own scheme
  lies close to the canvas colour, so 25% barely changed it, and Cal chose
  the dimming so that the active frame shows. At 40% such a frame reads as
  dimmed, and a dark frame on the light canvas still reads as dark. 50% fades
  a light frame's text further and adds little on the dark canvas.
- The veil and the label fade in and out in 150 ms, and switch at once under
  reduced motion.
- Design call of 2026-12-10, from review round 2: the label part of the
  call above no longer holds. The call below that keeps labels clear
  replaces it, so only the veil fades in and out.
- Design call of 2026-12-10, from the review, which replaces "A dimmed
  frame's label dims with it" and the label's 50% opacity above: labels stay
  clear, because a 50% fade gives 2.0:1 text and a 1.7:1 focus ring in Light,
  below the 4.5:1 and 3:1 floors of `docs/protocol/mokly-viewer-appearance.md`,
  and the Light palette leaves no room for a visible fade. Only the veil dims
  a frame, and a use case step's description stays clear with the label.
- Design call of 2026-12-10, from review round 2, which names what the call
  above replaces: it also replaces "The veil and the label fade in and out"
  above and the Milestone 3 call below that a use case step's description
  fades with the label.
- A selection that the Browse tab or Changes keeps without drawing it keeps
  its frame active, and so clear, because a change of tab does not end the
  active frame.
- Design call of 2026-12-10, from the review, which replaces "so a press on
  a dimmed frame still reaches its page and makes it active" above: the
  dimming changes no input, and the protocol links the rules of activation
  and of a page without input instead of a second copy of them. A press on a
  held page that dims reaches nothing and keeps the current frame active, so
  the press promise did not hold for every frame.
- A hover over a dimmed frame changes nothing, because the pointer crosses
  frames all the time while the reader pans.
- Design call of 2026-12-10, from Milestone 3: no frame dims while the
  active frame is hidden, by the Frames filter or as a live frame while the
  canvas compares, and the others dim again when it shows. The frame stays
  active, so the rules of activation do not change. A hidden frame is not a
  frame of the canvas, and with it every shown frame dimmed and none showed
  clear, which contradicts "nothing dims while no frame is active".
- Design call of 2026-12-10, from Milestone 3: a use case step's
  description fades with the label. The mockups hold it inside the label;
  the package draws it on its own line, so it fades with the same rule.
- Design call of 2026-12-10, from review round 2: the call above no longer
  holds. The call above that keeps labels clear replaces it, so a use case
  step's description stays clear.
- Design call of 2026-12-10, from Milestone 3: the veil lies under the
  line of a missing or failed document, as under the overlay, so the line
  and its Try again stay readable.
- Design call of 2026-12-10, from Milestone 3: the styles stay as built
  with Highlight components on. The highlight mask's scrim adds to the
  veil, so a dimmed dark frame turns light grey, but each highlighted part
  and its outline stay readable in every frame, in both appearances. The
  veil also lies inside each cut-out, so a highlighted part of a dimmed
  frame reads a little muted, which matches the rest of that frame.

Contract owners:

- [Shell canvas active frame](../docs/protocol/mokly-shell-canvas-active-frame.md).
- The [Browse guide](../docs/guides/catalogue/browse.md) and the
  [Changes guide](../docs/guides/catalogue/changes.md).
- The [`@mokly/ui` README](../packages/ui/README.md).

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The design mockups under `examples/basic/specs/design` show the dimmed frames
in each tab: a Browse artboard with an active frame, the Inspect artboards
with a selection and more than one frame, and a Changes artboard.

- [x] Add a dimmed state to the shared canvas frame part of the design
      library, with the veil and the dimmed label.
- [x] Show the dimmed frames in a Browse artboard with an active frame.
- [x] Dim the frames other than the selected one in each Inspect artboard
      with a selection and more than one frame.
- [x] Show a Changes artboard with an active comparison frame and dimmed
      other frames.
- [x] Choose the veil opacity so that a dark frame stays readable as dark.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the changed
      pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

The design library's canvas frame part takes `dimmed`, and the design stage
dims every frame but the active one: by default the frame of the drawn
selection, else the frame that the state names. Browse shows it on
`browse/selection`, a selection kept from Inspect, and on `browse/variant`, a
chosen variant. Changes shows it on `changes/overlay`, with Desktop · Light
active. Every Inspect artboard with a selection and more than one frame dims
the other frames through the same default.

The mockups showed one limit of a canvas-coloured veil at one opacity: it
dims a frame of the other scheme much more than a frame of the canvas's own
scheme. The veil is therefore stronger over a frame of the canvas's own
scheme, as the design calls above say.

## Milestone 2: Documentation and protocol

Depends on: 1

The protocol doc states the dimming, with a status line that links
Milestone 3. The guides and the `@mokly/ui` README change in Milestone 3: the
guides describe the released product and carry no status line, and the README
describes the package code, which has no dimmed state until Milestone 3.

- [x] Replace "The canvas draws no mark for the active frame" and its "no
      mark" decision in `docs/protocol/mokly-shell-canvas-active-frame.md`
      with the dimming rule and Cal's decision of 2026-12-10.

## Milestone 3: Dim the frames that are not active

Tags: ui

Depends on: 2

`CanvasFrame` takes a dimmed state, and the viewer sets it on every frame of
the canvas that is not active while one frame is active.

The package build takes one stylesheet per component directory, so the
dimmed styles live in `packages/ui/src/canvas-frame-dimmed/`. The test runs,
the break checks, and the smoke test are under
`.context/canvas-active-frame-dimming/` (`m3-*.log`, `ui/`).

- [x] Add a `dimmed` prop to `CanvasFrame` in `@mokly/ui`. Put its styles in
      a new stylesheet beside `canvas-frame.css`, which is over 300 lines:
      a veil of the canvas background inside `.mbk-canvas-frame-clip` that
      takes no input, at 40% over a frame whose scheme matches the canvas
      appearance and at 25% over a frame of the other scheme, the label at
      50%, and a 150 ms fade that reduced motion turns off. Keep the frame's
      own marks above the veil.
- [x] Add `dimmed(key)` to the canvas active frame context in
      `packages/viewer/src/shell/canvas_active_frame.ts`, and return it from
      `useCanvasFrameInput`. It is false while no frame is active, in the
      compact layout, and for both versions of the active comparison frame.
- [x] Pass `dimmed` to `CanvasFrame` in every container that calls
      `useCanvasFrameInput`.
- [x] Test the package prop, the context rule, and one browser spec: a press
      in a frame dims the others, and Escape clears the dimming.
- [x] Check how a dimmed frame looks with Highlight components on, where
      the highlight mask also darkens the frame. Record the result as a
      design call in this plan, and change the styles if both layers
      together hide the highlight.
- [x] Describe the dimming in the Browse guide and the Changes guide.
- [x] Describe the `dimmed` prop of `CanvasFrame` in the `@mokly/ui` README,
      which lists the frame's props, and the `dimmed(key)` rule in the viewer
      shell README beside `canvas_active_frame.ts`.
- [x] Remove the status line of the protocol doc.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request as the `finish-work` skill says. Its
      description into `main` starts with the
      `Needs an answer before merge` section. It also gives the decisions
      and the design calls of this plan with their dates, a permalink to
      this plan, and the follow-up items that the change adds.
