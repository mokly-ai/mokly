# Review Timing Records

Status: A `build` or `publish` with Changes does not emit `output.views` yet. Its `changes.classify` covers the base preparation and the view pass, with `review.base-tree` and `review.compare-views` under it. The [view pass progress and timings item](../../plans/follow-ups/view-pass-progress-and-timings.md) emits the spans and the records of this page for that build. A `build` or `publish` without Changes, and one whose base preparation makes Changes unavailable, still capture the head under `review.capture-side` and emit no `output.views`. The [head-only builds item](../../plans/follow-ups/head-only-builds-view-pass.md) runs their view pass.

These records use the schema and privacy rules in
[startup diagnostics](./mokly-timings.md#opt-in-timings). The
[core span table](./mokly-timings.md#core-spans) names each `review.*` stage
and what it measures. This page also defines the records of the pass span
`output.views`.

Review spans use the same session, role, and parent context as their caller:
under `changes.classify` in Serve, and under `output.write` in `build` and
`publish`. In Serve, [eager base preparation](./mokly-eager-base-preparation.md) runs its
source and validation work in its own root context, with the same session and
role. Its spans have no parent outside that work. So its
`review.base-extraction` and `review.base-dependencies` spans can start
before `changes.classify`. Capture and comparison spans stay under
`changes.classify` after the background pass, also when the classification
adopts the eager preparation.

Decision: eager spans use their own root context. Rejected: the context of
the head preparation attempt, because the eager work would then keep
`serve.ready` or `watch.action` open and delay its end record.

The `review.capture-side` span carries `side`, with `base` for the base
generation. Only Serve emits it, for the base capture under
`review.base-tree`. `build` and `publish` emit no `review.capture-side` span.

In every `build` and `publish`, the pass span `output.views` runs directly
under `output.write`. It covers the [view pass](./mokly-build-pass.md) and the
closing validation of each side. A build without Changes, and a build whose
base preparation makes Changes unavailable, run that pass with no base side. In
a build with Changes, `review.base-tree` covers the base preparation and runs
directly under `output.write`, before `output.views`. After a view pass with a
base side, `changes.classify` covers the catalogue-wide comparison and the work
after it, and `review.compare-views` runs under it with its `counts` record.
`output.stage` starts after `changes.classify` ends and covers the closing
writes.

The `counts` and `end` records of `output.views` carry these totals:

- the number of views, of head documents, and of base documents;
- the number of documents that took the render of the other side, and the
  number of rendered documents of each side;
- the summed milliseconds of head reads, of base reads, of comparisons, and of
  writes. The views of the pass overlap, so each sum can exceed `durationMs`;
- `leadViews`, the number of [lead reads](./mokly-build-pass.md#lead-reads)
  that the view pass started, also the lead reads of views whose slots waited
  in the window;
- `leadPeakBytes`, the highest charge of the lead buffer. This charge is an
  estimate, not measured RSS.

The `start` record gives 0 for `leadViews` and `leadPeakBytes`. In a view pass
with a base side, the `counts` and `end` records also carry these root totals:

- the [slot read limit](./mokly-build-pass.md#slot-read-limits) of each side
  at the start of the pass, and after its last growth;
- the number of growths of these limits;
- the number of root changes, in which a sidecar process ends and starts
  again in the source root of the other side;
- the summed sidecar milliseconds of each root;
- the milliseconds that the [window](./mokly-build-pass.md#window) stayed
  full.

Each root total is a named numeric total, as in every counts record. The
`render.cache` counts record of `output.views` follows the
[`render.cache` rule](./mokly-timings.md#core-spans).

Decision by Cal on 2026-12-04: one pass span, `output.views`, holds the view
pass of every build, with the totals and the root totals above. One span name
then holds the pass of every build, its sums split the pass into head reads,
base reads, comparisons, and writes, and its root totals show whether the slot
read limits leave the sidecars of one root idle. Rejected: the pass span
without the root totals, because it keeps no record of idle sidecars.
Rejected: `changes.classify` as the parent of all work of a build with
Changes, with `review.base-tree`, a pass span `review.view-pass`, and
`review.compare-views` under it, and `output.views` for the pass of a build
without Changes, because one pass then has two names. Rejected: a span for
each kind of work of each view in the pass, because their start and end
records add about 55,000 records on a large catalogue. Rejected: no pass span,
because the records then do not show the largest part of a build.

`review.base-tree` carries `action`: `prepare` for a new
base, and `reuse` when Serve reuses the kept base of the
[base lifetime rule](./mokly-base-preparation.md#serve-base-lifetime). A
reuse emits no `review.base-extraction`, `review.base-dependencies`, or
`review.capture-side` span. A repeated discovery for the same side, route, content
digest, and exclusion identity is a defect. A contained parse or selector failure in
`review.css-analysis` returns unresolved evidence with status `ok`; an
escaping error ends the span with `error`. The spans log no paths,
selectors, CSS, or document text.

Dependency `tier` is numeric: 1 for working dependencies, 2 for the base
installation, and 3 for fallback. A successful fallback has status `ok`.
Comparison counts cover the final view and document union. `changed` includes
added and removed views; `unchanged` and `ignoredOnly` are separate totals.
Only a completed comparison emits these counts. `review.base-tree`,
`review.base-extraction`, `review.base-dependencies`, `review.compare-views`,
and `output.views` start with error status and record `ok` only after
successful work. So a failure in the base preparation ends `review.base-tree`
with `error`. A base failure in the view pass or in its closing validation
ends `output.views` with `error`, also when the
[base failure policy](./mokly-base-preparation.md#shared-render-runtime)
makes Changes unavailable. A `review.base-extraction` lookup
without a build that finds no complete entry ends without an `action`.

In Serve, `build`, and `publish`, the `counts` and `end` records of
`review.compare-views` also carry `admittedViews`. It counts the compared
views that the comparison prepared from one document, after it proved equal
bytes and equal comparison metadata on both sides. Reused views do not count.

Only in Serve, `review.compare-views` also records the work of
[view comparison reuse](./mokly-comparison-reuse.md).
Its `end` record carries the fields below, also with status `error`, and so
does its `counts` record. Comparison counts include reused views.

- `reused` counts reused views, and `compared` counts compared views.
  `recordedReads` counts their proof reads, kept or newly recorded.
- `identitiesChecked` counts the identity checks of the proofs.
  `identityReads` counts the checks that asked a generation for an identity.
  `recordingIdentityReads` counts the identity reads of recording.
- `revalidationMs`, `recordingMs`, and `currentUsageMs` give the time of the
  proofs, of recording, and of current usage reads, in decimal milliseconds.
  Each sums the calls of all threads, so it can exceed `durationMs`. A proof's
  checked head read also gives current usage, so its time counts in both
  `revalidationMs` and `currentUsageMs`. Do not add these sums.
- `acceptedBytes` is the charge of the previously accepted comparisons, or
  zero. `candidateViews` and `candidateBytes` give the comparisons collected
  before any overflow and their logical charge, which can count shared
  evidence more than once. `retainedBytes` is the whole charge at the end,
  including attempts that still drain. `peakBytes` is the highest whole
  charge since Serve started. These charges are estimates, not measured RSS.
- `overflowed` is a boolean. It is `true` when the classification could not
  collect a complete set within the bound.

Decision: Serve reports the cost of proofs, recording, and usage reads.
Reuse counts alone were rejected, because they would hide the cost of proofs.

`review.capture-side` starts with status `error` and records `ok` only after
successful work. Completed captures emit counts, including a zero-view capture
when no input fits. `views` counts retained documents on `side`.
`uncapturedViews` counts documents that use that side's source fallback. These
counts sum to the number of documents on that side, including on reuse.
`encodedBytes` counts compressed document and CSS payloads. `retainedBytes` adds
the capture's metadata, closures, generated digests, route keys, and
conservative container charges. Each capture has its own 256 MiB bound beside
the render cache. These charges are not measured RSS. Serve can hold an
accepted capture while building its replacement.
