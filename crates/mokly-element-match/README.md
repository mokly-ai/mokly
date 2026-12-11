# mokly-element-match

Status: No consumer uses this crate. The viewer matches element references in the browser, under the [element references contract](../../docs/protocol/mokly-element-references.md#matching), and [Milestone 5 of the element data plan](../../plans/element-data-from-the-page.md#milestone-5-core-stops-writing-maps) deletes this crate.

`mokly-element-match` aligns the earlier and later element maps of one view.
A host can use it to follow an element reference across builds. The crate
exports the `mokly-model` reader, checked map type, read error, and lookup
budget.

## Responsibilities

- Pair owner regions by kind and key, and repeated regions in table order, including the entry's own rows.
- Return alignment results in earlier element-number order.
- Keep scored guesses distinct from the matches based on anchors and unique identity.
- Keep each alignment within one work budget, and each lookup, two map reads and one alignment, within one memory budget.

## What This Crate Does

A lookup starts with `LookupBudget::new()`, or `LookupBudget::default()`, the
memory budget of one reference lookup.
`read(bytes: &[u8], budget: &mut LookupBudget) -> Result<CheckedElementMap, ReadError>`
checks each map, and returns `ReadError::TooLarge` when the read would pass the
budget.
`align(earlier: &CheckedElementMap, later: &CheckedElementMap, budget: LookupBudget) -> Result<Vec<ElementMatch>, AlignError>`
consumes the budget of both reads. It returns one result per earlier element
when the call fits the work budget and the memory budget. A map read on another
budget gives `AlignError::BudgetMismatch`. A read of one map on its own, such
as in a test, uses a fresh budget.

`align` returns `Present` for a row in an anchored run. When unique equal runs
cross, the alignment prefers ordered chains with the most rows without an
identity pair, then the most rows overall. Runs shared by all best chains anchor.

`PresentChanged` follows a single changed row between anchors when neither
row has a conflicting reservation. Both rows must share a namespace.
A tag change needs a unique id reservation, the same non-empty own text
digest, or an immediate next anchor that is a child of both rows.

The alignment reserves pairs by unique non-empty id first, then unique text
identity, then the rule for rows without own text. A text identity includes
the tag, namespace, and digest of non-empty own text. Rows without own text
pair when their id and class agree and the tag and namespace occur once among
all such rows in each region, including anchored rows.

`Moved` records a reserved pair that remains after the positional step.
`Matched` carries a later element number and an integer score. `Changed`
means that the owner paired and the row has no match. `Missing` means that
the owner has no pair. Each later element can occur in at most one result.

Scored candidates share the tag and namespace. Each evidence value adds
its full weight when it agrees. A parent agrees when its certain match
is the later row's parent.

| Evidence                         | Weight |
| -------------------------------- | -----: |
| Same tag and namespace           |     30 |
| Same nonempty id                 |     25 |
| Same digest of nonempty own text |     20 |
| Same nonempty class value        |     15 |
| Same parent after alignment      |     10 |

The minimum score is 45 of 100. The winner needs a lead of at least 15
over the next candidate when one exists. If several qualifying claims name
the same later element, the strongest claim must lead all the others by at
least the lead. Otherwise all the rows that made those claims stay `Changed`.
These thresholds scale the comparison region pairing thresholds to integers.
The scoring corpus sets the weights. A matching class reaches 45 with a
lead of 15 against a candidate that only shares the tag and namespace.
A matching parent adds 10. This gives 40 when only the tag and namespace
agree and a lead of 10 when both candidates also agree on class.
The duplicate identity cases check the weights for authored ids and text.

The scored stage builds one sorted array of available later row positions
for each subset of the four optional facts. For each tag, namespace, and
fact combination, it uses the first two rows to preserve the best score and
runner-up. Each earlier row needs at most 16 lookups and 32 score evaluations.

One `align` call has a budget of 536,870,912 work units. A unit covers one
step, such as a row visit, an integer comparison, or a candidate score.
The call checks each charge before it does the work. When a charge would
exceed the budget, it returns `AlignError::TooLarge`. The host can then show
that it cannot follow the reference.

One lookup also has a memory budget of `LOOKUP_MEMORY_BUDGET`, 1,073,741,824
bytes (1 GiB). The budget starts with space for two input buffers at the file
limit. Each read reserves its decoder scratch, its strings, regions, and rows,
and its validation tables. The alignment reserves each of its tables, its
result included. Each reservation comes before its allocation. The reservation
of the result ends when `align` returns, and the caller then owns that memory
outside the budget. Each slot and allocation has a fixed byte cost, so the
count is the same on every platform. Past the budget, `read`
returns `ReadError::TooLarge` and `align` returns `AlignError::TooLarge`.
`CheckedElementMap` stays `Send` and `Sync`, and `LookupBudget` is `Send`.

| Stage                   | Work charged                                                                   | Memory reserved                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| String IDs              | One unit per UTF-8 byte of each string and region key, plus 32 per input slot. | The hash table of string IDs and one ID array for the strings and region keys of both maps.                  |
| Regions and row setup   | Region and row visits, pairing lookups, and result and usage slots.            | One reservation for the region keys of each region, the rows of each region, and the result and usage slots. |
| Anchors                 | Gap and run visits, row comparisons, index operations, and chain tree steps.   | The gaps, the runs, and the arrays and tree of the chain.                                                    |
| Identities and position | Row and identity visits, reservation index operations, and anchor windows.     | The trees of the reserved pairs.                                                                             |
| Scoring                 | Row visits, subset entries, index operations, candidate scores, and claims.    | The subset arrays of the candidate index and the tree of claims.                                             |

An ordered index operation costs `1 + floor(log2(max(1, n)))` units for `n` entries.
An insertion allows for one more entry. A sort charges that rate for each
entry. String interning charges for input slots before it reserves space
and for each string's bytes before its lookup. IDs follow first use in
each map's string table and region keys, with the earlier map first. The
count uses input lengths, integer keys, and fixed traversal order. It
stays the same across platforms.

## Quick Start

```rust
use mokly_element_match::{LookupBudget, align, read};

# let earlier_bytes = br#"{"count":1,"regions":[],"rows":[[0,0,null,null,null,null,null,4116459851]],"schemaVersion":1,"strings":["p"],"tagChecksum":3868978380}"#;
# let later_bytes = earlier_bytes;
# let earlier_element = 0;
let mut budget = LookupBudget::new();
let earlier = read(earlier_bytes, &mut budget)?;
let later = read(later_bytes, &mut budget)?;
let matches = align(&earlier, &later, budget)?;
let result = matches.get(earlier_element).copied();
# assert_eq!(result, Some(mokly_element_match::ElementMatch::Present { element: 0 }));
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Development

```sh
cargo build -p mokly-element-match
cargo nextest run -p mokly-element-match
cargo test --doc -p mokly-element-match
```

The test binary `tests/lookup_memory_tests.rs` uses a counting allocator to
check that the real allocations of a lookup stay within the count. A layout
test checks each fixed cost on 64-bit targets.

### Key Code

- `align` checks that both maps belong to its budget, applies each matching step, and returns `ElementMatch` results. [`src/alignment.rs`](./src/alignment.rs)
- `Work::new` takes the `LookupBudget` of the lookup and starts the work meter with the default work budget. Tests can use `Work::with_limit`. The module defines `AlignError`, with `TooLarge` and `BudgetMismatch`. [`src/work.rs`](./src/work.rs)
- `LookupBudget`, `LOOKUP_MEMORY_BUDGET`, and the budgeted tables `BudgetVec`, `BudgetHashMap`, and `BudgetTree` live in the doc-hidden module `element_map_memory` of `mokly-model`. Each table reserves its bytes before it allocates. [`../mokly-model/src/element_map_memory/mod.rs`](../mokly-model/src/element_map_memory/mod.rs)
- One hash map assigns string IDs shared by both maps. [`src/strings.rs`](./src/strings.rs)
- Region pairing groups rows by owner. [`src/regions.rs`](./src/regions.rs)
- Anchor selection finds equal rows and runs shared by the best ordered chains. [`src/anchors.rs`](./src/anchors.rs), [`src/anchor_runs.rs`](./src/anchor_runs.rs), [`src/anchor_chain.rs`](./src/anchor_chain.rs)
- Identity pairing reserves rows by unique identity. [`src/identities.rs`](./src/identities.rs)
- Candidate indexing and scoring handle the remaining rows. [`src/candidate_index.rs`](./src/candidate_index.rs), [`src/scoring.rs`](./src/scoring.rs)

### Related Docs

- [Comparison region pairing](../../docs/protocol/mokly-comparison-region-pairing.md).
- [Rust architecture](../../docs/architecture/rust-core.md).
