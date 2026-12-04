# Element Map Validity

Status: The viewer checks no maps yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the viewer's map reader.

This page gives the rules of a valid [element map](./mokly-element-map.md).
The viewer checks each map that it [reads](./mokly-element-map.md#reads). A
host checks each map that it aligns under the
[element references contract](./mokly-element-references.md#implementation),
and it follows no reference across a pair with an invalid map.

## Rules

Every reader checks each map under these rules. A map that breaks one rule is
invalid as a whole.

- `schemaVersion` is 1. A reader checks it before any other field, under the
  [version gate](./mokly-format-versions.md#rejection-before-interpretation).
- The file has at most 64 MiB, the
  [regular-file limit](./mokly-export.md#assembly-and-installation). A reader
  checks the size before it parses the JSON.
- The map is a JSON object with the fields of the
  [format](./mokly-element-map.md#format), each with its type. Every count,
  index, parent, and position is a non-negative integer. A line and a column
  are integers of at least 1. The tag checksum and each text digest are
  integers from 0 to 4,294,967,295. The namespace is 0, 1, or 2. A region has
  exactly three values, a place exactly two, a row exactly eight, and a source
  exactly three. A reader ignores an object field that the format does not
  name.
- The map has at most 1,000,000 rows.
- `count` equals the number of rows.
- `tagChecksum` equals the
  [tag checksum](./mokly-element-map.md#checksum-and-digest) of the rows.
- Every string index of a row is less than the number of strings: the index
  of its tag, its `id`, its `className`, and its source path. Every region
  index is less than the number of regions.
- Every parent number is less than the element number of its row. Each element
  between a parent and its child in number order descends from that parent.
- A `root` region has a null `key`. An `instance` or a `slot` region has a
  string `key`. A map has at most one `root` region.
- The `parent` of each place is null or less than `count`. Its `position` is
  at most the number of rows whose `parent` equals the place's `parent`. No
  row names a region with a place as its owner.
- Each source path follows the path rules of the
  [invocation source](./mokly-instances.md#optional-invocation-source).

The viewer also checks the region table against the view's
[usage records](./mokly-component-usage-records.md). The table holds one
region for each range `r-n`, at index `n`, with the kind and the key of that
range. Only the viewer checks this rule, because the map reader of a host has
no usage records. One corpus of invalid maps and of maps that the core writes
tests every reader against these rules.

Decision: every reader checks each map of a supported version. Without the
check, an invalid map could loop a walk up its parents, show wrong element
details, give a region a place outside the rows, or give a certain match from
an invalid row. No check, and a tolerant read that shows an invalid value as
no value, were rejected. One rule list and one shared corpus keep the readers
from drifting apart.

## Writer Rules

These rules apply to the writer only. No reader checks them.

- The map has the canonical form of the
  [format](./mokly-element-map.md#format), with its key order and each string
  once in the order of its first use.
- A region that holds an element only in a region inside it has no place, and
  a region that holds no element has a place. The map records no region
  nesting, so no reader checks this rule.

## Related Docs

- [Element map](./mokly-element-map.md)
- [Element references](./mokly-element-references.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Format versions](./mokly-format-versions.md)
- [Component usage records](./mokly-component-usage-records.md)
