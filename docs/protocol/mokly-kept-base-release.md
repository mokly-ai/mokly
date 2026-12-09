# Kept Base Release

This page continues the
[Serve base lifetime](./mokly-base-preparation.md#serve-base-lifetime), which
defines the kept base, its key, and its
[freshness checks](./mokly-base-preparation.md#freshness-checks). It defines
when Serve releases the kept base.

## Release

Serve releases the kept base on each of these events:

- a merge-base move or another change of the key,
- a failed freshness check,
- a base error or a source failure,
- a dependency fallback that Serve does not keep,
- a failure of the kept base during a reuse,
- the stop of Serve.

A classification with another key releases the kept base before it prepares
a new one. In-flight work, such as a selected capture, can still hold an
older base until it ends. The kept capture stays within the
[base capture bound](./mokly-comparison-serving.md#base-and-head-capture).

When the kept base fails during a reuse, for example because a resource
changed since its first read or its bundle cannot load again, Serve releases
it. The same classification then prepares a new base once, and not more. A
failure of the head side or a cancelled reader keeps the kept base.

Decision: release the kept base with the state of Serve when Serve stops.
Rejected: a separate release step in the shutdown order, because it frees
nothing more. Rejected: an idle time limit, because the published
classification holds the same base while it is current. Decision: one new
preparation in the same
classification after a failure of the kept base. Rejected: an unavailable
result, because Changes would stay unavailable until the next edit.
