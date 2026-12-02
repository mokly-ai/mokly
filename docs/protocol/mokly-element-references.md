# Element References

Status: The viewer takes no `ElementRef` yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds it.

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
element number to the viewer in a new reference. A host without the earlier
map cannot follow a reference.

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

## Alignment

The alignment reads two maps of one view, the earlier and the later. It uses
each map's [region table](./mokly-element-map.md#format) and the
[text digest](./mokly-element-map.md#checksum-and-digest) of each row, and it
works region by region:

1. It pairs the regions of the two maps by kind, key, and placement. The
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
   points elsewhere. Both rows need a known tag and the same known namespace.
   If the tags differ, the pair needs a unique `id` reservation, the same
   non-empty own text digest, or a common anchored child. To count, that child
   must be the anchor immediately after the pair on both sides. Class gives
   no evidence of continuity across a tag change.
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

## Results

Each element of the earlier map gets exactly one result:

- `present`: a row of an anchored run. The result names the later element.
- `present-changed`: a single changed row between anchors with the required
  evidence of continuity. The result names the later element.
- `moved`: a pair by a unique `id`, a unique text identity, or the rule for
  rows without own text. The result names the later element.
- `matched`: the scored guess. The result names the later element and gives
  its integer score, and a host shows it as a guess.
- `changed`: no later element, while the owner region has a pair.
- `missing`: no later element, because the owner region has no pair.

## Implementation

The crate `mokly-element-match` is the one implementation of the alignment.
It depends only on `mokly-model`, so a host links it without the render core,
and no Mokly command runs it. A host runs it where it can read both maps, such
as Mokly Cloud's server. Serve and the static build show no host markers, so
they need no alignment. Decision: one implementation in a crate of its own,
so that every host gives the same answer and a server can check a reference.

## Related Docs

- [Element map](./mokly-element-map.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Component instance identity](./mokly-instances.md)
- [Comparison region pairing](./mokly-comparison-region-pairing.md)
