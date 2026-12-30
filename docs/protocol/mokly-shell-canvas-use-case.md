# Shell Canvas Use Case

This continues the [canvas stage contract](./mokly-shell-canvas-stage.md#use-case)
for the section that holds a use case's steps.

- The section holds one block for each step, in step order, in one row from
  left to right, at one zoom. A block holds a canvas frame for each viewport
  and scheme that the Frames filter shows, arranged as a screen's frames are:
  Desktop beside Mobile, and the Light row above the Dark row.
- While the filter shows one viewport and one scheme, each step shows one
  frame, and that [step frame](./mokly-shell-device-chrome.md#canvas-frames)
  names its step.
- While the filter shows more, a step head stands above each block. It holds
  the step's number in a dark tag, the step's title as the link that opens the
  step's screen, and the step's description. Each frame is then named by its
  viewport and scheme, such as `Mobile · Dark`, and its accessible name starts
  with the step, such as `Step 2 Details`. The frames of one block stand closer
  together than the blocks.
- The Frames filter of a use case has the toggles of a
  [screen's filter](./mokly-shell-canvas-stage.md#frames-filter). Each toggle
  turns the frames of its viewport or its scheme on or off in every step, and
  each axis keeps one toggle on. The section counts the shown frames.
- A view loads its page when the filter first shows it, and keeps the page and
  the reader's work in it while the filter turns the view off.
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
  `Light only`. A step whose screen has no dark view shows its Light frame
  once while Light and Dark are both on, and leaves the place of its Dark frame
  empty. While Dark alone is on, the step follows the
  [light-only rule](./mokly-shell-preview-scheme.md#color-scheme).
- Below the layout breakpoint, the
  [compact layout](./mokly-shell-device-chrome.md#compact-layout) shows one
  step frame at a time. While the filter shows several views, the frame picker
  lists each view of each step, Mobile first, such as
  `1 · Welcome · Mobile · Light`, and otherwise each step, such as
  `1 · Welcome`. When the filter turns the picked view off, the picker keeps
  the step and picks its first shown view. That view stays picked while the
  filter shows it.
- A use case offers no compare mode. The comparison of each step stays on the
  step's screen, which the `Changed step:` lines of its [Changes
  section](./mokly-changes-controls.md#changes-section) link.

Decision: a use case opens as one row of steps that pans, zooms and fits
like a screen, not as a column of steps in device frames or in canvas frames
at a fixed zoom, because one frame model then serves every entry kind.

Decision by Calum on 2026-12-30: each step shows every viewport and scheme that
the filter shows, as one block in the arrangement of a screen. One row for each
view across all steps, and steps that run down the page, were rejected. One
frame for each step, whatever the reader selects, was rejected too, because the
reader then compares views one at a time.

## Related Docs

- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
