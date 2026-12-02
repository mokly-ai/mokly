# Base And Head Capture

This page expands the [comparison serving contract](./mokly-comparison-serving.md).

A capture is a bounded store of one side's rendered views. A later read of a
kept view restores it without a render. Each preparation of a base side
captures it, in Serve, `build`, and `publish`. A Serve classification that
reuses the kept base captures nothing again. `build` and `publish` also
capture the head side once, during the build check. Changes, the output, and
the comparison output read that head capture. Each side's capture has its own
256 MiB bound beside the render cache.
Decision: the head has its own capture, so a later read restores each kept
head view without a render. A larger render cache, bounded render batches, and
a reordered build were rejected. A cache that the head exceeds still thrashes,
batches still render each document several times, and a reorder changes the
build's stage order.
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
Reading such a view again at its turn was rejected, because a miss in both
the render cache and the render store would cause another render.

A view that a capture does not keep, or that fails to restore, comes from its
side's source when a comparison or the output needs it. Base capture misses use
the pinned source. The source reads the view from either tier of the
[render cache](./mokly-runtime.md#render-graph-and-cache), then from the
[render store](./mokly-render-store.md#reads). A miss in both causes another
render. Capture, cache, and store hits leave the comparison and output bytes
the same. They change only the number of views that render again.

Decision: a capture does not try a skipped view again. Strict route order,
which keeps no view after the first skip, was rejected, because it keeps fewer
views for no change in output. A second pass, which renders each dropped view
that fits the final capacity, was rejected, because it adds renders when memory
is tight. The default [large fixture](./mokly-timings.md#scale-fixture) does not
need that pass, because each side keeps every view within about a third of the
bound.

The output reads the head views through a window of twice the worker count.
When the capture, render cache, and render store all miss, a worker renders
the view. The sidecar capacity limits how many views render at once.
The output writes the views in route order, so its bytes and its first error
do not depend on the window. Decision: the output reads its views in a window.
One view at a time was rejected, because most views of a large catalogue then
render on one sidecar.
