# Element References

Status: No host follows a reference into a later build yet. The [cloud element comments step item](../../plans/follow-ups/cloud-element-comments-alignment-step.md) adds that step to Mokly Cloud's server. An absent instance key still makes `highlightInstances` and `scrollToInstance` reject without the `missing-instance` code, until [the instance rejections item](../../plans/follow-ups/instance-call-rejections-lack-missing-instance.md) gives them the code.

An element reference is what a host keeps of a chosen element, such as the
element of a comment. This page defines the reference, the alignment that
follows a reference into a later build, and the results of the alignment. The
[element map](./mokly-element-map.md) gives the rows that the alignment reads.

## Element Reference

```ts
interface ElementRef {
  screenPath: string;
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  documentKey: string;
  element: number;
}
```

An `ElementRef` has the scope fields of an
[`InstanceRef`](./mokly-instances.md#identity-and-scope): the entry path, the
flow step when present, the viewport, and the colour scheme. It adds the
`documentKey` of the view in the catalogue index, and the element number in
the map of that document key.

The viewer accepts an `ElementRef` only on a mounted Current frame whose scope
matches the reference, as an instance marker's scope matches, and whose
document key equals the reference's. Otherwise a marker reports `unavailable`,
and a highlight or a scroll rejects with `missing-instance`, as for an absent
instance key. The viewer never moves a reference to another document key, and
it runs no alignment. Decision: the document key belongs to the reference, so
that a host cannot name an element of another build by mistake, and the key
names the map of the reference's build.

## Following A Reference

A host that keeps a reference across builds aligns the map of the
reference's build with the map of the later build. It then passes the later
element number to the viewer in a new reference.

Decision: an alignment of two maps, which gives certain answers first and
marks its guesses, because common edits, such as an inserted row or a class
change elsewhere in the region, then keep a certain answer. These were
rejected:

- the same document only, because any style or text edit detaches the
  reference;
- a key from the owner and the tag path, because an insert among identical
  rows moves the reference to a neighbour with no sign;
- one digest for each map or each region, because one added element detaches
  every reference of the view or the region;
- best matching from a stored description, because two siblings that swap
  their text resolve on the wrong sibling;
- a unique identity only, because most elements have no unique identity in
  their owner region;
- a match in the viewer only, because a server could not check it.

A host cannot follow a reference in these cases:

- The host has no map of the reference's build.
- The later build has no view for the reference's [scope](#element-reference).
- The later build has that view, but the view has no map, for example because
  it passes a [map limit](./mokly-element-map.md#element-numbers).

In each case, the host shows that it cannot follow the reference, as for a
pair with an [invalid map](#implementation).

Decision: a later build without the view gives the same state as a later build
without the map. The result `missing` for a view that is gone was rejected,
because a moved screen also leaves no view at its old path, and the
[read model](./mokly-moves.md#result) does not always name the move.

## Alignment

The alignment reads two maps of one view, the earlier and the later. It uses
each map's [region table](./mokly-element-map.md#format) and the
[text digest](./mokly-element-map-checksum.md) of each row, and it
works region by region:

1. It pairs the regions of the two maps by kind and key. Among the regions with
   the same kind and key, it pairs them in their order in the region table,
   which is tree start order under the
   [usage records contract](./mokly-component-usage-records.md#ownership-and-ordering):
   the first with the first, the second with the second, and so on. The
   elements outside every region form one more region, the entry's own, which
   always pairs.
2. Inside each pair of regions, it anchors runs of equal rows first. Two rows
   are equal when their tag, namespace, `id`, `class`, and text digest are
   equal. A source location does not count, so a line shift changes no row.
   When edits prevent either side of a gap from fitting in order within the
   other, a run can anchor if it occurs once and has the same length on both
   sides. The alignment chooses chains of these runs that keep their order on
   both sides. It first maximizes the number of rows without an identity pair.
   Among chains with the same count, it maximizes the total number of rows.
   Only runs shared by every best chain anchor. Identity pairs use the rules
   for unique `id`, text, and rows without own text below.
3. It reserves available pairs with a non-empty `id` unique in both regions.
   It then reserves available pairs with a unique text identity, followed by
   available pairs under the rule for rows without own text. It accepts one
   changed row between two anchors when neither row has a reservation that
   points elsewhere. Both rows need the same namespace. If the tags differ,
   the pair needs a unique `id` reservation, the same non-empty own text
   digest, or a common anchored child. To count, that child must be the anchor
   immediately after the pair on both sides. Class gives no evidence of
   continuity across a tag change.
4. It uses the reservations for the remaining rows. A text identity requires
   the same tag, namespace, and digest of non-empty own text. Two rows without
   own text can pair when their `id` and class agree and their tag and namespace
   occur once among all rows without own text in each region. The count
   includes anchored rows.
5. Last, it scores the remaining candidates of each row. It accepts the best
   candidate only when its score reaches the minimum and leads the next score
   by at least the lead. If several rows qualify for the same later element,
   the strongest claim must lead all the other claims by at least the lead.
   When no claim has that lead, all the rows that made those claims stay
   `changed`.

Each later element serves at most one earlier element. The weights, the
minimum, and the lead are integers, so every platform gives the same answer.
They come from a test corpus of map pairs, and they start from the thresholds
of [region pairing](./mokly-comparison-region-pairing.md#counterpart-algorithm).

### Work Budget

One alignment call has a budget of 536,870,912 work units. Every step of the
alignment, such as a visit of a row, a comparison of two rows, or a score,
charges units to the budget. Each byte of `strings` and of the region keys of
each map costs one unit. The bytes of a string count once for each map,
however many rows use the string. The count depends only on the two maps, so
every platform counts the same. When the work of a call would pass the budget,
the alignment stops, and no element gets a result.

Decision: a work budget that every stage charges, so that one bound covers the
work of every stage. A time limit was rejected, because it gives different
answers on hosts of different speed. A lower map limit was rejected, because
element selection needs the maps of large views. A row limit for the alignment
alone was rejected, because it refuses references in large screens. The budget
sits far above the work of the largest pair of the example catalogue, and above
the work of each measured pair of two maps of 1,000,000 rows with one edit.

One lookup, the two map reads and the alignment call that follow one
reference, also has a memory budget of 1,073,741,824 bytes (1 GiB). The budget
counts space for both input buffers at the file limit, the scratch space of the
reads, the checked records of both maps, the tables of their checks, and the
tables of the alignment, its result included. The reads and the alignment
reserve the bytes of each table before they allocate it. The counted memory of
one lookup stays within the budget at all times, its result included while the
alignment builds it. Each slot and each allocation has a fixed cost in bytes,
so every platform counts the same. When a reservation would pass the budget,
the lookup stops, and no element gets a result.

Decision: one memory budget for each lookup, because the memory of a lookup
follows the number of entries, not the file size, and one bound covers every
table, also a table that later code adds. Compact record buffers alone were
rejected, because they lower the memory of each map but bound no shape. A
worker with a memory limit was rejected, because its limit counts the real
memory of one platform, so hosts would accept different maps. A host sized
above the worst case was rejected, because it bounds no new shape. The budget
sits above the counted memory of each measured pair of two maps of 1,000,000
rows with one edit, the largest of which counts 999,375,392 bytes. It refuses
a map of one-byte strings and a map of dense region keys, both within the file
limit.

## Results

A lookup within its memory budget, whose alignment call stays within its
[work budget](#work-budget), gives each element of the earlier map exactly one
result:

- `present`: a row of an anchored run. The result names the later element.
- `present-changed`: a single changed row between anchors with the required
  evidence of continuity. The result names the later element.
- `moved`: a pair by a unique `id`, a unique text identity, or the rule for
  rows without own text. The result names the later element.
- `matched`: the scored guess. The result names the later element and gives
  its integer score, and a host shows it as a guess.
- `changed`: no later element, while the owner region has a pair.
- `missing`: no later element, because the owner region has no pair.

A lookup past its memory budget, or whose alignment call passes its work
budget, gives one result for the whole lookup, `too-large`. The host then shows that it cannot follow the
reference, as for a pair with a map that breaks a rule.

## Implementation

The crate `mokly-element-match` is the one implementation of the alignment.
Of the Mokly crates, it depends only on `mokly-model`, so a host links it
without the render core, and no Mokly command runs it. A host runs it where it
can read both maps, such as Mokly Cloud's server. Serve and the static build
show no host markers, so they need no alignment. Decision: one implementation
in a crate of its own, so that every host gives the same answer and a server
can check a reference.

A host reads both maps with the map reader that the alignment crate gives.
The alignment reads only maps that this reader checked. The reader checks
every [rule of a valid map](./mokly-element-map-validity.md#rules) except the
comparison of the region table with the view's
[usage records](./mokly-component-usage-records.md). Only the viewer can make
that comparison. When the reader rejects a map of the pair, the host follows
no reference across that pair. It shows that it cannot follow the reference.

## Related Docs

- [Element map](./mokly-element-map.md)
- [Element map validity](./mokly-element-map-validity.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Component instance identity](./mokly-instances.md)
- [Comparison region pairing](./mokly-comparison-region-pairing.md)
