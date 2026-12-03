# View Comparison Reuse

Status: A root still names its own Storybook folder, so the configuration check uses the effective folder of each root. [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves the folder to the part.

Continuation of [Comparison Generation And Serving](./mokly-comparison-serving.md).

Serve keeps the view comparisons of one classification, its last accepted
classification, for the
[proven view reuse](./mokly-changes-serving.md#proven-view-reuse) of the next
classification. A classification is accepted when Serve has published its
`ready` state and no replacement or shutdown has cancelled the classification.
Each accepted classification replaces the kept comparisons with its own. A
failed, cancelled, or superseded classification leaves them unchanged. `build`
and `publish` keep no view comparison and compare every view.
Decision: only Serve keeps view comparisons, in memory. A cache on disk or one
shared across commands was rejected, because it adds persistent state beyond
one Serve process.
Decision: a failed or cancelled classification keeps the earlier comparisons.
Keeping them with the published Changes state was rejected, because an
`unavailable` state would drop them, and the next classification would compare
every view again.

Reuse never changes output. A classification that reuses comparisons
publishes the same bytes as a full comparison of the same inputs: the index,
the entry details, the generation files, and the snapshots. It reports the
same Changes, moved, and ignored-only counts, the same warnings, and the same
failure diagnostics. Reuse changes no cancellation, publication, or capture
rule of the [comparison serving contract](./mokly-comparison-serving.md) or the
[base and head capture contract](./mokly-comparison-capture.md).

The kept comparisons hold no document, no document tree, no resource bytes,
and no usage. They keep no base capture, no render generation, and no base
cache lease alive. Serve compares every view in full when it keeps no
comparison. It also compares every view in full when the base commit, the
selected base reference, the adopted configuration, or an effective comparison
setting differs from that of the kept comparisons.
The configuration check uses every part, each with its effective Storybook
folder, and omits [`storybook.url`](./mokly-storybook-links.md#the-storybook-url).

The kept comparisons and the comparisons that each running classification
collects share one fixed byte bound of at most 32 MiB. A cancelled
classification that still drains counts too. A comparison that several of them
share counts once. The collected comparisons never pass the bound. A
classification whose comparisons do not fit still publishes its complete
output. When Serve accepts it, Serve keeps no comparison, and the next
classification compares every view in full. This bound is separate from the
comparison store, the base captures, and the render cache.
Decision: the bound is a fixed byte count of at most 32 MiB, one eighth of the
render cache bound. A limit on the number of views was rejected, because it
does not bound bytes.
Decision: comparisons that do not fit are not kept at all. Keeping the views
that fit, or the earlier comparisons, was rejected, because Serve keeps either
every comparison of its last accepted classification or none.
