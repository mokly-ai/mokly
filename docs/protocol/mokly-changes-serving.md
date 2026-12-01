# Changes Serving And Comparison

Status: A pinned after pane does not read the current document yet. [Milestone 2](../../plans/comparison-copies-by-reference.md#milestone-2-pinned-after-panes-read-the-current-page) builds that pane. A generation of `build` still holds after snapshots until [Milestone 3](../../plans/comparison-copies-by-reference.md#milestone-3-the-build-writes-no-after-copy).

Continuation of [Changes And Screen Comparisons](./mokly-changes.md).

## Generation and serving

The [comparison serving contract](./mokly-comparison-serving.md) owns the
comparison routes under `mokly-viewer/diffs/` that the
[shell delivery contract](./mokly-shell-delivery.md#routes) lists: generation
lifetimes, on-demand requests in Serve, and the generation that `build`
writes.

## Design references

The Changes designs `design/canvas/changes/**` and the component comparisons
of the [component designs](./mokly-component-design.md) under
`design/canvas/components/**` depict this behaviour. The
[pane](./mokly-comparison-panes.md#design-references) and
[shell](./mokly-shell-design.md) contracts own each state.

## Comparison engine

One engine serves Serve's background classification, the on-demand comparison
of a selected entry, and the complete comparison that `build` and `publish`
write. It is the [comparison contract](./mokly-comparison.md). The base is the
merge base of `HEAD` and the configured `review.base`, which defaults to
`origin/main`; `--base` on `serve`, `build`, and `publish` overrides it. The
head side renders from the working tree and the base side from the base
commit's Git tree through the same render graph, with the current Mokly
version on both sides, under [Sides](./mokly-comparison.md#sides). Commits
reachable only from the base ref do not enter the comparison. No command
checks the base commit out over the working tree, and nothing is written into
the repository.

The engine classifies every view of every entry, regardless of source edits,
because a changed component, stylesheet, or resource reaches views whose own
sources did not change. Serve can reuse a view comparison under
[proven view reuse](#proven-view-reuse), and its classification stays
exhaustive. Git blob and tree reads are bounded in count
and bytes, and a file's mode is checked before its blob is accepted, so a
symlink or a non-regular file is rejected. A read that cannot complete makes
Changes unavailable with its diagnostic.

Entry pairing, view pairing, and view states follow
[Changes and screen comparisons](./mokly-changes.md#entries-and-views). The
output directory of `build`, with its symlink-resolved in-repository target,
is excluded from source capture and resource comparison, so a build never affects
its own Changes.

A complete comparison is one generation: the entry detail v4 of every
removed entry, the removed previews, and the before snapshots with their
transitive resources, under the
[generation rule](./mokly-comparison-serving.md#generation-and-serving). A
selected generation of Serve holds the snapshots of both sides. The review
result v8 of the
[comparison contract](./mokly-comparison.md#review-result-v8-and-snapshot-v4)
stays in memory, and the index and the entry details carry its public facts.
No HTML report, no summary file, and no navigation payload is written; the terminal reports the counts and the
diagnostics. The [catalogue change contract](./mokly-catalogue-changes.md#changes-count)
defines the Changes count; the terminal reports it with the moved count and
the ignored-only diagnostic count beside it.

Base and head snapshots live under separate roots named by
`snapshotViewPath` in the [artifact path contract](./mokly-artifact-paths.md),
with `previousPath` for the before side of a paired entry. A live after pane
reads its document beneath the after snapshot root of its selected generation.
Under the [pane contract](./mokly-comparison-panes.md#presentation), a pinned
after pane reads the current document. A side that a
view's state lacks has no document: `added` has no before side, and `removed`
has no after side. Local resources that a snapshot's HTML or CSS references
are copied transitively into its generation, binary fonts and images included.
Explicit HTTP(S) and `data:` resources stay external. Snapshot bytes are the
composed documents of each side, byte for byte, even when ignore normalization
changes a classification. No timestamp and no absolute path enters the JSON. The
[review validation contract](./mokly-component-review-validation.md) owns
every array order of the result and the details' evidence.

### Proven view reuse

A view comparison compares the two sides of one view: their canonical forms,
their resources, and their style rules. Its result is the view's evidence and
its warnings before the steps that combine views. Serve can reuse a view
comparison from its last accepted classification instead of comparing that
view again. The [reuse rules](./mokly-comparison-reuse.md) say which
comparisons Serve keeps. Reuse keeps each classification exhaustive: every
view takes part, as if Serve had compared it again.

Only a complete content proof allows reuse. The proof covers every input that
the view comparison reads on either side. These inputs include the composed
documents of both sides, both entry records, the view's route and move status,
the accepted move pairs of the whole catalogue, and each resource and
stylesheet import that either side reaches. The absence of a resource on one
side is an input too. An input is unchanged only when its content digest or
its exact value is equal. Serve compares a view in full when it has no kept
comparison, or when an input is unknown, unavailable, or changed. A failed
read during the proof only causes that full comparison. It never fails the
classification by itself.
Decision: reuse needs a complete content proof. Watcher events, edited-file
lists, and object identity were rejected as proofs, because they cannot prove
that the output stays equal.

Each step that combines views or entries runs again over every view in each
classification, with the current usage of both sides. These steps include
entry pairing, move detection, CSS attribution, component attribution,
affected consumers, use-case membership, and the review result with its
projection onto the index and the details.
Decision: Serve reuses single view comparisons only. Reuse of an entry's or
the catalogue's final result was rejected, because attribution and impact must
read the current evidence of every view.

## Resource URL Classification

HTTP(S) and `data:` resource URLs are external. CSS protocol-relative `//`
URLs are external too: they stay unchanged and are never fetched or
inventoried. HTML protocol-relative URLs, root-absolute URLs, and other
unsupported schemes are not portable in an isolated snapshot; they fail the
comparison instead of being omitted silently. The static build and the
removed previews use the same classification. Every current resource and
every base pane dependency must be a regular public file, never a protected
authoring input. Pane bytes stay unchanged in the generation; the viewer's
script-disabled [presentation](./mokly-comparison-panes.md#presentation)
applies only in memory.

## Review Ignore

A Review-ignore region marks repeated shell chrome: `ReviewIgnore` in a React
render, `<mokly-ignore>` in an HTML body, under the
[markers](./mokly-comparison.md#markers) of the comparison contract. Its id is
plain lowercase kebab-case and may equal a Windows device name, because only
path segments carry that restriction. The id is unique per document and
stable across renders of the same inputs; two regions with one id in one
document fail closed with the entry and view named, as does a start marker
without its end. Regions pair by id across the sides. A region whose id exists
on one side only is ordinary content and compares as such. The region adds no
layout wrapper; its markers are comments.

Stateful repeated chrome supplies a deterministic material key derived from
the complete typed props used to render it. The key stays outside the ignored
content and inside classification: a changed key on a paired region is a
material change.

Ignoring changes classification only. Snapshots and comparison panes keep the
real content. Each view records its paired ignored ids in `ignoredIds`, and a
view whose only differences lie inside paired ignored regions is
`ignored-only`. Primary screen content must never be ignored.

## Screen controls

Screen controls follow the [controls contract](./mokly-changes-controls.md).
