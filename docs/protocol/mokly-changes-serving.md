# Changes Serving And Comparison

Status: The historical files wait for [Milestone 7](../../plans/smaller-catalogue-json.md#milestone-7-one-file-for-each-family), and the snapshots that only a reader opens, with the output of `mokly publish` without an after side, for [Milestone 9](../../plans/smaller-catalogue-json.md#milestone-9-snapshots-only-where-a-reader-opens-them).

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

A complete comparison is one generation: the historical file of every
removed entry, the removed previews, and the snapshots of the documents that
a reader can open, with their resources. These are each view of each entry
that has an eligible view under the
[screen controls](./mokly-changes-controls.md#screen-controls), each document
of each removed entry, and each catalogue document that a kept document
embeds, transitively, on the same side. A generation holds only the resources
of the kept documents. The output of `mokly publish` holds no after side, and
its index says that the after pane reads the current document, under the
[pane roots](./mokly-comparison-panes.md#pane-roots). The output of
`mokly build` keeps both sides, and Serve keeps its own captured sides under
the [selected comparison contract](./mokly-selected-comparisons.md).
Decision: a generation holds only what a reader can open, because the viewer
fetches a snapshot only for a comparable view and for a removed entry. Both
sides of every view were rejected, because a pull request without a
comparable view then still writes a snapshot of every document. Decision:
`publish` writes no after side, because a receiver keeps each publication at
an origin whose files never change. `build` keeps its after side, because a
generic host can replace a current document between the deployment check and
the fetch of a pane.

The review result v8 of the
[comparison contract](./mokly-comparison.md#review-result-v8-and-snapshot-v4)
stays in memory, and the index and the entry details carry its public facts.
No HTML report, no summary file, and no navigation payload is written; the terminal reports the counts and the
diagnostics. The [catalogue change contract](./mokly-catalogue-changes.md#changes-count)
defines the Changes count; the terminal reports it with the moved count and
the ignored-only diagnostic count beside it.

Base and head snapshots live under separate snapshot roots named by
`snapshotViewPath` in the [artifact path contract](./mokly-artifact-paths.md),
with `previousPath` for the before side of a paired entry. A side that a
view's state lacks has no document: `added` has no before side, and
`removed` has no after side. Local resources that a kept pane document's HTML
or CSS references are copied transitively, binary fonts and images included;
explicit HTTP(S) and `data:` resources stay external. Snapshot bytes are the composed documents of
each side, byte for byte, even when ignore normalization changes a
classification. No timestamp and no absolute path enters the JSON. The
[review validation contract](./mokly-component-review-validation.md) owns
every array order of the result and the details' evidence.

### Proven view reuse

A view comparison compares the two sides of one view: their canonical forms,
their resources, and their style rules. Its result is the view's evidence and
its warnings before the steps that combine views. Serve can reuse a view
comparison from its last accepted classification instead of comparing that
view again. The
[reuse rules](./mokly-comparison-serving.md#view-comparison-reuse) of the
comparison serving contract say which comparisons Serve keeps. Reuse keeps
each classification exhaustive: every view takes part, as if Serve had
compared it again.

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
