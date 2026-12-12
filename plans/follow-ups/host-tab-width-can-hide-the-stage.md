# A wide host tab can hide the stage

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/agents-panel-m36-wider-right-panel-4vfa`, review round 1,
  finding 600.
- **Location:**
  - `packages/viewer/src/shell/host_tab.tsx:110-124`, `hostTabWidth`, which
    gives the layout any finite positive width of the current host tab. The width
    reaches the CSS through `packages/viewer/src/shell/embedded_viewer.tsx:82`,
    which passes it as `panelWidth`, and `canvasLayoutMarks` at
    `packages/ui/src/shell-layout/root-marks.ts:37-50`, which writes
    `--mbk-panel-width` on the viewer root.
  - `packages/ui/src/floating-panel/floating-panel.css:64-67` and
    `:103-105`, the right panel's width, `var(--mbk-panel-width, 312px)`,
    and 28px less below the 73.75rem panel step.
  - `packages/ui/src/shell-layout/shell-layout.css:105-108` and
    `:122-125`, the canvas's end inset.
  - `packages/viewer/src/shell/nav_resize.ts:92-113`, the catalogue's
    maximum width, and `:73-78` with
    `packages/viewer/src/shell/store_actions.ts:100` and `:188`, which clamp
    the shown width to it.
  - `docs/protocol/mokly-viewer-api.md`, section "Host Tab", which states
    the width and that the stage keeps clear of the panel.
  - `docs/protocol/cloud/viewer-chrome-agent.md:65-68`, the decision
    against a panel that collapses the catalogue, and `:69-71`, the 440px
    Agent tab, 412px below 73.75rem, "at every width".
  - `docs/protocol/mokly-shell-design-navigation.md:13-14`, the catalogue's
    bounds, and `docs/protocol/mokly-shell-device-chrome.md`, the compact
    layout's sheets.
- **Reason:** The recommended option makes the Agent tab narrower than Re-triaged on 2026-12-12: its options change only work that is not on `origin/main` yet, or need no user choice, so under Cal's standing rule of 2026-12-08 on unshipped work it is a fix that needs no answer.
  412px in some desktop windows, and the cloud protocol requires 440px, or
  412px below 73.75rem, at every width.

- **Terms:**
  - **Host tab:** a tab that an app that embeds `@mokly/viewer` adds to the
    right panel through `slots.hostTabs`, after Browse, Inspect and Changes.
    Mokly Cloud's Agent tab is one.
  - **Inspect:** the viewer's own first tab of the right panel, 312px wide,
    or 284px below the panel step.
  - **Stage:** the part of the canvas between the floating catalogue and the
    floating right panel. Fit, the viewer's control that sizes the previews
    to the room, places them in it.
  - **Side panel:** `slots.sidePanel`, host content beside the canvas, with
    a width that the host sets. It takes width from the canvas.
  - **Panel step:** the 73.75rem (1180px) media query. Below it, the
    catalogue's default narrows from 252px to 224px, and the right panel
    narrows by 28px. Below 56.25rem (900px), the compact layout shows each
    panel as a sheet over the canvas.
- **Background:**
  - Since 2026-12-04, a host tab's `width` sets the right panel's width
    while the tab is current, and since 2026-12-11 each tab of
    `slots.hostTabs` has its own. The cloud protocol requires the Agent
    tab to pass 440, so it is 440px, and 412px below the panel step. The
    cloud app mounts the Agent tab since commit `fccc9c2ce` of 2026-12-09:
    `packages/app/src/viewer/agent/use-viewer-agent.tsx:229-269` builds it
    with `width: agentTabWidth`, which is 440 (`:46`), and
    `packages/app/src/viewer/bar.tsx:160` passes it in `hostTabs`.
  - Each inset of the stage is its panel's width, an 8px margin and an 8px
    gap. So the stage is the canvas less the catalogue and 16px, and less
    the right panel and 16px.
  - The catalogue's width is the reader's choice, from 192px up to half the
    viewer's width and at most 480px. Its maximum ignores the right panel.
  - Below 900px the panels are sheets, so this problem lives only from 900px
    up to a few hundred pixels above it.
- **Problem:** The viewer accepts any finite positive width and never checks
  the room that it leaves. Three cases:
  - A host with a 240px side panel, as the browser harness at
    `packages/viewer/tests/browser_entry.tsx:190` gives with its `slots`
    option, a 900px window, and the 224px catalogue: the canvas is 660px.
    Inspect leaves 660 − 240 − 300 = 120px of stage. The 412px Agent tab
    leaves 660 − 240 − 428, below zero.
  - Mokly Cloud with its Agent tab, no side panel, a 900px
    window, and a catalogue that the reader widened to its 450px maximum:
    the stage is 900 − 466 − 428 = 6px. The stage falls below 100px when the
    catalogue is wider than the window's width less 544px, which is 356px
    at 900px and 476px at 1020px.
  - A width of 28 or less gives a right panel of no width below the step.
- **Screenshot:** None, because no browser fixture holds a side panel with
  a widened catalogue at 900px. The sums above give the widths.
- **Impact if no action:** While the host tab is current, the reader sees
  little or none of the preview, and Fit cannot bring it back. The preview
  comes back on Inspect, in a wider window, or with a narrower catalogue.
- **Root question:** When the host tab's width, the reader's catalogue width
  and a host side panel leave too little room for a usable stage or tab,
  which width gives way, and how far?
- **Options:**
  - **A.** Use Inspect's width when the host tab's width would leave too
    little room for the stage. In the affected windows, the panel jumps from
    412px to 284px as the window narrows. Update the viewer API and the
    cloud Agent tab requirement. Effort: Medium.
  - **B.** Treat the host tab's width as a preferred width. Shrink the panel
    toward Inspect's width, and no further, so that the stage keeps a
    minimum width. One calculation gives the panel and the end inset the
    same width. Below Inspect's width, the loss is the same as on Inspect,
    which `plans/follow-ups/catalogue-maximum-ignores-right-panel.md`
    records. Update the viewer API with the minimum, and the cloud
    requirement. The project's owner sets the minimum stage width, because
    no protocol page gives one. Effort: Medium.
  - **C.** Show the right panel as a sheet when the host tab and the stage
    cannot share the canvas. The sheet layout then reaches some desktop
    windows. Update the viewer API, `mokly-shell-device-chrome.md`, and the
    cloud requirement. Effort: Large.
  - **D.** The catalogue gives way first, then the panel as in B. While a
    wider right panel shows, the catalogue's shown width is capped so that
    the panel, the margins and a minimum stage fit, down to 192px. The
    reader's chosen width comes back when the panel narrows. In Mokly Cloud,
    a 192px catalogue leaves at least 264px of stage at 900px, so the Agent
    tab keeps 412px. A tab switch then also moves the catalogue, and the
    navigation bounds of `mokly-shell-design-navigation.md` change. It comes
    close to the panel that collapses the catalogue, which the Agent tab's
    decision rejected. Effort: Large.
  - **E.** One layout for the whole canvas: one calculation sizes the
    catalogue, the stage and the right panel for every tab, each with a
    minimum, and the panels become sheets when the minimums do not fit. It
    also fixes the same loss on Inspect. It restructures the floating
    panels and the insets of `@mokly/ui`, and it changes
    `mokly-viewer-api.md`, `mokly-shell-canvas-stage.md`,
    `mokly-shell-device-chrome.md`, `mokly-shell-design-navigation.md` and
    `cloud/viewer-chrome-agent.md`. Effort: Large.
- **Left out:**
  - Change nothing: the preview stays hidden in the windows above, so it
    fails the goal. The owner can bring it back, because the case is rare in
    Mokly Cloud.
  - A fixed upper limit on the width: a side panel still takes the stage.
  - Let the wider panel cover the stage while the stage keeps Inspect's
    room: it breaks the rule that the stage keeps clear of the panel, and it
    covers part of the preview at every width.
  - A drag handle on the right panel: the preview stays hidden until the
    reader drags it.
  - A width that the host adapts with a CSS length or its own media query:
    the host cannot see the reader's catalogue width.
  - Collapse the catalogue while the host tab shows: the Agent tab's
    decision rejected a panel that collapses the catalogue.
- **Wider fix:** B for the host tab. It keeps the stage usable wherever
  Inspect's width would. E also covers Inspect.
- **Previous examples:** None found. The catalogue's bound came with
  commit `b5c9f07dc`, before any panel could change its width.
- **Related:**
  - `plans/follow-ups/nested-viewer-inherits-panel-width.md`: the same
    code. If B makes every viewer root set its own panel width on every tab,
    it also closes that item.
  - `plans/follow-ups/catalogue-maximum-ignores-right-panel.md`: the same
    loss of the stage on Inspect. Option E fixes both, and option D here is
    that item's catalogue bound with the current tab's width.
  - `plans/follow-ups/compact-sheet-width-beside-side-panel.md`: the same
    rules. Options C and E show the right panel as a sheet in some desktop
    windows, so they meet that item's width question.
  - `plans/follow-ups/shell-breakpoint-source-claims.md`: the same code.
    Its option B gives each width of the 73.75rem rules of
    `floating-panel.css` and `shell-layout.css` a named constant, and options
    B and E here rewrite those rules.
  - `docs/protocol/cloud/viewer-chrome-agent.md`, section "The Agent Tab":
    the same goal, a visible stage beside the Agent tab. Its sheet's height
    rule, set on 2026-12-09, expands the phone sheet only while a notice or a
    refusal takes the place of the reader's own composer. Options C and E
    here show the right panel as a sheet in some desktop windows, where that
    rule then applies.
- **Recommendation:** B. It changes only the panel whose tab the reader
  opened, it works for every host down to Inspect's width, and it keeps the
  host's width wherever the room allows.
- **Action:** fix after merge, apply B, because rule 185 makes the choice a design call on work that only this branch holds, and the harm needs the Agent tab, which shows only while `agentLogins` and `branchSandboxes` are on.
  than the cloud protocol's 412px in some windows, and no user decision
  covers that change.
