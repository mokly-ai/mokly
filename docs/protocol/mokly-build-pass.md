# Build View Pass

This page defines the view pass of a build with Changes. A build with Changes
is a `mokly build` or a `mokly publish` that includes Changes under the
[publication option](./mokly-publication.md#publication-option). In the view
pass, each view goes through its head read, its base read, its comparison,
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
preparation makes Changes unavailable, the build captures the head and follows
the head-only assembly flow.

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
head start holds a whole side again.

Decision: `build` and `publish` start no early base renders. Rejected: early
renders, because no head view has rendered when the base preparation ends, so
they would also render the base side of each equal-key view.

## Renders

Each side of a build with Changes has a handle on the same
[render cache](./mokly-runtime.md#render-graph-and-cache). Under equal document
and fragment keys, the base can reuse a head render. The head reads only head
renders. If move pairing or an earlier comparison renders an item on the base
first, the head renders the item when it needs it. Stylesheets share entries
by output identity. Serve shares equal keys in both directions.

Decision: in a build with Changes, render sharing goes one way, from the head
to the base. Rejected: two-way sharing in builds, because a base render could
then enter the current output. Rejected: a side marker in every key, because
the base would then render every unchanged view again.

The view pass reads the head and then the base of each view. The slot makes
both reads, unless a [lead read](#lead-reads) already read the head. For an
equal-key view, the base uses the head composition from the cache. When that
entry leaves the cache, the base uses the head composition held by the slot.
Each side resolves its resource closure from its own sources and keeps its own
warnings and link facts.

Decision: an equal-key base read that misses the render cache takes the head
composition of its slot. Rejected: a hold of the documents of each slot in the
render cache, because it changes the eviction rule of the render cache that
Serve shares, and the held documents push other documents out.

## Window

The window of the view pass holds a view from the moment the view enters it
until the end of the writes of the view. Each view in the window has a slot.
Views enter the window in stream order, which follows the entry pairs of move
pairing. The worker count of a build is the core count, with no upper limit.
The view pass runs its slots on twice that worker count of threads, the pass
threads. The window holds at most four views per pass thread, so 32 views on
four cores. Only the view count bounds the window. The size of each output
file follows the [assembly rule](./mokly-export.md#assembly-and-installation).

## Slot Read Limits

Each read of a slot holds a permit of its side while it runs, also the head
read of a view that has no base side. Each [lead read](#lead-reads) holds a
head permit, because a lead read counts as a head read. A read inside another
read uses the permit of the outer read. The read capacity is the smaller of
the core count and the [sidecar capacity](./mokly-sidecar-memory.md#capacity).
The build reads it when the view pass starts. At any time, the reads that hold
a permit never pass the read capacity. Of the waiting reads of one side, the
read of the earliest view in stream order starts first. A waiting base read
whose thread runs a [lead read](#lead-reads) holds back no other base read. The
[root scheduling rules](./mokly-sidecar-root-scheduling.md#view-pass-reads)
give how a read finds a process.

At a read capacity of one, one side owns the read at a time, and the head owns
it first. The owner keeps the read while one of its reads waits or runs. The
head also keeps it while a lead read can start. After that, when a read of the
other side waits, the other side becomes the owner. So a process changes its
root only when the owner changes.

At a read capacity of two or more, the base limit is half the read capacity,
rounded down, and the head limit is the rest. Both roots render at the same
time, and the processes stay on their roots. When one side has no reads left
to start, the limit of the other side grows by one for each whole 220 reads
that the other side still has to start, up to the read capacity. One root change
costs about 2.6 s of sidecar time, the time of about 220 renders, so a smaller
rest does not pay for the change.

Decision: the slot read limits split the sidecars of the view pass between
the head root and the base root, and the pool holds no limit for each source
root. Rejected: one limit for each source root in the pool, sized from the
counts of views to render. On a build host with four CPUs the CPUs bound the
view pass, so such limits add no speed there. The even split also fits the
render work of a large catalogue better than the counts of views.

Decision: a limit grows only when the other side has no reads left to start,
so processes move only to the side that still has reads, and never back.
Rejected: a split that follows demand while the view pass runs, because it
needs a time-based hysteresis. Rejected: a move each time the lead buffer
passes a high or a low mark, because a move pays off only for a run of one
side's work that is longer than a root change.

Decision: at a read capacity of one, the sides take turns, and the head reads
ahead into the lead buffer. Rejected: one read for each side at once, because
the one process then changes its root for single views, at about 2.6 s for
each change. Rejected: a second process above the capacity for the other root,
because it breaks the exact size of `--sidecars 1` and can exhaust the memory
of a host that admits one process. Rejected: the stage order at a read
capacity of one, because it keeps a second flow for builds with Changes.

## Lead Reads

A lead read reads the head of a view before the slot of the view starts. A
slot starts when a pass thread takes it, so a slot can wait in the window
before it starts. Lead reads run at a read capacity of one, and below the core
count. A thread whose base read waits for its permit makes a lead
read when a head read could start and no head read waits. It reads the
earliest view in stream order that has a head side, has no lead read yet, and
comes after each view whose slot has started. That view can be beyond the
window, or in the window while its slot waits for a pass thread. The lead read
validates the view as a slot read does, and it keeps the packed document and
closure of the view in the lead buffer.

The lead buffer has a bound of 256 MiB, and it charges each packed view as a
[capture](./mokly-comparison-capture.md) charges a kept view. It starts no
lead read while its charge is at the bound or above. A lead read that already
runs can take the charge beyond the bound.

When the slot of the view starts, it takes the packed read and does not read
the head again. It waits for a lead read that still runs. The slot uses the
composition of the render cache when the cache holds the head document key.
Otherwise it restores the packed document, and it puts that composition into
the render cache when the base view has the same document key.

Decision: a lead read can read a view whose slot waits in the window.
Rejected: lead reads only beyond the window. On a build host with four CPUs,
at a read capacity of one, the slots that wait in the window then read their
heads in later turns, at about six more root changes in each turn of the head.

Decision: the threads that wait for a base permit make the lead reads.
Rejected: a separate lead thread, because the waiting threads already have the
time, and a new thread needs its own cancellation and context.

Decision: lead reads run only at a read capacity of one, and below the core
count, where the slot reads leave CPU time free. Rejected: lead reads at every
read capacity, because when the slot reads already keep the CPUs busy, a lead
read only adds packing work. Rejected: no lead reads at a read capacity of one
on a host with one core, because the one sidecar then changes its root for
almost every view.

Decision: while its thread runs a lead read, a waiting base read lets the next
base read take a free permit. Rejected: a strict stream order of the base
reads, because a free base permit then waits for the end of the lead read.

## Writes

The build writes the outputs of each view to its
[private stage](./mokly-export.md#output-transaction) while the view is in the
window. These outputs are the current document of the view and its
[element map](./mokly-element-map.md) when the view has one, and, when the view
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

1. The closing validation of both sides. It reports view failures in
   [route order](./mokly-comparison-capture.md) and runs the checks that need
   every view, such as the [link validation](./mokly-link-validation.md)
   across views. Head failures take precedence over base failures.
2. The catalogue-wide comparison. It computes CSS attribution, the affected
   consumers, the entry classification, and the Changes result from every view
   comparison.
3. The strict check. With `--strict`, a counted
   [build warning](./mokly-build-warnings.md#strict-mode) fails the build.
4. The release of idle sidecars. The build ends each idle sidecar. A later
   request that uses one of those slots starts a new process. Serve keeps its
   sidecars.
5. The remaining writes: the files that need every view, such as the public
   files, the entry details, the index, and the ownership marker.
6. The input check and installation.

A failed strict check removes the private stage, so the output directory and
the published catalogue stay unchanged.

## Failures

A head failure fails the build. A failed [lead read](#lead-reads) is a head
failure too. After the first head failure, the view pass starts no more base
reads and writes no more files. It still renders and validates every other
head view, so that the closing head validation reports every head failure.

A base failure stops the comparisons and the comparison writes. The view pass
still reads every other base view. From the full set of base failures, the
[base failure policy](./mokly-base-preparation.md#shared-render-runtime)
chooses between Changes unavailable and a failed build. When Changes is
unavailable, the output still holds every head page. The head page of a view
whose lead read no slot took comes from that packed read, with no second
render. The output has no comparison generation and no removed entry. A
comparison failure for another reason fails the build. When both sides fail,
the build reports the head failures.

A failed build removes its private stage, so the output directory and the
published catalogue stay unchanged. Cancellation, the input check, and a
cleanup failure follow the
[static build contract](./mokly-export.md#assembly-and-installation).
