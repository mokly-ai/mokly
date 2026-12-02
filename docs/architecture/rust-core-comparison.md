# Rust Core Comparison And Memory

This continues the [Rust core architecture](./rust-core.md). It describes how
the core compares two commits, and the bounds that keep its memory in check.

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

- Comparison data lives in the core, outside the sidecar's JavaScript heap. A
  view's trees are discarded when its comparison ends. Each result holds at
  most one base capture, with its own byte budget, separate from the render
  cache. Serve keeps at most one base capture between classifications. A
  build result also holds one head capture with its own 256 MiB bound.
  Inputs above a side's budget read that side's sources: the pinned base
  sources for the base, and the head sources for the head.
- Parsed CSS, the render cache, the base-side extraction cache, the
  dependency cache, the bundle cache, and the render store are bounded by
  bytes. The render cache keeps the documents that its full tier evicts in a
  compact tier inside the same bound, and render store writes stay inside it
  too. A dependency install has a time limit.
- Sidecars are recycled when their resident size passes a fixed cap, and in
  Serve also after a fixed number of renders. The fragment cache makes a
  recycle cheap.
  The [sidecar memory contract](../protocol/mokly-sidecar-memory.md) owns
  the limits.
- The [diagnostics contract](../protocol/mokly-timings.md) records the time
  and memory budgets for the large fixture.

## Related Docs

- [Rust core architecture](./rust-core.md)
- [Comparison](../protocol/mokly-comparison.md)
- [Sidecar memory](../protocol/mokly-sidecar-memory.md)
- [Diagnostics and timings](../protocol/mokly-timings.md)
