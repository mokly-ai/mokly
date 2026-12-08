# Base And Head Capture

Status: A build without Changes still captures the head before it writes, and so does a build whose base preparation makes Changes unavailable. The [head-only builds item](../../plans/follow-ups/head-only-builds-view-pass.md) removes that head capture.

This page expands the [comparison serving contract](./mokly-comparison-serving.md).

A capture holds one side's rendered views within its own 256 MiB bound beside
the render cache. A later read of a kept view restores it without a render.
Only Serve captures, and it captures only its base. Serve captures each base
that it prepares, and it can reuse a kept base without another capture.
`build` and `publish` capture no side. With or without Changes, they read,
validate, and write each view in the [view pass](./mokly-build-pass.md). The
[scope of the view pass](./mokly-build-pass.md#scope) holds the decision that
no build keeps a head capture.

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
