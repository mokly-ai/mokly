# Rust Core Memory Bounds

Status: `build` and `publish` do not hold render store entries above the store bound yet. The [stage 1 render store milestone](../../plans/remote-render-cache.md#milestone-3-stage-1-the-render-store-in-build-and-publish) adds that hold.

Continuation of the [Rust core architecture](./rust-core.md).

- Comparison data lives in the core, outside the sidecar's JavaScript heap. A
  view's trees are discarded when its comparison ends. Each result holds at
  most one base capture, with its own byte budget, separate from the render
  cache. Serve keeps at most one base capture between classifications. A
  build result also holds one head capture with its own 256 MiB bound.
  Inputs above a side's budget read that side's sources: the pinned base
  sources for the base, and the head sources for the head.
- Parsed CSS, the render cache, the base-side extraction cache, the
  dependency cache, the bundle cache, and the render store are bounded by
  bytes. A `build` or `publish` can hold its render store entries above the
  store bound until it ends. The render cache keeps the documents that its
  full tier evicts in a compact tier inside the same bound, and render store
  writes stay inside it too. A dependency install has a time limit.
- Sidecars are recycled after a fixed number of renders or when their
  resident size passes a fixed cap. The fragment cache makes a recycle cheap.
  The [sidecar memory contract](../protocol/mokly-sidecar-memory.md) owns
  the limits.
- The [diagnostics contract](../protocol/mokly-timings.md) records the time
  and memory budgets for the large fixture.
