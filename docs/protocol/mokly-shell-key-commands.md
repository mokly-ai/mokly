# Shell Key Commands

This continues the [shell keys](./mokly-shell-keys.md). It gives the rule of
each command of the [key table](./mokly-shell-keys.md#key-table). Each rule
applies after the [scope](./mokly-shell-keys.md#scope), the
[key matching](./mokly-shell-keys.md#key-matching), the
[text-field rule](./mokly-shell-keys.md#text-fields) and the
[off switch](./mokly-shell-keys.md#off-switch). A command whose rule does not
hold runs nothing, and its key keeps its default action.

## General

- **Search:** ⌘K, Ctrl+K and `/` focus the search field or call the host under
  the [search key rules](./mokly-shell-design-search.md#search-keys).
- **Keyboard shortcuts:** `?` and Ctrl+Shift+? open the
  [key sheet](./mokly-shell-key-sheet.md#key-sheet).
- **Next pane and Previous pane:** F6 moves focus into the next of three
  regions: the catalogue, the canvas, and the right panel, in that order, and
  from the right panel back to the catalogue. Shift+F6 moves focus the other
  way. A region that does not show is skipped, such as the right panel while
  no entry is selected, or a closed sheet of the
  [compact layout](./mokly-shell-device-chrome.md#compact-layout). While
  focus is outside the three regions, such as in the top bar, F6 moves focus
  into the first region that shows, and Shift+F6 into the last. Decision: F6,
  because it is the key that browsers and desktop systems use to move between
  panes.
- **Appearance:** `t` steps the standalone shell's
  [Appearance](./mokly-viewer-appearance-standalone.md) from Auto to Light, to
  Dark, and back to Auto, as the Appearance control does. An embedded viewer
  has no Appearance key, because its host sets its theme.

## Canvas

The zoom and pan keys act on a canvas that holds a section that can move.

- **Zoom in, Zoom out, Zoom to 100% and Fit:** `+` or `=`, `-`, Shift+0 and
  Shift+1 act under the [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit).
  The zoom level is a button that zooms to 100%, and its name, such as
  `Zoom to 100%, now 64%`, names the current zoom. Decision by Cal on
  2026-12-20: the zoom level is the Zoom to 100% control. A separate 100%
  button was rejected, because it widens the pill. No visible control for
  100% was rejected too. The [Keyboard shortcuts button](./mokly-shell-key-sheet.md#keyboard-shortcuts-button)
  stands at the right of the pill.
- **Zoom to selection:** Shift+2 zooms to the selection: the selected frame, or in Inspect the
  selected instance or element. It chooses the largest zoom, within the
  canvas's zoom limits, at which the selection fits the stage, and it centres
  the selection. Without a selection that the canvas draws, Shift+2 does
  nothing.
- **Hold and drag to pan:** while the reader holds Space, a drag on the canvas pans it, also over a
  frame. Space pans only while the pointer is over the canvas, and while
  focus is neither in a text field nor in a canvas frame, whose page keeps
  its Space, such as to scroll its own document. Space then cancels its
  default action, so the page does not scroll. While Space is held, a click
  on the canvas selects nothing and clears nothing. The pan ends when the
  reader releases Space or the window loses focus, also while the pointer's
  button stays down: a press that began while Space was held then moves
  nothing more. The pan covers the frames and stays under the zoom pill.
- **Select parent or deselect:** Escape acts under the
  [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab), after
  it ends Highlight components or a host pick.
- **Select first child:** in Inspect, Enter selects the first child of the
  selected frame, instance or element: the first row below the selection's
  row in the [Layers tree](./mokly-viewer-layers.md). The selection then
  follows the rules of a selection from that row. Without a selection, or on
  a selection without a child, Enter selects nothing.

## Frames

These keys act while the canvas holds a section, in every tab. The
[Frames filter](./mokly-shell-canvas-stage.md#frames-filter) gives the
toggles and their rules.

- **Mobile frames and Desktop frames:** `m` and `d` act as a press on the
  Mobile and the Desktop toggle of the filter. They act only while the filter
  offers that toggle and it is enabled. So they do nothing on a component's
  variant set, which has no viewport toggles, and the last shown toggle of an
  axis stays on.
- **Light and dark:** `l` steps through the scheme states that the filter
  offers, in this order: Light and Dark, Light only, Dark only, and back. A
  component's variant set offers the three states too. A use case, whose
  filter chooses one scheme, steps between Light only and Dark only. While the
  entry has no dark view, `l` does nothing.
- **Highlight components:** on the Browse tab, `h` turns the Highlight
  components switch on or off, while the switch is enabled.

## Panel

- **Browse and Inspect:** `b` and `i` make that tab of the
  [right panel](./mokly-component-inspector-design.md#right-panel) current, as
  the reader's choice of the tab in the strip does. They act only while the
  right panel shows and offers that tab. So a controlled host receives the
  tab through `onPanelTabChange`, under the
  [host tab rules](./mokly-viewer-api.md#host-tab). In the compact layout,
  the key also opens the panel's sheet on that tab.

If a tab change hides a focused control in the panel body, focus moves to
the selected tab. When the panel's sheet opens and hides a focused dock
control, focus moves to the selected tab too.

## Catalogue

- **Next entry and Previous entry:** `n` opens the next entry of the
  catalogue tree, and Shift+N the previous one, in every tab. The
  order is the order of the tree, under its All or Changes filter, its search
  and its tags. The steps skip folders. With no entry selected, `n` opens the
  first entry and Shift+N the last. At the last entry, `n` does nothing, and
  at the first entry, Shift+N does nothing.
- **All or Changes:** `g` switches the tree's filter between All and
  Changes, as its control does. It acts only while the catalogue offers the
  Changes filter.

Decision by Cal on 2026-12-24: the Changes key switches the filter, and `n` and Shift+N
always step the rows of the tree. The steps of the [change
stepper](./mokly-changes-controls.md#change-stepper) have no keys.

## Changes

These keys act while the Browse tab is selected and its [Changes
section](./mokly-changes-controls.md#changes-section) holds the control of the
command. In the compact layout they also act while the panel's sheet is closed,
so the reader compares on the whole canvas.

- **Compare modes:** `1` to `5` select a compare mode.
- **Scroll together:** `s` turns the Scroll together switch on or off, in a
  mode other than Current.
- **Refresh comparison:** `r` acts as the Refresh control.

## Project

- **Host keys:** each [host key](./mokly-viewer-api-host-keys.md) runs the
  host's own callback.

## Related Docs

- [Shell keys](./mokly-shell-keys.md)
- [Shell key sheet](./mokly-shell-key-sheet.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Changes screen controls](./mokly-changes-controls.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Layers tree](./mokly-viewer-layers.md)
