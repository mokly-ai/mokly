# Reuse the marked post-compile scope reads across edits

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Category:** Performance.
- **Owner:** The performance orchestrator.
- **Added:** 2026-11-18, from the performance orchestrator's acceptance of the
  post-compile reads of marked Serve edit compiles, on branch
  `calummoore/mokly-absolute-paths-evidence-fix-zqzl`.
- **Location:** `packages/mokly/src/sidecar/bundle-recipe.ts:119` to line 128,
  `packages/mokly/src/sidecar/serve-edit-imports.ts:61`,
  `packages/mokly/src/sidecar/serve-edit-paths.ts:41` and line 104 to line
  116, `packages/mokly/src/sidecar/serve-edit-lookups.ts:36` (`mapped.accept`)
  and line 45 (`mapped.finish`),
  `packages/mokly/src/sidecar/config-inputs.ts:49` to line 63
  (`ConfigInputs.scope`), line 118 (`ConfigInputs.candidateInputs`), and line
  157 (`ConfigChain.read`),
  `packages/mokly/src/sidecar/physical-inputs.ts:97`
  (`PhysicalInputs.captureFile`),
  `packages/mokly/src/sidecar/physical-path-inputs.ts:44`,
  `packages/mokly/src/sidecar/mapped-selection.ts:46`, and
  `packages/mokly/src/sidecar/measurements.ts:5`.
- **Reason:** The performance orchestrator accepted these reads on each edit
  as a correctness cost of about 1.5%, so a reuse across edits waits for a
  measured later branch.

- **Terms:**
  - **Marked Serve edit compile:** a head compile that Serve requests with
    `capture: "serveEdit"` after it publishes its first state. It records no
    reuse evidence, and a later `serveEdit` request of the same process can
    reuse it under live checks alone.
  - **Scope read:** the reads of the configuration chain of one importer's
    folder that the post-compile pass makes for a marked compile.
  - **Mapped selection:** the place of the module that esbuild selected among
    the candidates of a `paths` mapping or a `baseUrl`.
  - **Live inputs:** the files, folder lists, and metadata whose change ends
    the reuse of a marked compile.
  - **Performance orchestrator:** the coordinating session of the Serve speed
    work of 2026-11-16 to 2026-11-24.
