# Canvas Viewer Parts Of The Design Library

This continues the
[design component library inventory](./mokly-design-component-library.md). It
lists the parts of the Canvas viewer in the design library. The
[Canvas screens](./mokly-shell-canvas-inventory.md) compose them. Each part
implements its own markup and its own stylesheet, apart from the cursor and
the row readers, which render the `@mokly/ui` parts and import their
stylesheets. The selection draws another person's selection in the same way,
with the `@mokly/ui` selection of other readers. The Layers tree, a part of
the Canvas viewer that renders the package tree, is in the
[library inventory](./mokly-design-component-library.md#components-and-saved-examples). The
[design components contract](./mokly-design-components.md) gives the rules
that every library component follows.

## Components And Saved Examples

Each row defines parent `viewer/{group}/{slug}` and its variant entries
under the same rules as the
[library inventory](./mokly-design-component-library.md#components-and-saved-examples).

| Group / slug              | Variant names                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| canvas / canvas-frame     | `desktop-light`, `mobile-dark`, `dimmed`, `component`, `document`, `swipe`, `before`                     |
| canvas / zoom-pill        | `fitted`, `zoomed`, `hover`, `fit`                                                                       |
| canvas / selection        | `action`, `toolbar`, `small`, `frame`, `remote`                                                          |
| canvas / pointer          | `mouse`, `touch`                                                                                         |
| canvas / cursor           | `person`, `flipped`, `agent`                                                                             |
| chrome / row-readers      | `one`, `two`, `overflow`                                                                                 |
| canvas / swipe-divider    | `centred`, `moved`                                                                                       |
| panels / floating-panel   | `catalogue`, `panel`, `sheet`                                                                            |
| panels / panel-tabs       | `default`, `hover`, `document`, `host-tabs`, `host-tabs-narrow`, `host-tabs-sheet`, `host-tabs-overflow` |
| panels / phone-dock       | `browse`, `inspect`, `host`, `keys`, `home`                                                              |
| changes / change-stepper  | `first`, `second`                                                                                        |
| changes / compare-modes   | `current`, `side-by-side`, `swipe`                                                                       |
| changes / changes-section | `screen`, `page`, `page-open`, `use-case`, `host`                                                        |
| inspector / frames-filter | `screen`, `component`, `light-only`, `dark-hidden`                                                       |
| inspector / box-model     | `action`, `toolbar`                                                                                      |
| keys / key-cap            | `letter`, `shift`, `shift-other`, `command`, `control`, `named`                                          |
| keys / key-tooltip        | `zoom-in`, `fit`, `fit-other`, `tab`                                                                     |
| keys / key-sheet          | `apple`, `other`, `off`                                                                                  |
| keys / keys-button        | `pill`, `dock`                                                                                           |

The samples render light only, in the Canvas palette of `@mokly/ui`, as the
root of a Canvas artboard declares it. A static sample runs no script, so each
control links to the Canvas artboard that shows its outcome, and a control
without a destination is a picture of itself. The Frames filter's toggles and
its switch, and the key sheet's switch, are native controls that work in
place. The keyboard parts of the `keys` group draw the
[key sheet](./mokly-shell-key-sheet.md), its button and the key hints. They
take a group of their own, because a group index holds at most five
components. Their key list is the one of the
[key table](./mokly-shell-keys.md#key-table).

## Data, Slots And Controls

1. **Canvas frame:** frame kind `desktop/mobile/component/document`, scheme
   `light/dark`, label, optional entry slug, nominal width and height, zoom,
   optional compare mode `overlay/difference/swipe`, optional Side by side
   version `before/after`, optional variant slug, a selected flag, an optional
   light-only flag, an optional dimmed flag, and a use case's optional step
   number from 1 to 99, screen destination and description. Slots: `children`
   holds the current version, `before` the version before, and `overlay` what
   lies over the frame unclipped, such as a selection. Controls: label,
   scheme, zoom, selected and dimmed.
   The frame draws its
   label and size tag as the
   [canvas frames](./mokly-shell-device-chrome.md#canvas-frames) say, scales
   its document by the zoom, and in Swipe draws the Swipe divider over both
   versions. A step frame leads its label with the step number in a tag,
   draws the label as the link to the step's screen, and draws the
   description below the label. A light-only frame keeps its light view under
   Dark, and its label adds `Light only` after its name, in a lighter weight.
   A dimmed frame draws the frame that is not active, as
   [Dimmed Frames](./mokly-shell-canvas-active-frame.md#dimmed-frames) says.
2. **Zoom pill:** zoom in percent, presentation `pill/fit`, optional Zoom
   out, zoom level, Zoom in and Fit destinations, and an optional hovered
   control `zoom-out/zoom-in/actual-size/fit`. Controls: zoom, presentation
   and the hovered control. The zoom level is the Zoom to 100% control, named
   `Zoom to 100%, now {zoom}%`. Each control names its key in
   `aria-keyshortcuts`, and the hovered one draws its key tooltip. The `fit`
   presentation is Fit alone, as the phone dock holds it.
3. **Selection:** name, width and height, optional padding and border, the
   selected kind `instance/frame/element`, an under-the-pointer flag, an
   optional destination, and another person's name and colour
   `pink/blue/orange/violet/cyan/red/yellow/fuchsia`. Controls: name, width,
   height, padding, border, kind, the under-the-pointer flag, person and
   colour. An instance or an element draws an outline with eight handles, its
   name tag, its size tag, and the redline of its padding where it is large
   enough to read. An element's name tag gives its tag and its first class. A
   frame draws an outline with a handle at each corner and its size. Under the
   pointer, the part draws what the next click selects: a thin outline with no
   handles, no size and no redline, and its name in a soft tag. That tag links
   to the destination, the artboard that shows the click's outcome, or is a
   picture of itself. Another person's selection is the `@mokly/ui` selection
   of other readers with that one person: their outline in their colour 3px
   outside the element, and their name in a tag of their colour over the
   top-right corner, with no handles, size or redline. The marks keep their
   size at every zoom.
4. **Pointer:** kind `mouse/touch`. Control: kind. It draws the reader's
   pointer over a frame, where the state of an artboard depends on it: the
   hand of a mouse with its fingertip on the point, or the ring of a tap on a
   phone. The viewer itself draws no pointer.
5. **Swipe divider:** the divider's position in percent, from 5 to 95.
   Control: position. It draws the line, its grip, and the `Before` and
   `Current` tags.
6. **Floating panel:** side `left/right`, label, sheet flag and optional close
   destination. Slots: `head`, `children` and `foot`. Controls: label, side and
   sheet. The sheet adds a grabber and a close control named `Close` and the
   label in lower case.
7. **Panel tabs:** one to eight tabs, `browse`, `inspect` and a host's tabs
   after them, each with an id, a label and an optional destination, the
   selected tab's id, and an optional size step `wide/narrow/sheet`: the
   floating panel, the panel below the 73.75rem step, or a 390px phone's
   panel sheet. A tab can name its key, and an optional hovered tab's id
   draws that tab's key tooltip. Controls: selected tab and size step.
   The selected tab draws a rule under its label, and every label keeps the
   width of its bold form. Tabs that pass the strip's width scroll sideways,
   an edge past which tabs stand fades out, and the strip opens scrolled to
   show the selected tab whole.
8. **Phone dock:** optional current tab `browse/inspect/host`, a host tab's
   label, optional zoom, the Catalogue, tab and Fit destinations, and an
   optional Keyboard shortcuts button with its destination.
   Slot: `hostIcon`, the host tab's icon. Control: current tab. The tab's
   control draws the tab's glyph and name, or the host tab's icon and label,
   and the glyph of the Browse tab is an open eye. Without a tab the dock
   holds Catalogue alone. Without a zoom it holds no Fit, as while the canvas
   holds no section or a fixed document.
   The Keyboard shortcuts button ends the dock of a narrow window on a computer, and a phone's dock has none.
9. **Change stepper:** the shown change's position and the total of changes,
   from 1 to 999, and optional Previous change and Next change destinations.
   Controls: position and total. It is a raised pill on the canvas, left of
   the zoom pill, or above the dock on a phone. The first change's Previous
   change and the last change's Next change are disabled.
10. **Compare modes:** mode `current/side-by-side/overlay/difference/swipe`,
    the Scroll together state, a destination for each mode, and, in Side by
    side, the compared frame, its destination, and an optional list of the
    frames that its chips name. A frame record has an id, a label and a kind
    `desktop/mobile/component`. Without a list, the chips name a screen's four
    frames by viewport and scheme. A variant set gives its own frames, named
    as their labels name them, such as `Action · Light` and `Default · Light`.
    Controls: mode and Scroll together. The modes are one row of icons, each
    with its name and its key in its tooltip. The compared frame's chip links
    to its destination, and every other chip is a picture of itself. A mode
    other than Current adds the Scroll together switch and Refresh.
11. **Changes section:** no props. Slots: `host`, a host's own content, such
    as a check's result, `modes`, the compare modes, and `details`, the
    comparison details in their fold or a use case's changed steps. It draws
    the heading `Changes` and then the filled slots in that order. The fold
    starts closed and counts the changed files that it lists.
12. **Frames filter:** a viewports flag, the Mobile, Desktop, Light and Dark
    toggles, a light-only flag, a single flag, the Highlight components state,
    and an optional unavailable reason
    `empty/unavailable/loading/failed/comparison/removed` in the shell's own
    words. Controls: the four toggles and highlight. A set without viewports
    has no viewport toggles, and a light-only screen disables Dark. With the
    single flag, as in a use case, each pair of toggles is a pair of native
    radio buttons, so the filter chooses one viewport and one scheme.
13. **Box model:** the padding of each side and the content width and height.
    Controls: each side, the content width and the content height. It is one
    image whose name gives the same numbers in words.
14. **Cursor:** another person's name and colour, an agent flag and a flag
    that puts the tag on the left. Controls: name, colour, agent and the tag's
    side. It draws the arrow in the person's colour and the name in a tag of
    their colour below the arrow's tail, which an agent's tag ends with the
    Agent badge. The tip is the part's origin, and the part keeps its size at
    every zoom.
15. **Row readers:** the people who have a row's entry open, each with a name
    and a colour, and the number of avatars from 1 to 4, two by default.
    Control: avatars. It draws the first avatars, each the initials of the
    name, and the count of the rest, at the end of a catalogue row.
16. **Keyboard shortcuts button:** presentation `pill/dock`, an optional
    destination, and a hover flag. Controls: presentation and hover. It
    draws the button named `Keyboard shortcuts` with its keyboard glyph:
    beside the zoom pill in the pill's surface, or as a 44px control of the
    dock. Under the hover, it draws its key tooltip with `?`.
17. **Key sheet:** platform `apple/other`, the Single-key shortcuts state, and
    an optional close destination. Controls: platform and the switch state.
    It draws the modal sheet: its head with `Keyboard shortcuts` and Close,
    the switch on its own row, and every key of a standalone shell by group,
    in two columns, or one on a narrow sheet. With the switch off, each
    single-character key dims.
18. **Key cap:** one key as a list of its modifiers and its key, and platform
    `apple/other`. Control: platform. It draws a cap for each key, with `⌘`,
    `⌃` and `⇧` on Apple's platforms and the words Ctrl and Shift on the
    others. A single-character key carries the mark that the key sheet dims.
19. **Key tooltip:** a control's label, its key, platform `apple/other`, and
    side `above/below`. Controls: label, platform and side. It draws the
    label and the key cap on the ink fill, above or below the control, and
    assistive technology skips it.

## Related Docs

- [Design component library inventory](./mokly-design-component-library.md)
- [Design components contract](./mokly-design-components.md)
- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Shell key sheet](./mokly-shell-key-sheet.md)
