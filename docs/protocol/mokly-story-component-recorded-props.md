# Story Component Recorded Props

Status: Two inputs that a component can tell apart can still give one record, such as a `Date` and its ISO text, `NaN` and its tagged text, or an element and a plain object of the same shape, so an edit between them drops out of Changes. The recorded props kinds item (`plans/follow-ups/story-recorded-props-value-kinds.md`) decides how the record keeps them apart. An object with an accessor field or a non-enumerable field does not record as a digest text yet. Mokly records it one field at a time, so a swap with a plain object of the same enumerable fields can drop out of Changes. The recorded props accessor item (`plans/follow-ups/recorded-props-accessor-objects.md`) decides which record such an object gives.

This page continues the
[story component use contract](./mokly-story-component-uses.md). It defines
the forms in which each story component use records its props, and the type
name of each element in them.

## Value Forms

A use records every prop value without a failure. Its record holds only data
in the [wire form](./mokly-component-props.md#canonical-wire-props), so the
core can read it and check its props digest. Each value records in the first
of these forms that fits it.

- A string, a boolean, a finite number, and `null` record unchanged.
- A function prop stays out of the record. A function inside an object or an
  array records as one fixed text.
- An element records as its canonical form: its
  [type name](#element-type-names), its key, and its props in these forms. So
  each element in its props takes the same form, and its function props stay
  out. This holds also when the stories entry sets
  [`contentSlots`](./mokly-story-component-uses.md#content-without-slots) to
  `false`.
- `undefined` records as a missing key in an object and as `null` in an
  array. So an `undefined` prop records as an absent prop.
- `NaN`, `Infinity`, `-Infinity`, and a bigint record as a tagged text: a
  text that marks the value as not data and names it.
- A `Date` with a valid time records as its ISO text.
- An array, and an object with the shape that the
  [plain data rule](./mokly-component-props.md#plain-data) allows, record each
  member in these forms, unless they contain themselves.
- Every other value records as a text that holds the digest of its canonical
  form, such as a `Map`, a `Set`, another class instance, and a value that
  contains itself. The canonical form holds the constructor name and the own
  enumerable fields in these forms, and the entries of a `Map` or a `Set` in
  their order.

Before a component with implicit slots renders, Mokly reads the props of each
element that is [content](./mokly-story-component-uses.md#content) of
that use. Each getter of these props runs once, and its value goes to the
record and to the render. An error of the getter is the author's own error. It
comes from the use, so a `Suspense` boundary around the use shows its fallback,
and a boundary inside the component does not. An edit of the use applies
after this read. The record and the component each
read a getter of a deeper element, and a getter in the content of a component
without implicit slots.

A prop value whose record would pass the nesting or node bounds of the plain
data rule also records as a digest text, so the record of a use stays inside
them. A value that changes on each render, such as `new Date()`, gives a new
record on each render. The entry that renders the use then shows a change in
each comparison.

Decision: every value records without a failure, because a product use cannot
change its props for Mokly. A failure was rejected, because a screen that
renders in the product would then fail. A warning for each such value was
rejected, because `--strict` would then fail on ordinary props, such as
`items` with an `onClick`. Leaving such values out was rejected, because their
edits would then drop out of Changes.

## Element Type Names

A [Mokly element](./mokly-story-component-uses.md#rendering) gives the type
name of the element in its place. An HTML element gives its tag. A symbol
type, such as React's `Fragment`, gives the name of its symbol, such as
`react.fragment`. A component gives its `displayName`, else its `name`, also
through `memo` and `forwardRef`. An empty `displayName` or `name` counts as
absent, and so does the `name` `default`. When no component of that chain has
a name, the type name is the name of the binding that declares the component,
or a component inside it, in its module. For a default export, the type name
is the repository-relative path of that module. Without such a binding, the
type name is `anonymous`.

Decision: an unnamed component takes the name of its binding, and a default
export the path of its module, so that a swap of two such components changes
the props digest of the use. One fixed name for each of them was rejected,
because such a swap would then drop out of Changes.

## Related Docs

- [Story component uses](./mokly-story-component-uses.md)
- [Story component uses in Changes](./mokly-story-component-changes.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Component prop schema](./mokly-component-props.md)
