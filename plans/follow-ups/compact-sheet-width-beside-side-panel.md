# Compact right sheet stops at a side panel

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the branch
  `calummoore/agents-panel-m36-wider-right-panel-4vfa`, review round 2,
  outside the scope. The finding check of the host tab sheet wording
  measured it.
- **Location:**
  - `docs/protocol/mokly-shell-device-chrome.md:115-119`, section "Compact
    Layout": "A sheet spans the shell's width".
  - `packages/ui/src/embedded-layout/embedded-layout.tsx:210-239`: the
    floating catalogue stands in the shell body, but the right panel stands
    in the main region inside `.mokly-stage-host`, beside the `sidePanel`
    host slot.
  - `packages/ui/src/floating-panel/floating-panel.css:113-119`, the sheet
    rule: `left: 0`, `right: 0`, `width: auto`, against the element that
    holds it.
  - The elements that hold the sheets, each `position: relative`:
    `.mokly-stage-host` at `packages/ui/src/embedded-layout/embedded-layout.css:66-72`
    and `.mbk-main` at `packages/ui/src/shell-layout/shell-layout.css:69-78`
    hold the right panel, and `.mbk[data-canvas-layout] > .mbk-body` at
    `shell-layout.css:90-93` holds the catalogue. The side panel is
    `flex: none` at `embedded-layout.css:106-110`.
  - `packages/viewer/src/shell/right_panel.tsx:86-100`, where the viewer
    mounts the right panel.
  - The test harness: the `slots` option of
    `packages/viewer/tests/browser_entry.tsx:186-197` gives a 240px side
    panel. The compact case of `tests/browser/viewer_host_tab.spec.ts` runs
    without one.
- **Reason:** The layout and the contract sentence were on the branch before
  the change that found them, and that change did not touch the sheet.

- **Terms:**
  - **Compact layout:** the viewer's layout while the window is narrower
    than 56.25rem (900px). The catalogue and the right panel each open as a
    bottom sheet over the canvas.
  - **Stage column:** the element that holds the canvas, the right panel and
    the dock beside a side panel, `.mokly-stage-host` in the code.
  - **Side panel:** `slots.sidePanel` of `@mokly/viewer`, host content
    beside the stage at a width that the host sets. `docs/protocol/mokly-viewer.md:165-167`
    says that the host owns its responsive content.
  - **Right sheet:** the right panel, with Inspect, Changes and a host's tab,
    as a bottom sheet in the compact layout.
- **Background:** The right sheet spans the element that holds it. In an
  embedded viewer with a side panel, that element is the stage column, so
  the sheet stops at the side panel. The catalogue sheet stands outside the
  stage column, so it spans the whole viewer and covers the side panel. Mokly
  Cloud passes no side panel today.
- **Problem:** The contract says that a sheet spans the shell's width, but
  the right sheet does not. A check in headless Chromium with the built
  `@mokly/ui` layout, `EmbeddedLayout` with a 240px `sidePanel`, measured
  the open right sheet at 0 to 360px of a 600px viewer, and 150px wide in a
  390px viewer. The catalogue sheet spanned 600px.
- **Screenshot:** None, because the measurement ran in a scratch page that
  the branch does not keep. The sums above give the widths.
- **Impact if no action:** A host with a side panel gets a right sheet of
  150px on a phone, and the two sheets of one viewer differ in width.
- **Root question:** What width does the compact right sheet have beside a
  host side panel?
- **Options:**
  - **A.** Change the contract: the right sheet spans the stage column, and
    the catalogue sheet spans the shell. Add a browser case with a side
    panel. It keeps the code and writes the difference down, so the two
    sheets of one viewer keep different widths, and a phone keeps a 150px
    right sheet. Effort: Small.
  - **B.** Make the right sheet span the whole viewer, as the contract says
    and as the catalogue sheet does, over the side panel. Move the sheet's
    containing block, or the sheet, out of the stage column only below
    56.25rem, and add a browser case with a side panel. `.mbk-main` also
    holds the desktop right panel, so a move at every width would put the
    desktop panel over the side panel. It brings the code to the contract
    and changes no requirement. Effort: Medium.
  - **C.** Narrow both sheets to the stage column beside a side panel, and
    state it in the contract. It overrides the catalogue sheet's behaviour,
    which the contract states now, and gives a 150px catalogue at 390px.
    Effort: Medium.
- **Left out:**
  - Hide the side panel in the compact layout: it breaks the rule that the
    host owns the side panel's responsive content.
  - A new `sidePanel` setting for the compact layout: on its own it fails
    the goal, because a side panel that stays still needs A, B or C.
- **Wider fix:** None. This is code that disagrees with a protocol page, and
  the `documentation` skill's rule for such drift is already in force.
- **Previous examples:** `plans/follow-ups/shell-breakpoint-source-claims.md`
  records an earlier mismatch between the documented layout widths and the
  rules that use them.
- **Related:**
  - `plans/follow-ups/host-tab-width-can-hide-the-stage.md`: the same rules.
    Its options C and E show the right panel as a sheet in some desktop
    windows, so they meet the same width question.
  - `plans/follow-ups/catalogue-maximum-ignores-right-panel.md`: the same
    rules. Its option B makes the panels sheets when the minimums do not
    fit, and its problem includes a side panel, so it meets this width
    question too.
- **Recommendation:** B. It meets the contract that stands, and both sheets
  of one viewer then match.
- **Action:** fix after merge, apply B, because the layout was there before
  the change that found it.
