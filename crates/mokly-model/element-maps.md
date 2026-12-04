# mokly-model element maps

This page is part of the [`mokly-model` README](./README.md). It holds the
element map guidance of the crate. The first section covers the checked map
reader and its checks. The second section covers the memory budget of one
element reference lookup. The [Key Code](#key-code) list names the entry
points of these parts.

## Checked reader

`element_map::read(bytes, &mut budget)` checks the map's byte limit and its
UTF-8 encoding, with no byte order mark, before it parses the JSON. It checks
the format number before it decodes the records. It returns
`ReadError::Version` for another version. The
[map checks](../../docs/protocol/mokly-element-map-validity.md)
accept each portable spelling of an integer, such as `1.0`. They reject a
repeated field of the format and a lone surrogate in a named string or key.
They require each parent to be an open ancestor in element order. The root
region is at index 0 and has a null key. Instance and slot regions require
lowercase 64-hex keys. A row whose parent has an owner region needs one at the
same or a higher index. The reader also checks repository-relative source
paths, and it checks the place of each region that holds no element against
the rows.
A map that passes these checks gives a `CheckedElementMap`. Use its `as_map`
method to borrow the records.

The map reader tests read the shared corpus in
[`packages/viewer/tests/fixtures/element-maps/`](../../packages/viewer/tests/fixtures/element-maps/README.md).

## Lookup memory budget

Each read charges a `LookupBudget`, the memory budget of one element reference
lookup: two map reads and one alignment of `mokly-element-match`.
`LookupBudget::new()`, or `LookupBudget::default()`, starts with space for two
input buffers at the file limit. `LOOKUP_MEMORY_BUDGET` caps the lookup at
1,073,741,824 bytes (1 GiB). The
[element references contract](../../docs/protocol/mokly-element-references.md#work-budget)
states the budget and its limit result.

The read decodes through serde seeds. It reserves the decoder scratch, the
strings, the regions, the rows, and the validation tables before it allocates
them. It returns `ReadError::TooLarge` when a reservation would pass the
budget. Each slot and allocation has a fixed byte cost, so the count is the
same on every platform. A reservation is released when its storage is freed,
and a checked map keeps its reservations until it is dropped.
`CheckedElementMap` stays `Send` and `Sync`, and `LookupBudget` is `Send`. A
read of one map on its own, such as in a test, uses a fresh budget.

The memory module `element_map_memory` is public for `mokly-element-match`
and hidden from the documentation. Its budgeted tables, `BudgetVec`,
`BudgetHashMap`, `BudgetTree`, and `TreePool`, reserve their bytes before they
allocate. Other callers use only `LookupBudget` and `LOOKUP_MEMORY_BUDGET`,
which `element_map` exports.

## Key Code

- [`src/element_map.rs`](./src/element_map.rs) defines `ElementMapV1`,
  `CheckedElementMap`, the checked reader, and the shared FNV-1a hash functions.
- [`src/element_map_decode.rs`](./src/element_map_decode.rs) provides
  `check_version`, which reads `schemaVersion` through the private `Version`
  record, and `decode`, which decodes the owned tables of the map.
- [`src/element_map_seed.rs`](./src/element_map_seed.rs) defines the serde
  seeds that reserve the strings, the regions, and the rows before they
  allocate them.
- [`src/element_map_wire.rs`](./src/element_map_wire.rs) provides
  `deserialize_integer` and the other visitors for portable numbers and fixed
  tuples.
- [`src/element_map_validation.rs`](./src/element_map_validation.rs) checks
  map rules that the wire types cannot express.
- [`src/element_map_encoding.rs`](./src/element_map_encoding.rs) implements
  `ElementMapV1::encode_canonical` with a byte limit.
- [`src/element_map_memory/mod.rs`](./src/element_map_memory/mod.rs) defines
  `LookupBudget`, `LOOKUP_MEMORY_BUDGET`, and the leases of the reservations.
  [`vector.rs`](./src/element_map_memory/vector.rs) and
  [`tables.rs`](./src/element_map_memory/tables.rs) define the budgeted tables.
