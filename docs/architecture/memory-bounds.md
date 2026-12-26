# Rust Core Memory Bounds

This page of the [Rust core architecture](./rust-core.md) describes the bounds
on the memory of the core and of its sidecars.

- Comparison data lives in the core, outside the sidecar's JavaScript heap. A
  view's trees are discarded when its comparison ends. The
  [builds page](./rust-core-builds.md#memory) gives the bounds of the captures
  and of the views that a build holds.
- Parsed CSS, the render cache, the parse cache of rendered HTML bodies, the
  base-side extraction cache, the dependency cache, the bundle cache, the
  render store, and the stylesheet closure compilations of a cold attempt are
  bounded by bytes. The closure compilations have the same limit as the
  attempt's stylesheet store, 64 MiB by default. The attempt discards a
  compilation that exceeds the remaining budget. A later serial pass compiles
  that root again. The render cache keeps the documents that its full tier
  evicts in a compact tier inside the same bound, and render store writes stay
  inside it too. The parse cache keeps at most 32 MiB of parsed trees, which
  the views of an entry share, and evicts the least recently used tree first.
  The [runtime contract](../protocol/mokly-runtime.md#render-graph-and-cache)
  states this bound. A dependency install has a time limit.
- Sidecars are recycled when their resident size passes a fixed cap, and in
  Serve also after a fixed number of renders. The fragment cache makes a
  recycle cheap.
  The [sidecar memory contract](../protocol/mokly-sidecar-memory.md) owns
  the limits.
- The [diagnostics contract](../protocol/mokly-timings.md) records the time
  and memory budgets for the large fixture.

## Related Docs

- [Rust core architecture](./rust-core.md)
- [Rust core builds and Changes](./rust-core-builds.md)
- [Sidecar memory](../protocol/mokly-sidecar-memory.md)
- [Startup diagnostics and scale fixtures](../protocol/mokly-timings.md)
