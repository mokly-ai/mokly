# Shell Key Sheet

Status: Partly implemented. The key sheet, its button, its switch and the key hints act. The keyboard shortcuts change (branch `calummoore/key-commands-shortcuts-anal`) builds the Project group and the key hints of host tabs in its Milestone 8.

This continues the [shell keys](./mokly-shell-keys.md). It fixes the key
sheet, which lists the keys of the shell, the Keyboard shortcuts button that
opens it, and the key hints of the controls. The
[design mockups](./mokly-shell-canvas-inventory-keys.md) depict them.

## Key Sheet

The key sheet is a modal dialog named `Keyboard shortcuts`. `?`, Ctrl+Shift+?
and the [Keyboard shortcuts button](#keyboard-shortcuts-button) open it.

- Its head holds the title `Keyboard shortcuts` and Close. The switch
  `Single-key shortcuts` of the [off switch](./mokly-shell-keys.md#off-switch)
  follows on its own row.
- The groups follow in this order: General, Canvas, Frames, Panel, Catalogue,
  Changes, and Project. Each group has its heading and one row for each
  command, in the order of the [key table](./mokly-shell-keys.md#key-table).
  A row holds the command's label and its keys as key caps. A command with
  two keys shows both, such as ⌘K and `/` for Search.
- At or above the shell's 900px
  [layout breakpoint](./mokly-shell-device-chrome.md#compact-layout), the
  sheet stands in the centre of the window over a scrim and lists the
  groups in two columns. Decision: the sheet is a modal dialog of the
  browser, which gives it the focus trap and Escape of the platform, so it
  stands in the centre of the window also when an embedded viewer is
  smaller than the window. Below it, the sheet is a bottom sheet with one column.
- The sheet lists only the keys of the current shell. The Appearance row
  shows only in a standalone shell. The Project group shows only while the
  host gives [host keys](./mokly-viewer-api-host-keys.md), with one row for
  each, in the host's order, with the host's label.
- While the switch is off, each single-character key of the sheet dims. Its
  row stays. The browser keeps the switch, so a reader sets it once from any
  entry, and Ctrl+Shift+? opens the sheet everywhere, also while the switch is
  off and where the Keyboard shortcuts button does not show.
- Escape and Close close the sheet, and focus returns to the element that had
  it before the sheet opened. While the sheet is open, focus stays in it, and
  no other key of the shell acts.

## Key Caps

A key cap shows one key of a [key name](./mokly-shell-keys.md#key-names).

- On Apple's platforms, the caps show ⌘ for `Mod`, ⌃ for `Ctrl` and ⇧ for
  `Shift`. On the other platforms, they show Ctrl for `Mod` and `Ctrl`, and
  Shift for `Shift`.
- A letter shows as its capital, such as N. The named keys show as words:
  Esc, Enter, Space and F6. `-` shows as `−`.
- The sheet shows `+` for Zoom in, and not `=` too.

## Keyboard Shortcuts Button

The Keyboard shortcuts button opens the key sheet, so that a reader without
the keys reaches the sheet and its switch.

- It is a button named `Keyboard shortcuts`, with a keyboard glyph. It stands
  at the right of the
  [zoom pill](./mokly-shell-canvas-stage.md#canvas), in the pill's surface,
  so it shows while the zoom pill shows.
- Below the layout breakpoint, the button ends the
  [dock](./mokly-shell-device-chrome.md#compact-layout) on a device whose
  primary pointer is fine, such as a computer with a narrow window. A device
  whose primary pointer is coarse, such as a phone, leaves it out.
- It names `?` in `aria-keyshortcuts` and in its
  [key hint](#key-hints).

Decision: the button stands beside the zoom pill, not in the top bar,
because a host fills the top bar's slots, and most keys act on the canvas.

## Key Hints

Decision by Cal on 2026-12-20: a control that has a key names it in a key
tooltip, which shows the control's name and its key cap on hover and on
keyboard focus. Native `title` tooltips were rejected, because they draw no
key cap and never show on keyboard focus. No key in the tooltip was rejected
too.

- The key tooltip shows above or below its control. It shows while a fine
  pointer hovers the control and while the control has keyboard focus. A
  device without hover shows it only on keyboard focus.
- It shows the control's name, then the caps of the control's first key.
- Assistive technology skips the tooltip. The control names all its keys in
  `aria-keyshortcuts` instead, in the form of that attribute, such as `b`,
  `Shift+N` and `Shift+0`.
- These controls have key hints: the Browse, Inspect and Changes tabs; Zoom
  out, the zoom level, Zoom in and Fit of the zoom pill; the Keyboard
  shortcuts button; the Mobile and Desktop toggles and the Highlight
  components switch of the Frames filter; the All and Changes filter of the
  catalogue; Scroll together; Refresh; Previous change and Next change; and
  each host tab that a [host key](./mokly-viewer-api-host-keys.md) names in
  its `tab`.
- The search field keeps its own
  [key hint](./mokly-shell-design-top-bar.md#search-keys), and the compare
  mode tiles show their digits.

## Related Docs

- [Shell keys](./mokly-shell-keys.md)
- [Shell key commands](./mokly-shell-key-commands.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Canvas keyboard shortcuts inventory](./mokly-shell-canvas-inventory-keys.md)
- [Canvas viewer parts of the design library](./mokly-design-component-library-canvas.md)