- **Background:**
  - Since the absolute paths fix of 2026-11-18, `bundleRecipe` runs
    `ServeEditImports.record` after each marked compile, in the timing phase
    `sidecar.bundle.mapped-lookups`, at
    `packages/mokly/src/sidecar/bundle-recipe.ts:119` to line 128. It calls
    `serveEditLookups` in `packages/mokly/src/sidecar/serve-edit-lookups.ts`,
    which reads the edges of the compile's metafile once. For each authored
    bare import, `ServeEditPaths.accept`, at
    `packages/mokly/src/sidecar/serve-edit-paths.ts:41`, reads the
    configuration chain of the importer's folder, places the selected module
    among the mapped candidates, and stages the earlier candidate folders and
    `package.json` candidates as live inputs.
  - Later merges added other work to the same phase. On 2026-11-20, #413
    added the package folder classification of `PackageFolderLookups`. On
    2026-11-24, #501 added the workspace lookup check `WorkspaceLookups.marked`.
    On 2026-11-27, #596 added `runtimeFiles`, `hasUnresolvedRequire`, and
    `runtimeBuilds`, at `bundle-recipe.ts:123` to line 125. So the span now
    times more than the scope reads.
  - In `serveEditLookups`, `mapped.accept` makes the scope reads of
    `ServeEditPaths`. `mapped.finish` makes its `stat` calls. The folder
    classification reuses those cached scopes. It reads a scope itself only
    when `ServeEditPaths` holds no scope for the folder, at
    `packages/mokly/src/sidecar/package-folders.ts:83`
    (`PackageFolders.lookup`).
  - One pass makes these reads:
    - The walk of `ConfigInputs.candidateInputs`, at
      `packages/mokly/src/sidecar/config-inputs.ts:118`. It starts at the
      importer's folder and goes up. It stops at the first folder outside the
      source root and the dependency folders that holds a configuration file.
    - In each folder of that walk, `PhysicalInputs.captureFile`, at
      `packages/mokly/src/sidecar/physical-inputs.ts:97`, checks the
      `tsconfig.json` and the `jsconfig.json` candidate. It makes an `lstat`
      of each component of each candidate path. It reads, hashes, and
      resolves with `realpath` each candidate that exists.
    - A parse of only the selected configuration file and its relative
      `extends` bases, in `ConfigChain.read` at line 157 of
      `config-inputs.ts`. Each base also gets the `lstat` calls, the read, the
      hash, and the `realpath` of `captureFile`.
    - The canonical path of each file of the selected chain, through
      `PhysicalInputs.canonicalFile` at
      `packages/mokly/src/sidecar/physical-path-inputs.ts:44`.
    - `realpath` probes of each candidate target, each extension candidate,
      and each TypeScript rewrite candidate, such as `.ts` for `.js`, in
      `mappedSelection` at `packages/mokly/src/sidecar/mapped-selection.ts:46`.
    - `stat` of each staged `package.json` candidate.
  - Each pass starts empty. `ServeEditPaths` keeps one scope map and one
    reader for one compile, at lines 104 to 116 of its file. `ConfigInputs`
    caches a scope only inside its reader, at
    `packages/mokly/src/sidecar/config-inputs.ts:49` to line 63. On
    2026-11-24, #501 moved the `extends` chain reader of `ConfigInputs` into
    `ConfigChain`, at line 157 of that file. Its cache of parsed chains also
    lasts one reader. So each edit repeats every read. A metadata read stays
    within 1 MiB for each file, the retained observations within 8 MiB, and
    the staged paths within the 8 MiB `EVIDENCE_LIMIT`.
  - A measurement before the CSS edge fix of the same branch compared commit
    `0fd6eced4` with `main` at `4614c4a90` in one real mokly-cloud fixture.
    It supplied the per-edit deltas of `catalogue.bundle`, the candidate
    minus `main`, for edit 1, edit 2, and edit 3, in that order:
    - six interleaved warm rounds: +24, +86, and +12 ms;
    - three interleaved rounds with an empty bundle cache: +19, +155, and
      -15 ms.
  - Overall, that is about +1.5% for each edit.
  - On 2026-11-16, the user asked to keep improving the speed and the
    reliability of Changes. The user gave the design decisions of that work
    to the performance orchestrator.
  - The performance orchestrator accepted this cost on 2026-11-18, under the
    user's delegation of 2026-11-16, as the cost of correct marked reuse. The
    pass scans only metafile edges, its caches last one compile, its reads
    stay within the bounds above, and the measured cost is about 1.5%. The
    absolute paths fix ships no cache across edits.
  - A reuse across edits must stay exact. It must see every configuration and
    candidate change: an edit of a readable relative base, a configuration
    that appears or disappears in a folder of the discovery walk, an absent
    candidate that appears, and a candidate that disappears.
  - The live inputs of a marked compile hold no `extends` base file today, as
    `plans/follow-ups/jsconfig-resolution-input.md` records. So a cache must
    not assume that the existing live inputs are enough to prove it current.
  - A chain with a package `extends` gets no scope read result, as
    `plans/follow-ups/package-tsconfig-extends-reuse.md` records. A cache
    changes nothing for it.
