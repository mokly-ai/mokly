# Shell Canvas Use Case

This continues the [canvas stage contract](./mokly-shell-canvas-stage.md#use-case)
for the section that holds a use case's steps.

- The section holds one canvas frame for each step, in step order, in one row
  from left to right, at one zoom. Each
  [step frame](./mokly-shell-device-chrome.md#canvas-frames) shows its step
  screen's view of the viewport and the scheme that the Frames filter chooses.
- The Frames filter of a use case holds two choices: Mobile or Desktop, and
  Light or Dark. Choosing one turns the other off, so each step shows one
  frame.
- A use case always opens on Desktop and Light at or above the layout
  breakpoint, and on Mobile and Light in the compact layout. A choice in its
  Frames filter applies to that use case alone. A screen keeps its own Frames
  filter, which a use case neither reads nor changes. Decision: a use case
  opens on these fixed choices and keeps its own choice, not on the
  selection's saved viewport and scheme and not with a filter that it shares
  with the screens, because it then always opens the same way and leaves the
  reader's screen filter as they set it.
- The filter also holds the
  [Highlight components](./mokly-component-explorer.md#highlight-components)
  switch, which highlights the outermost components of each shown step frame.
  Its labels only draw, because a use case has no Inspect tab.
- When no step's screen has a dark view, the Dark toggle is disabled and reads
  `Light only`. A step whose screen has no dark view follows the
  [light-only rule](./mokly-shell-preview-scheme.md#color-scheme).
- Below the layout breakpoint, the
  [compact layout](./mokly-shell-device-chrome.md#compact-layout) shows one
  step at a time.
- A use case offers no compare mode. The comparison of each step stays on the
  step's screen, which the `Changed step:` lines of its [Changes
  section](./mokly-changes-controls.md#changes-section) link.

Decision: a use case opens as one row of step frames that pans, zooms and fits
like a screen, not as a column of steps in device frames or in canvas frames
at a fixed zoom, because one frame model then serves every entry kind. Each
step shows one frame, not one for each viewport and scheme, because five steps
would then show twenty frames.

## Related Docs

- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
