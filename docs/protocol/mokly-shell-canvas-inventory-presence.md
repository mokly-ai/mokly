# Canvas Presence Inventory

This continues the [Canvas design inventory](./mokly-shell-canvas-inventory.md).
It lists the Presence folder of the `viewer-design/canvas` family. The columns of the
[Canvas inventory](./mokly-shell-canvas-inventory.md#inventory) and its
[family rules](./mokly-shell-canvas-inventory.md#family-rules) apply to every
entry here.

## Inventory

| Entry                                           | Folder             | State                                                     | Tab     | Phone sheet |
| ----------------------------------------------- | ------------------ | --------------------------------------------------------- | ------- | ----------- |
| `viewer-design/canvas/presence/cursors`         | Presence           | Maya Chen's pointer and selection on Mobile · Light       | Inspect | None        |
| `viewer-design/canvas/presence/cursors/between` | Presence (variant) | Maya Chen's pointer between the two light frames          | Inspect | None        |
| `viewer-design/canvas/presence/many`            | Presence           | Four pointers, two selections of the Toolbar, row readers | Inspect | Catalogue   |

## Presence

The Presence states depict the canvas of a host that shows presence, such as
Mokly Cloud, which passes the viewer the other people who have the catalogue
open. A local Serve has no other people. The host's bar names the people, and
the canvas draws their marks:

- A person's pointer is the cursor in their colour, with their name. It
  keeps its size at every zoom and takes its place from the frame that it
  names. Over the frame, its tip stands at its point in the frame's
  document, at the frame's scale. Beside the frame, its tip stands at a
  point of the frame's edge plus an offset in screen pixels, so it keeps its
  distance from the frame at every zoom, within the limit of
  [remote cursors](./mokly-viewer-presence.md#remote-cursors). A pointer
  near the right panel or the canvas's right edge draws its tag on the left.
- A person's selection is the selection's form for another person: their
  outline 3px outside the element, clear of the reader's own selection, and
  their name in a tag of their colour, which hides with the frames' tags
  below 60%.
- A catalogue row draws the first two avatars of the people who have its
  entry open, and the count of the rest.
- A phone draws the marks on its one frame. A mark of another frame, such as
  a frame of the other scheme, does not show. A touch screen sends no
  pointer, so a person on a phone, such as Noor Haddad, shows on a row but
  has no cursor.
- The stage keeps no mark while the host's live channel reconnects, so a
  reconnect looks like the states without other people.

## Related Docs

- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Viewer presence](./mokly-viewer-presence.md)
- [Depicted design catalogue](./mokly-shell-design-catalogue.md)
- [Product mockups: viewer presence](./cloud/product-mockups-viewer-presence.md)
