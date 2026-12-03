# Base And Head Capture

Status: A build with Changes still captures both sides, and it does not run the view pass yet. [Milestone 6 of the per-view pass plan](../../plans/per-view-build-pass.md#milestone-6-the-pass-for-changes-builds) builds it.

This page expands the [comparison serving contract](./mokly-comparison-serving.md).

A capture holds one side's rendered views within its own 256 MiB bound beside
the render cache. A later read of a kept view restores it without a render.
Serve captures each base that it prepares, and it can reuse a kept base
without another capture. A build with Changes of `build` or `publish` captures
no side. It reads, compares, and writes each view in the
[view pass](./mokly-build-pass.md). A build without Changes captures the head
once during the build check, and the output reads the head capture.
Decision: in a build without Changes, the head has its own capture, so a later
read restores each kept head view without a render. A larger render cache and
bounded render batches were rejected. A cache that the head exceeds still
thrashes, and batches still render each document several times. The
[view pass decision](./mokly-build-pass.md#order) covers a build with Changes.
Decision: each side has its own bound. A shared bound was rejected, because the
head is captured first and could leave no room for the base.

Route order is the byte order of the view routes. A capture takes each view at
its turn in route order, whatever order the renders end in. At that turn, it
records the view's validation facts, warnings, and failure, and it keeps the
view while the view fits its bound. A view that waits for its turn never
changes which earlier views the capture keeps. Complete validation and capture
must use the same rendered input for each view. Capture must preserve
validation failures and warning order, including when another view fails
later. A failed validation publishes no partial capture. A capture skips a view
that does not fit at its turn. It still keeps a later view that fits. The
side's validation summary, stylesheets, and asset digests come before views in
the same bound. When they need more room, the capture drops its last kept views
first. While the window runs, the room for views never grows: room that such a
drop frees beyond that need stays unused.

A capture renders its views in a sliding window. The limit of the window is the
smaller of the [worker count](./mokly-on-demand.md#background-work-and-replacement)
and the [sidecar capacity](./mokly-sidecar-memory.md#capacity), and the limit
is at least one view. The next view in route order starts as soon as the window
has room.
A worker encodes each view when its render ends. Encoded views that wait for
their turn share the room that the capture bound has left. A view whose
encoded bytes cannot fit that room when its render ends can never fit at its
turn, so the capture keeps only its validation facts and frees its window
place at once.
Decision: the window slides, and waiting views share the capture bound. Fixed
batches were rejected, because one slow view leaves the other workers idle
until its batch ends. A bound of twice the window on started views was
rejected, because one slow view then stops new starts. A larger window for
views that the render cache holds was rejected, because an eviction can make
such a view render again beyond the capacity.
Decision: the room for views never grows while the window runs, and a view
that cannot fit frees its window place when its render ends. Waiting in the
window was rejected, because once the bound is full every view that ends
before an earlier route keeps its place, and the window works in batches.
Reading such a view again at its turn was rejected, because it renders again
when the render cache no longer holds the view.

A view that a capture does not keep, or that fails to restore, comes from its
side's source when a comparison or the output needs it. Base capture misses use
the pinned source. The source renders the view again only when neither tier of
the [render cache](./mokly-runtime.md#render-graph-and-cache) holds it. The
comparison and the output have the same bytes whichever views a capture keeps
or the render cache holds. Only the number of views that render again changes.

Decision: a capture does not try a skipped view again. Strict route order,
which keeps no view after the first skip, was rejected, because it keeps fewer
views for no change in output. A second pass, which renders each dropped view
that fits the final capacity, was rejected, because it adds renders when memory
is tight. The default [large fixture](./mokly-timings.md#scale-fixture) does not
need that pass, because each side keeps every view within about a third of the
bound.

In a build without Changes, the output reads the head views through a window
of twice the worker count. A build with Changes uses the
[window of the view pass](./mokly-build-pass.md#window) instead. A
view that neither the capture nor the render cache holds renders on a worker,
and the sidecar capacity limits how many render at once. The output writes the
views in route order, so its bytes and its first error do not depend on the
window. Decision: the output reads its views in a window. One view at a time
was rejected, because most views of a large catalogue then render on one
sidecar.