- **Task:**
  1. For each Serve edit of the `docs/mockups` catalogue, measure the work
     that each approach below can remove, and its share of the
     `sidecar.bundle` span.
     - Run `npx mokly serve --config mokly.config.json --debug-timings` from
       the repository root. It records `sidecar.bundle` and its child span
       `sidecar.bundle.mapped-lookups`.
     - The mapped span also times the other work above. No finer span
       exists, because `BundlePhase` in `measurements.ts` lists each phase.
     - In the measurement builds of `main` and of each candidate, add
       temporary phases for these timers:
       - Outer timers: time `mapped.accept` and `mapped.finish` in
         `serveEditLookups`, at
         `packages/mokly/src/sidecar/serve-edit-lookups.ts:36` and line 45.
         `mapped.accept` makes the scope reads. The two calls also select
         candidate paths with `mappedSelection`, stage lookups, and check the
         staged files on disk. Their sum is the most time that the selection
         reuse can save. In the build of the selection reuse, keep the outer
         timers around the whole selection of each import. They then also
         time the check of its observations.
       - Inner timer: inside the timer of `mapped.accept`, time
         `ServeEditPaths.scope`, at
         `packages/mokly/src/sidecar/serve-edit-paths.ts:104`. It times the
         configuration reads alone. Its sum is the most time that the scope
         cache can save. In the build of the scope cache, put it around the
         cache lookup and its check.
       - `mapped.accept` and `ServeEditPaths.scope` run once for each
         authored bare import. So sum each timer over the compile of each
         edit.
  2. Compare two exact approaches:
     - A cache of parsed scopes across edits, proven by digests. It keeps
       each parsed chain with the digest, the identity, or the absence of
       every file and folder that its reads observed, discovery included. It
       reuses a chain only while a complete check of those observations
       matches.
     - A reuse of the prior mapped selection of an import, only while every
       relevant configuration and candidate observation stays current. The
       pass then skips the scope read and the candidate probes of an
       unchanged import.
  3. Ship an approach only when it lowers the measured cost, keeps every
     selection exact, and the performance orchestrator approves it.
     Otherwise, record that the accepted cost stays.
- **Impact if no action:** Each Serve edit keeps the accepted cost of about
  1.5%, also when no configuration or candidate changed.
- **Needs:**
  - Release builds of `main` and of the candidate change, with matching
    sidecars.
  - The `docs/mockups` catalogue.
  - Timing records of the mapped span, of the outer timers of
    `mapped.accept` and `mapped.finish`, and of the inner timer of
    `ServeEditPaths.scope`.
  - The approval of the performance orchestrator.
- **Done when:** A recorded measurement compares, for each edit, the timer of
  the work that each approach removes, before and after its candidate
  change. For the scope cache, that is the `ServeEditPaths.scope` timer. For
  the selection reuse, it is the sum of the `mapped.accept` and
  `mapped.finish` timers. The performance orchestrator then ships one
  approach or records that the cost stays.
- **Related:**
  - [marked-request-walk-allocation.md](./marked-request-walk-allocation.md):
    the same mapped span. That item covers the shared request walk and the
    folder classification. Its no-new-cache rule conflicts with the cache of
    this task.
  - [marked-post-build-coherence.md](./marked-post-build-coherence.md): a
    shared cost, the `sidecar.bundle` span of a marked compile. Its options
    A, F, and G add their listing checks to that span after
    `sidecar.bundle.mapped-lookups` ends.
  - [jsconfig-resolution-input.md](./jsconfig-resolution-input.md): the same
    code, the configuration reads of
    `packages/mokly/src/sidecar/config-inputs.ts`. A cache cannot use the live
    inputs as its proof, because they miss `jsconfig.json` and bases such as
    `tsconfig.base.json`.
  - [package-tsconfig-extends-reuse.md](./package-tsconfig-extends-reuse.md):
    the same code, `ConfigInputs.scope`. A cache of scope reads changes
    nothing for a chain with a package `extends`, because that chain gets no
    scope read result.
  - [marked-package-entry-targets.md](./marked-package-entry-targets.md): the
    same live inputs, because its fix adds earlier entry folders that a reuse
    across edits must also keep current.
  - [marked-sibling-file-candidates.md](./marked-sibling-file-candidates.md):
    the same code, the live folder lists of a marked compile. Its fix adds no
    folder that a reuse of mapped selections must check.
  - [marked-hidden-basename-reuse.md](./marked-hidden-basename-reuse.md): the
    same `mappedSelection` probes, because its fix changes the rewrite
    candidates that a reuse of mapped selections must match.
  - [docs-text-errors-2026-12-01.md](./docs-text-errors-2026-12-01.md): the
    same code, the `sidecar.bundle.mapped-lookups` span.
    `docs/protocol/mokly-sidecar-timings.md` names only configuration reads
    and mapped candidates, while the span also times the workspace lookups.
