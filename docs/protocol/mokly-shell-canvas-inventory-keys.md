# Canvas Keyboard Shortcuts Inventory

This continues the [Canvas design inventory](./mokly-shell-canvas-inventory.md).
It lists the Keyboard shortcuts folder of the `design/canvas` family, which
depicts the [key sheet](./mokly-shell-key-sheet.md) and the key hints. The
columns of the [Canvas inventory](./mokly-shell-canvas-inventory.md#inventory)
and its [family rules](./mokly-shell-canvas-inventory.md#family-rules) apply
to every entry here. In the Phone sheet column, Key sheet means the key sheet
as a bottom sheet.

## Inventory

| Entry                                  | Folder                       | State                                                    | Tab    | Phone sheet |
| -------------------------------------- | ---------------------------- | -------------------------------------------------------- | ------ | ----------- |
| `design/canvas/keys/sheet`             | Keyboard shortcuts           | The key sheet over the overview, Single-key shortcuts on | Browse | Key sheet   |
| `design/canvas/keys/sheet/off`         | Keyboard shortcuts (variant) | The same sheet with the switch off: single keys dim      | Browse | Key sheet   |
| `design/canvas/keys/hints`             | Keyboard shortcuts           | The overview with Zoom in hovered: its tooltip names `+` | Browse | None        |
| `design/canvas/keys/hints/zoom-out`    | Keyboard shortcuts (variant) | Zoom out hovered                                         | Browse | None        |
| `design/canvas/keys/hints/actual-size` | Keyboard shortcuts (variant) | The zoom level hovered: Zoom to 100%                     | Browse | None        |
| `design/canvas/keys/hints/fit`         | Keyboard shortcuts (variant) | Fit hovered                                              | Browse | None        |
| `design/canvas/keys/hints/button`      | Keyboard shortcuts (variant) | The Keyboard shortcuts button hovered                    | Browse | None        |
| `design/canvas/keys/hints/browse`      | Keyboard shortcuts (variant) | The Browse tab hovered                                   | Browse | None        |
| `design/canvas/keys/hints/inspect`     | Keyboard shortcuts (variant) | The Inspect tab hovered                                  | Browse | None        |
| `design/canvas/keys/hints/changes`     | Keyboard shortcuts (variant) | The Changes tab hovered                                  | Browse | None        |

## Keyboard Shortcuts

- The key sheet stands over the overview, `design/canvas/overview`, which
  takes no input while the sheet is open. The sheet lists the keys of a
  standalone shell, Appearance included, in two columns, and a phone draws
  it as a bottom sheet with one column. Its Close opens the overview.
- The sheet's Single-key shortcuts switch is a native checkbox that toggles
  in place. With the switch off, each single-character key dims, and the
  keys with ⌘ or Ctrl, Escape, Enter, F6 and Space stay on.
- A hint state draws the pointer on one control and that control's key
  tooltip. A phone shows no tooltip, so the mobile render of a hint state
  draws the overview alone.
- Each artboard draws the keys of an Apple platform, as its top bar's `⌘K`
  does.
- The Keyboard shortcuts button of the overview, and of each hint state,
  opens `design/canvas/keys/sheet`. Their zoom controls and tabs open what
  they open from the overview.

## Related Docs

- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Shell key sheet](./mokly-shell-key-sheet.md)
- [Canvas viewer parts of the design library](./mokly-design-component-library-canvas.md)
- [Product mockups: viewer](./cloud/product-mockups-viewer.md)
