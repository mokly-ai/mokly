# Rust Core Builds And Changes

Status: The view pass still uses the shared sidecar pool without a limit for each source root. [Milestone 4 of the per-view pass plan](../../plans/per-view-build-pass.md#milestone-4-root-limits-for-the-pass) builds the limits, and [Milestone 6b of the per-view pass plan](../../plans/per-view-build-pass.md#milestone-6b-the-pass-under-the-root-limits) applies them to the view pass.

This page continues the [Rust core architecture](./rust-core.md). It describes
how the components of the Rust core work together when `build` and `publish`
write a catalogue, and when Serve and the builds compare two commits. The
protocol documents own the exact rules.

## Components Of A Build

- The CLI composes each command. It reserves the output, pins the base commit,
  orders the work of the other components, reports progress and warnings, and
  installs the output.
- The render graph of each side renders and validates the views of that side.
  The graphs of both sides share the render cache.
- The comparison engine prepares the base side, pairs moves, compares each
  view, and computes the Changes result from the facts of every view.
- The static output writes each file to a private stage, records each file for
  the ownership marker, and makes the stage the output at installation.
- The sidecar pool runs the JavaScript work of both sides. Each process serves
  one source root.

## Build With Changes

A build with Changes sends each view through every stage in one
[view pass](../protocol/mokly-build-pass.md). That contract owns the order, the
window, the root limits, and the failure outcomes.

```text
head preparation -> base preparation -> move pairing
        |
        v
view pass, a sliding window of views:
  base read -> head read -> comparison -> writes to the private stage
        |
        v
closing work: validation, catalogue-wide comparison, strict check,
              remaining writes, input check, installation
```

1. The CLI prepares the head: discovery, validation, the bundle, the
   stylesheets, and the head render graph.
2. The comparison engine prepares the base from the pinned commit: the
   sources, the dependencies, the base catalogue, and the base render graph.
   The dependency choice uses the dependency evidence of the head preparation.
3. The comparison engine pairs moves before the first view of the view pass.
4. In the view pass, the base graph reads each view first, and the head graph
   then reads the same view. When both sides have the same document key, the
   head read finds the base document in the render cache and renders nothing.
   Each side still resolves its own resources. The comparison engine compares the two documents. The static
   output writes the current and the before document to the private stage.
   The view then leaves the window, and only the facts that the closing work
   needs stay in memory.
5. While the view pass runs, the sidecar pool holds a fixed limit for each
   source root, so both sides render at the same time.
6. The closing work needs every view. The CLI runs the closing validation of
   both sides. The comparison engine computes the Changes result from the
   facts of every view. The CLI runs the strict check. The static output
   writes the files that need every view, such as the public files, the entry
   details, and the index. The CLI then checks the inputs and installs the
   output.

No component holds a whole side in memory, so the memory of the view pass does
not grow with the catalogue. A failed build removes the private stage, so the
output directory stays unchanged.

## Captures

A capture holds the rendered views of one side beside the render cache, under
the [capture contract](../protocol/mokly-comparison-capture.md). A later read
of a kept view restores it without a render.

- A build without Changes captures the head during the build check. The
  static output reads that capture. An uncaptured head document uses the head
  source, which renders it again only after the document leaves the render
  cache.
- Serve classifies Changes in background work. It captures each base that it
  prepares. It keeps one captured base, with its graph, sources, and leases,
  between classifications while the merge base and the base inputs stay the
  same.
- A build with Changes captures no side.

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

## Memory

- The window of the view pass holds a few views at once. A view count bounds
  it.
- Each capture has its own byte bound, separate from the render cache. Serve
  keeps at most one base capture between classifications. Inputs above the
  bound of a side read the sources of that side: the pinned base sources for
  the base, and the head sources for the head.
