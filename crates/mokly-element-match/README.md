# mokly-element-match

`mokly-element-match` aligns the earlier and later element maps of one view.
A host can use it to follow an element reference across builds. It depends on
`mokly-model` for the map records and reader.

## Responsibilities

- Pair owner regions by kind, key, and placement, including the entry's own rows.
- Return one result per earlier element in element-number order.
- Keep scored guesses distinct from the matches based on anchors and unique identity.

## What This Crate Does

`align` returns `Present` for a row in an anchored run and `PresentChanged`
for a single changed row between anchors when neither row has a unique
identity reserved for another row. The alignment reserves pairs by unique
id first and then by unique text identity. A text identity includes the tag,
namespace, and digest of non-empty own text.

`Moved` records a reserved pair that remains after the positional step. It
also records a pair without own text when the tag and namespace occur once
among such rows on each side and the id and class agree. `Matched` carries a
later element number and an integer score. `Changed` means that the owner
paired and the row has no match. `Missing` means that the owner has no pair.
Each later element can occur in at most one result.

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
over the next candidate when one exists. These thresholds scale the
comparison region pairing thresholds to integers. The scoring corpus
sets the weights. A matching class reaches 45 with a lead of 15 against a
candidate that only shares the tag and namespace. A matching parent adds 10. This gives 40 when only the tag and namespace agree and a lead of 10
when both candidates also agree on class.
The duplicate identity cases check the weights for authored ids and text.

The scored stage builds one sorted array of available later row positions
for each subset of the four optional facts. For each tag, namespace, and
fact combination, it uses the first two rows to preserve the best score and
runner-up. Each earlier row needs at most 16 lookups and 32 score evaluations.

## Quick Start

```rust
use mokly_element_match::{ElementMatch, align};
use mokly_model::{element_map, readers::ReadError};

fn follow(
    earlier_bytes: &[u8],
    later_bytes: &[u8],
    earlier_element: usize,
) -> Result<Option<ElementMatch>, ReadError> {
    let earlier = element_map::read(earlier_bytes)?;
    let later = element_map::read(later_bytes)?;
    Ok(align(&earlier, &later).get(earlier_element).copied())
}
# let map = br#"{"count":1,"regions":[],"rows":[[0,0,null,null,null,null,null,4116459851]],"schemaVersion":1,"strings":["p"],"tagChecksum":2974740797}"#;
# assert_eq!(follow(map, map, 0)?, Some(ElementMatch::Present { element: 0 }));
# Ok::<(), ReadError>(())
```

## Development

```sh
cargo build -p mokly-element-match
cargo nextest run -p mokly-element-match
cargo test --doc -p mokly-element-match
```

### Key Code

- [`src/alignment.rs`](./src/alignment.rs) defines `align` and `ElementMatch`
  and applies each matching step in order.
- [`src/regions.rs`](./src/regions.rs) pairs owner regions and groups their rows.
- [`src/anchors.rs`](./src/anchors.rs) finds unambiguous runs of equal rows.
- [`src/identities.rs`](./src/identities.rs) reserves pairs by unique identity.
- [`src/scoring.rs`](./src/scoring.rs) scores the remaining candidates.

### Related Docs

- [Element references](../../docs/protocol/mokly-element-references.md).
- [Element map](../../docs/protocol/mokly-element-map.md).
- [Comparison region pairing](../../docs/protocol/mokly-comparison-region-pairing.md).
- [Rust architecture](../../docs/architecture/rust-core.md).
