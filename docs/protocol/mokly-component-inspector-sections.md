# Component Inspector Sections

This continues the [component inspector design](./mokly-component-inspector-design.md)
with the rules of Used by, at the end of the Browse tab, and of the Props tab
of Inspect's Selection.

## Used By

Used by is the last part of the Browse tab. On a component, it lists the
screens and the components that use it, and it shows an explicit empty state
when nothing does. On a screen, it lists the use cases that hold the screen,
which the index gives, so it waits for no detail. A screen in no use case has
no Used by. When a component's change affects screens or components, a second
list, Affected screens and components, follows with a head and a count of its
own, and independent screen Changes membership is preserved.

The head of each list holds the count of its rows, and an empty list has no
count there. Each row is one link over its whole width: the glyph of the
consumer's kind, its title, and, at the right edge, the count of its instances,
such as `3×`, or `nested · 5×` when the consumer holds the component only
through another component. A screen reader hears the whole words, such as
`Nested use, 5 instances`. A use case's row has no count. A removed consumer's
title ends with `· Removed`. A list shows its first five rows. When it has
more, `Show all 10` below it, with the count of the list, shows them all, and
`Show fewer` returns to the first five.

While the [route details](./mokly-component-explorer.md#catalogue-and-component-pages)
of a component load, after they failed, and while the catalogue has not been
checked, the section keeps its head without a count and says so in one line.

- Decision by Cal on 2026-12-22: Used by stands at the end of the Browse tab,
  not in a folded Usage section of Inspect, because it says what the entry is
  part of, and Inspect is about the selection.
- Decision by Cal on 2026-12-22: the use cases of a screen are rows of this
  section, not chips in the Details rows of the head, so one place answers
  what uses the entry.
- Decision by Cal on 2026-12-22: a compact row with the kind's glyph and the
  instance count, and the first five rows with Show all. Rows with a second
  line of counts, and a list that always shows every row, were rejected. The
  count of views leaves the row.

## Props Tab

Props is the second icon tab of the
[Selection](./mokly-component-inspector-design.md#selection) section. It shows
the props of the selected item, and Serve edits them where a control exists:

- For a selected frame, Props holds the
  [controls](./mokly-component-controls-design.md) of the entry that the frame
  shows. On a screen, that is the screen or its shown saved variant, and an
  edit updates each frame that the canvas shows. On a variant set, that is the
  variant of the selected frame, and an edit updates the frames of that variant.
  The Variants list of the Browse tab also chooses that frame. Decision: Props
  on a variant set edits one frame's variant, not the whole set, because each
  frame renders its own saved props.
- For a selected instance, Props holds the same form for that one component on
  the page, under the [instance edits contract](./mokly-component-instance-edits.md).
  Where Serve cannot edit them, Props lists the props and the slots that the
  instance's owner supplies, each value as code, read-only.
- For a selected element, Props is off, because an element has no props.

On the page of a removed variant, Props shows the saved props of that variant,
read-only.

The edits stay while the reader opens Detail or shows the Browse tab. On a
screen, they stay also while the reader selects another item, and the edits of
several components add up. On a variant set, they go when the selection leaves
the frames of the edited variant. The
[component controls](./mokly-component-controls.md#scope-and-user-behaviour)
say when an edit goes.

- Decision by Cal on 2026-12-23: Props is an icon tab beside Detail, not a
  folded section below Selection, because it belongs to the selected item.
- Decision: an element keeps its Props tab, dimmed and off, not a strip with
  one tab, so that no tab moves from one selection to the next.
