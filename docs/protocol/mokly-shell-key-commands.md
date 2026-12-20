# Shell Key Commands

Status: Not implemented yet. The search keys, the zoom keys, Escape and the compare mode keys act today. The keyboard shortcuts change (branch `calummoore/key-commands-shortcuts-anal`) builds the other commands: Next pane, Appearance, the Frames, Panel and Catalogue keys, Select first child, Next change, Scroll together and Refresh in its Milestone 5, Zoom to selection and Space panning in Milestone 6, and the key sheet in Milestone 7.

This continues the [shell keys](./mokly-shell-keys.md). It gives the rule of
each command of the [key table](./mokly-shell-keys.md#key-table). Each rule
applies after the [scope](./mokly-shell-keys.md#scope), the
[key matching](./mokly-shell-keys.md#key-matching), the
[text-field rule](./mokly-shell-keys.md#text-fields) and the
[off switch](./mokly-shell-keys.md#off-switch). A command whose rule does not
hold runs nothing, and its key keeps its default action.

## General

- **Search:** ⌘K, Ctrl+K and `/` move focus to the search field, under the
  [search keys](./mokly-shell-design-top-bar.md#search-keys).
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

- **Zoom in, Zoom out, Zoom to 100% and Fit:** `+` or `=`, `-`, Shift+0 and
  Shift+1 act under the [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit).
- **Zoom to selection:** Shift+2 acts under the
  [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit).
- **Hold and drag to pan:** Space acts under the
  [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit).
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

- **Browse, Inspect and Changes:** `b`, `i` and `c` make that tab of the
  [right panel](./mokly-component-inspector-design.md#right-panel) current, as
  the reader's choice of the tab in the strip does. They act only while the
  right panel shows and offers that tab. So a controlled host receives the
  tab through `onPanelTabChange`, under the
  [host tab rules](./mokly-viewer-api.md#host-tab). In the compact layout,
  the key also opens the panel's sheet on that tab.

## Catalogue

- **Next entry and Previous entry:** on every tab except Changes, `n` opens
  the next entry of the catalogue tree, and Shift+N the previous one. The
  order is the order of the tree, under its All or Changes filter, its search
  and its tags. The steps skip folders. With no entry selected, `n` opens the
  first entry and Shift+N the last. At the last entry, `n` does nothing, and
  at the first entry, Shift+N does nothing.
- **All or Changes:** Shift+C switches the tree's filter between All and
  Changes, as its control does. It acts only while the catalogue offers the
  Changes filter.

## Changes

- **Compare modes:** `1` to `5` select a compare mode under the
  [Changes tab](./mokly-changes-controls.md#changes-tab).
- **Next change and Previous change:** on the Changes tab, `n` and Shift+N
  open the next and the previous change, as the Next change and Previous
  change controls of the change stepper do. They do nothing where the
  control is disabled, and on an entry without a stepper.
- **Scroll together:** `s` turns the Scroll together switch on or off, while
  the switch shows: on the Changes tab, in a mode other than Current.
- **Refresh comparison:** `r` acts as the Refresh control, while that control
  shows.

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
