# Comparison In Build And Publish

Continuation of
[Comparison Generation And Serving](./mokly-comparison-serving.md).

`build` writes one complete comparison into the output directory unless
`--no-changes` is given: it resolves the merge base once, renders both
sides through the render graph, classifies every entry and view, and writes
the generation beside the index, whose `comparisonUrl` names it and whose
`changesStatus` is `ready`. A static host serves the generation as plain
files. The [static delivery contract](./mokly-export-delivery.md) owns the
hosting rules, and a generation URL is never rewritten to another generation.
The viewer fetches and validates snapshot documents under the generation and
presents them in script-disabled frames; it never loads them as frame URLs.

A base whose sources fail the current validation makes Changes unavailable:
the build completes with
`comparisonUrl: null`, `changesStatus: "unavailable"`, no generation, and the
diagnostics in the terminal. A repository that cannot resolve the base ref or
the merge base fails `build` and `publish` with `git-failed` under the
[terminal errors contract](./mokly-terminal-errors.md). A comparison that
fails for another reason fails
the build before its output transaction writes, so the output directory is
unchanged. A build with `--no-changes` writes no generation and no removed entry, and
its `changesStatus` is `disabled`.

`publish` builds into its own directory outside the repository and uploads the
generation with the rest of the output through the
[upload exchange](./mokly-upload-exchange.md). A published catalogue serves
one generation until the next publication replaces it. Refresh and retry in a
built or published catalogue fetch the same generation. Only a new build and
deployment changes the comparison; a tab that meets a different
`deploymentId` performs a full page load under the
[identity rule](./mokly-shell-delivery.md#identity).
