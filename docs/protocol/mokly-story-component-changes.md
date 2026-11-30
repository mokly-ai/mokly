# Story Component Uses In Changes

This page continues the
[component change attribution contract](./mokly-component-changes.md). It
defines how Changes compares a
[story component use](./mokly-story-component-uses.md).

## Inputs Of A Use

A story component use pairs and compares like any other instance, under the
[instance projection](./mokly-component-changes.md#normalization-and-input-ownership).
Its props digest uses the same canonical JSON over its
[recorded props](./mokly-story-component-uses.md#recorded-props), which
leave out its function props. So an edit of a function prop alone changes no
input of the use. Decision: function props stay out, because Mokly never
fingerprints a callback's source or a function's identity.

By default, each element of its
[content](./mokly-story-component-uses.md#content) is a slot, so an edit of
that element stays in the caller's comparison. The recorded props of the use
then also hold the type name, the key, and the data props of each supplied
element. So an edit of the type, the key, or a data prop of a supplied element
changes the props digest of the use.

Neither the core nor a reader validates the props of a use against the prop
schema of its stories entry. The
[`story` field](./mokly-storybook-links.md#the-story-field) of a catalogue
record marks a stories entry. The instances of every other component keep the
schema check. Decision: the schema does not validate a use, because it
describes the stories' args, not every prop of the component. A product use
also cannot change its props for Mokly. Decision: the `story` field is the
only sign of a stories entry, so display and validation read one fact. A
separate sign for validation was rejected, because a record could then carry
one sign without the other.

## Transparent Regions

The instance region of a use is transparent in the consumer's view in two
cases:

- Its stories entry sets
  [`contentSlots`](./mokly-storybook-setup.md#globals-for-views) to `false`.
  Each side uses the value of its own stories entry.
- One of its [implicit slots](./mokly-story-component-uses.md#content) has no
  placement region in the view, such as when the component never renders the
  element of that slot. Each side uses its own usage records.

The output of a transparent region compares as the consumer's own output, and
each instance region inside it keeps its own projection. So each edit that
changes the output changes the consumer, an edit of a function prop or of the
component's render included. The CSS rules still treat the region as an
instance region of its component. Decision: the use keeps its region, because
every instance has a region under the
[instance contract](./mokly-instances.md#ownership-regions).

Only the uses of a stories entry have transparent regions. A
`defineComponent` wrapper whose declared slot never renders keeps its
projection, because the instance contract allows an unrendered supplied slot.

Decision: the second case works together with the supplied elements in the
recorded props (track I decision 10, option D, which combines options B and
C). The transparent region keeps the edits of content that never renders in
its slot. The recorded elements keep the edits of elements that the component
reads. A use whose content renders in its slots keeps its projection. Option B
alone was rejected, because an edit of an element that the component renders
in its slot and also reads stays hidden. Option C alone was rejected, because
an edit of the code of a component inside content that never renders in its
slot stays hidden. Option A, the projection alone, was rejected, because both
kinds of edit then drop out of Changes. Option E, a transparent region for
each use whose supplied element other code reads, was rejected, because Radix
`asChild` reads every prop, so most uses would lose their projection.

## Related Docs

- [Component change attribution](./mokly-component-changes.md)
- [Story component uses](./mokly-story-component-uses.md)
- [Component instance identity](./mokly-instances.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Storybook story setup](./mokly-storybook-setup.md)
