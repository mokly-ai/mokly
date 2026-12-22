# Component Inspector Sections

Status: Inspect does not show the [Props section](#props-section) for now, so no reader can edit props. The Props section item (`plans/follow-ups/show-props-section-in-inspect.md`) shows it again.

This continues the [component inspector design](./mokly-component-inspector-design.md)
with the rules of two sections: Used by, at the end of the Browse tab, and
Props, which Inspect does not show for now.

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

## Props Section

Inspect shows no Props section. Decision by Cal on 2026-12-22: the section
leaves Inspect for now, and Selection takes its place. It comes back, so its
form, its states, its mockups and its render route stay. Until then no control
in the viewer edits props.

The rules of the section hold when it shows. It is a folded section below
Selection: a native disclosure whose head names the section and its field
count. It holds the entry's own props, and on an editable entry they are the
[controls](./mokly-component-controls-design.md).

Props on a variant set edits one saved variant: the variant of the selected
frame, or of the frame that holds the selected instance. Variants, in the
Browse tab, chooses that frame. While nothing is selected, Props asks the
reader to choose a variant. Decision: Props on a variant set edits one frame's
variant, not the whole set, because each frame renders its own saved props.
