# Rust Core Builds And Changes

Status: A build without Changes, and a build whose base preparation makes Changes unavailable, do not run the view pass yet. They still capture the head, and the static output reads that capture. The [head-only builds item](../../plans/follow-ups/head-only-builds-view-pass.md) moves them into the view pass with no base side.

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
window, the slot read limits, the lead reads, and the failure outcomes.

```text
head preparation -> base preparation -> move pairing
        |
        v
view pass, a sliding window of views:
  reads of both sides -> comparison -> writes to the private stage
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
4. In the view pass, the head graph and the base graph each read the view.
   The [renders section](../protocol/mokly-build-pass.md#renders) of the view
   pass contract gives their order and how the sides share a render. Each side
   still resolves its own resources. The comparison engine compares the two
   documents. The static
   output writes the current and the before document to the private stage.
   The view then leaves the window, and only the facts that the closing work
   needs stay in memory.
5. While the view pass runs, its slot read limits split the sidecar reads
   between the two source roots. With two or more reads at a time, both sides
   render at the same time. When one side has no reads left to start, its idle
   processes can move to the root of the other side, never back. With one read
   at a time, the sides take turns, so a process changes its root only at a
   turn, not for each view. With one read at a time, or with fewer reads than
   cores, the head can read ahead of the slots that have started: a thread
   whose base read waits lets the head graph read a later head view, also one
   whose slot waits in the window. The
   comparison engine keeps that view packed in its bounded lead buffer until
   the slot of the view takes it.
6. The closing work needs every view. The comparison engine runs the closing
   validation of both sides and computes the Changes result from the
   facts of every view. The CLI runs the strict check. The static output
   writes the files that need every view, such as the public files, the
   family and historical detail files, and the index. The CLI then checks the inputs and installs the
   output.

The [memory section](#memory) says what the view pass holds. A failed build
removes the private stage, so the output directory stays unchanged.

## Build Without Changes

A build without Changes runs the same view pass with no base side, under the
[scope of the view pass contract](../protocol/mokly-build-pass.md#scope). A
build whose base preparation makes Changes unavailable continues in the same
way after that preparation.

```text
head preparation
        |
        v
view pass, a sliding window of head views:
  head read and validation -> writes to the private stage
        |
        v
closing work: head validation, strict check, remaining writes,
              input check, installation
```

1. The CLI prepares the head, as in a build with Changes.
2. In the view pass, the head graph reads and validates each view at its
   turn, and the static output writes its current document to the private
   stage. The view then leaves the window, and only the facts that the
   closing work needs stay in memory.
3. The closing work runs the closing validation of the head across views,
   the strict check, the remaining writes, the input check, and
   installation. It runs no catalogue-wide comparison.

## Captures

A capture holds the rendered views of one side beside the render cache, under
the [capture contract](../protocol/mokly-comparison-capture.md). A later read
of a kept view restores it without a render. Only Serve keeps a capture, and
only of its base.

- Serve classifies Changes in background work. It captures each base that it
  prepares. It keeps one captured base, with its graph, sources, and leases,
  between classifications while the merge base and the base inputs stay the
  same.
- `build` and `publish` capture no side, with or without Changes. They read
  each view in the view pass.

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

- The [window of the view pass](../protocol/mokly-build-pass.md#window) bounds
  the views in flight by a view count, not by bytes. In a view pass with a
  base side, the [lead buffer](../protocol/mokly-build-pass.md#lead-reads)
  keeps packed head views until their slots start, and a byte bound stops new
  lead reads.
- The facts that the closing work needs stay in memory, at most until
  installation: the validation records of each side, the comparison facts of
  each view, the usage of each head view, and the record of each written file.
  So the memory of a build grows with the number of views and output files,
  not with the bytes of their documents, as the
  [output transaction](../protocol/mokly-export.md#output-transaction) says.
- Serve's base capture has its own byte bound, separate from the render cache.
  Serve keeps at most one base capture between classifications. Base views
  above that bound read the pinned base sources.
