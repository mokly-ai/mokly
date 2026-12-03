# Rust Core Comparison And Memory

This continues the [Rust core architecture](./rust-core.md). It describes how
the core compares two commits.

## Comparison Model

Comparison works on trees, never on text offsets. The
[comparison contract](../protocol/mokly-comparison.md) owns the rules:

- Both sides of a view are trees that the core composes in memory. Ownership
  and ignore regions are tree annotations. An element's owner is the
  innermost region that contains it.
- Materiality compares canonical trees after ignored regions and head styles
  are removed. Styles count through rule evidence only. Attribute order,
  entity spelling, and formatting differences are not changes.
- CSS attribution uses a rule-level diff, selector matching, and a
  conservative keep list.
- Both sides render from sources with the current Mokly version: the head
  from the working tree, the base from the base commit's Git tree. JavaScript
  inputs at the base run from extracted base sources under the dependency
  tiers of the comparison contract.

## Memory Bounds

The [memory bounds](./memory-bounds.md) page describes the budgets for
comparison, the caches, and the sidecars.

## Related Docs

- [Rust core architecture](./rust-core.md)
- [Comparison](../protocol/mokly-comparison.md)
- [Sidecar memory](../protocol/mokly-sidecar-memory.md)
- [Diagnostics and timings](../protocol/mokly-timings.md)
