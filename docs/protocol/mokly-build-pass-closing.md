# Build View Pass Closing Work And Failures

Status: A build without Changes does not run this closing work after a view pass yet. It still validates every head view in a head capture before any write, and so does a build whose base preparation makes Changes unavailable. The head-only builds item (`plans/follow-ups/head-only-builds-view-pass.md`) moves that validation into the view pass and this closing work.

This page continues the [build view pass](./mokly-build-pass.md) with the work
after the view pass and the failures of a build, with or without Changes.

## Closing Work

After the view pass, the build runs its closing work in this order:

1. The closing validation of each side that the build has. It reports view
   failures in [route order](./mokly-comparison-capture.md) and runs the
   checks that need every view, such as the
   [link validation](./mokly-link-validation.md) across views. Head failures
   take precedence over base failures.
2. After a view pass with a base side, the catalogue-wide comparison. It
   computes CSS attribution, the affected consumers, the entry classification,
   and the Changes result from every view comparison.
3. After a view pass with a base side, the release of idle sidecars. The build
   ends each idle sidecar. A later request that uses one of those slots starts
   a new process. Serve keeps its sidecars. So does a build whose view pass has
   no base side: a build without Changes, and a build whose base preparation
   makes Changes unavailable.
4. The remaining writes: the files that need every view, such as the public
   files, the [family files and historical files](./mokly-entry-details.md#files)
   with their usage lists, the index, and the ownership marker.
5. The strict check. With `--strict`, a counted
   [build warning](./mokly-build-warnings.md#strict-mode) fails the build. It
   comes after the remaining writes, because the family files give warnings
   too.
6. The input check and installation.

A failed strict check removes the private stage, so the output directory and
the published catalogue stay unchanged.

## Failures

A head failure fails the build, with or without Changes. A failed
[lead read](./mokly-build-pass.md#lead-reads) is a head failure too. After the
first head failure, the view pass starts no more base reads and writes no more
files. It still renders and validates every other head view, so that the
closing head validation reports every head failure.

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
