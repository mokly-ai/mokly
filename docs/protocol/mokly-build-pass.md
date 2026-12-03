# Build View Pass

Status: No build runs the view pass yet. [Milestone 6 of the per-view pass plan](../../plans/per-view-build-pass.md#milestone-6-the-pass-for-changes-builds) builds it, and [Milestone 4 of the per-view pass plan](../../plans/per-view-build-pass.md#milestone-4-root-limits-for-the-pass) builds its root limits. How the root limits behave at a sidecar capacity of one, and whether they move while the view pass runs, is not decided yet.

This page defines the view pass of a build with Changes. A build with Changes
is a `mokly build` or a `mokly publish` that includes Changes under the
[publication option](./mokly-publication.md#publication-option). In the view
pass, each view goes through its head render, its base read, its comparison,
and its writes. Several views are in the view pass at once, each at its own
step. An equal-key view is a view whose
[document key](./mokly-shell-delivery.md#catalogue-index) is the same on both
sides. This page expands the
[comparison serving contract](./mokly-comparison-serving.md#build-and-publish)
and the [output transaction](./mokly-export.md#output-transaction).

Serve and a build without Changes do not run the view pass. They follow the
[capture contract](./mokly-comparison-capture.md).
Decision: Serve keeps its own flow. Rejected: the view pass in Serve, because
Serve keeps a prepared base across edits, and the view pass keeps no base.

## Order

A build with Changes runs in this order:

1. The configuration, the output reservation, and the pin of the base commit.
2. The head preparation: discovery, validation, the bundle, the stylesheets,
   and the render graph of the head.
3. The [base preparation](./mokly-base-preparation.md). It starts no early
   render and no base capture.
4. Move pairing under the [move contract](./mokly-moves.md).
5. The view pass over every view.
6. The base views that no view comparison reads, such as the views of a base
   entry whose path a current entry of another kind takes.
7. The [closing work](#closing-work) and installation.

No head view renders before the base preparation ends. When the base
preparation makes Changes unavailable, the view pass reads only the head side.
The build then skips move pairing and reads no base view.

Decision: a build with Changes runs the view pass. Rejected: the stage order,
which renders each whole side into a capture before the next stage starts,
because a view that does not fit its capture renders again, and an equal-key
base view renders again after its head render leaves the render cache.
Rejected: a capture of one whole side that feeds a pass of the other side,
because it still holds a whole side and renders again beyond its bound.

Decision: the base preparation starts after the head preparation, and the head
renders wait for the base preparation. Rejected: a base preparation beside the
head preparation, because the head preparation already keeps the processors
busy, so the overlap saves at most a few seconds. Rejected: head renders
during the base preparation, because the window fills in seconds, and a longer
head lead holds a whole side again.

Decision: `build` and `publish` start no early base renders. Rejected: early
renders, because no head view has rendered when the base preparation ends, so
they would also render the base side of each equal-key view.

## Renders

The view pass renders each view at most once on each side. The base side of
an equal-key view takes the rendered document of the head side and does not
render. The base side still resolves the resource closure of that view from
the base sources. It also keeps the warnings and the link checks of that view
on the base side. Move pairing can render a move candidate before the view
pass. The view pass then renders that candidate again only when the
[render cache](./mokly-runtime.md#render-graph-and-cache) no longer holds it.

Decision: the base side of an equal-key view takes the head document from the
view pass. Rejected: a lookup in the render cache alone, because the cache can
evict the head document before the base reads it.

## Window

The window of the view pass holds a view from the start of its head render
until the end of its writes. The window holds at most twice the
[worker count](./mokly-on-demand.md#background-work-and-replacement) of views.
The rendered documents that it holds use at most 64 MiB. The window always
admits one view, also when that view alone needs more room. A document over
64 MiB still fails the build under the
[assembly rule](./mokly-export.md#assembly-and-installation).

## Root Limits

While the view pass runs, the sidecar pool holds one limit for each source
root: the head limit and the base limit. The two limits together are at most
N, the [sidecar capacity](./mokly-sidecar-memory.md#capacity) when the view
pass starts. Each limit is at least one. Before the view pass, the build
counts h, the head views of the view pass, and m, its base views that are not
the base side of an equal-key view. The base limit is N × m / (h + m), rounded
to the nearest whole number and kept within these bounds. The head limit is N
minus the base limit. The limits do not change while the view pass runs. The
[root scheduling rules](./mokly-sidecar-root-scheduling.md#view-pass-limits)
give how a request waits for its limit.

Decision: the split between the roots is fixed for the view pass and comes
from the counts of views to render. Rejected: a split that follows demand
while the view pass runs, because it needs a time-based hysteresis.

## Writes

The build writes the outputs of each view to its
[private stage](./mokly-export.md#output-transaction) while the view is in the
window. These outputs are the current document of the view and, when the view
has a base side, its before document. A before document that repeats the
current document follows the
[deferred rule](./mokly-export.md#output-transaction) instead, until the build
knows which before documents the before side embeds. The build writes the
before documents of the base views that no view comparison reads in the same
way. The closing work writes the files that need every view. The bytes of the
output do not depend on the order in which the build writes its views.

Decision: the view pass writes the outputs of each view at its turn and keeps
only the facts that the closing work needs. Rejected: a base capture that the
view pass fills, because it holds a whole side. Rejected: base reads through
the render cache after the view pass, because they render views again.

## Closing Work

After the view pass, the build runs its closing work in this order:

1. The closing head validation. It reports every head failure in
   [route order](./mokly-comparison-capture.md). It also runs the checks that
   need every head view, such as the [link validation](./mokly-link-validation.md)
   across views.
2. The catalogue-wide comparison. It computes CSS attribution, the affected
   consumers, the entry classification, and the Changes result from every view
   comparison.
3. The strict check. With `--strict`, a counted
   [build warning](./mokly-build-warnings.md#strict-mode) fails the build.
4. The remaining writes: the files that need every view, such as the public
   files, the entry details, the index, and the ownership marker.
5. The input check and installation.

A failed strict check removes the private stage, so the output directory and
the published catalogue stay unchanged.

## Failures

A head failure fails the build. After the first head failure, the view pass
starts no more base reads and writes no more files. It still renders and
validates every other head view, so that the closing head validation reports
every head failure.

A base failure stops the comparisons and the comparison writes. The view pass
still reads every other base view. From the full set of base failures, the
[base failure policy](./mokly-base-preparation.md#shared-render-runtime)
chooses between Changes unavailable and a failed build. When Changes is
unavailable, the output still holds every head page. It has no comparison
generation and no removed entry. A comparison failure for another reason fails
the build. When both sides fail, the build reports the head failures.

A failed build removes its private stage, so the output directory and the
published catalogue stay unchanged. Cancellation, the input check, and a
cleanup failure follow the
[static build contract](./mokly-export.md#assembly-and-installation).
