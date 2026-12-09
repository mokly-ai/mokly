# Element Map Validity

Status: On a 32-bit host, the map reader still rejects integer values above 4,294,967,295, until [the pointer width item](../../plans/follow-ups/map-integers-depend-on-pointer-width.md) reads the whole range.

This page gives the rules of a valid [element map](./mokly-element-map.md).
The viewer checks each map that it [reads](./mokly-element-map.md#reads). A
host checks each map that it aligns under the
[element references contract](./mokly-element-references.md#implementation),
and it follows no reference across a pair with an invalid map.

## Rules

Every reader checks each map under these rules. A map that breaks one rule is
invalid as a whole. One corpus of invalid maps and of maps that the core writes
tests every reader against these rules.

Decision: every reader checks each map of a supported version. Without the
check, an invalid map could loop a walk up its parents, show wrong element
details, give a region a place outside the rows, or give a certain match from
an invalid row. No check, and a tolerant read that shows an invalid value as
no value, were rejected. One rule list and one shared corpus keep the readers
from drifting apart.

### File And JSON

- The file has at most 64 MiB, the
  [regular-file limit](./mokly-export.md#assembly-and-installation). A reader
  checks the size before it parses the JSON.
- The file is UTF-8 without a leading byte order mark. A byte order mark or an
  invalid UTF-8 sequence makes the map invalid. A reader checks the encoding
  before it parses the JSON.
- `schemaVersion` is 1. A reader checks it before any other field, under the
  [version gate](./mokly-format-versions.md#rejection-before-interpretation).
- The map is a JSON object with the fields of the
  [format](./mokly-element-map.md#format), each with its type. Every count,
  index, parent, and position is a non-negative integer. A line and a column
  are integers of at least 1. The tag checksum and each text digest are
  integers from 0 to 4,294,967,295. The namespace is 0, 1, or 2. A region has
  exactly three values, a place exactly two, a row exactly eight, and a source
  exactly three. A reader ignores an object field that the format does not
  name.
- Each field that the format names occurs once in the map object, also when
  one spelling of its key uses an escape. A repeated `schemaVersion` makes the
  map invalid before the version gate. A field that the format does not name
  can repeat, and a reader ignores it.
- A string that the format names, and each key of the map object, holds no
  lone surrogate escape. A reader ignores a lone surrogate inside a value that
  the format does not name.
- A reader reads each JSON number as the nearest IEEE 754 binary64 value, as
  `JSON.parse` does. `schemaVersion` and every integer field of the format
  accept each spelling whose value is an integer from 0 to
  9,007,199,254,740,991, such as `1`, `1.0`, `1e0`, `10e-1`, or `-0`. Any
  other number in such a field makes the map invalid. In `schemaVersion`, any
  number other than an integer 1 is a version failure. The narrower ranges of
  single fields on this page still apply.

Decision: one integer rule for every reader, because `JSON.parse` gives one
value for each spelling of a number. A rule on the original number tokens was
rejected, because the viewer would then need the raw text of each number.

Decision: one result in every reader for a byte order mark, invalid UTF-8, a
repeated field, and a lone surrogate, because readers that read these inputs in
different ways can show element details from a map that a host refuses.
Leaving these inputs to each reader was rejected for that reason.

### Rows

- The map has at most 1,000,000 rows.
- `count` equals the number of rows.
- `tagChecksum` equals the
  [tag checksum](./mokly-element-map-checksum.md) of the rows.
- Every string index of a row is less than the number of strings: the index
  of its tag, its `id`, its `className`, and its source path. Every region
  index is less than the number of regions.
- Every parent number is less than the element number of its row. Each element
  between a parent and its child in number order descends from that parent.
- Each source path follows the path rules of the
  [invocation source](./mokly-instances.md#optional-invocation-source).

### Regions

- A `root` region has a null `key`, and it is at index 0. So a map has at most
  one `root` region. A map can have no `root` region.
- An `instance` or a `slot` region has a key of 64 lowercase hexadecimal
  digits.
- A row whose parent has an owner region has an owner region with the same or
  a higher index. A row whose parent has no owner region can have any owner
  region or none.
- The `parent` of each place is null or less than `count`. Its `position` is
  at most the number of rows whose `parent` equals the place's `parent`. No
  row names a region with a place as its owner.

Decision: every reader checks the key form, the root position, and the owner
order, because a reader that accepts other owner records lets a host report an
unchanged element as missing or changed. A check against the view's usage
records alone was rejected for a host, because a host reads no usage records.

The viewer also checks the region table against the view's
[usage records](./mokly-component-usage-records.md). The table holds one
region for each range `r-n`, at index `n`, with the kind and the key of that
range. Only the viewer checks this rule, because the map reader of a host has
no usage records.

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
