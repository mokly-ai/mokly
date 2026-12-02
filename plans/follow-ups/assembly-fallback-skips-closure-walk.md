# Output writes fallback renders that fail their walk

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the check of finding 2 in round 1 of the review
  of the branch `calummoore/remote-cache-feature-jkjb`. It is outside the
  scope, because `main` had the same gap at commit `0af02ed9a`, before the
  branch, and still has it at commit `3205652bf`.
- **Location:**
  - `crates/mokly-compare/src/capture_generation.rs:173`,
    `CapturedGeneration::render`, which reads a view that the capture dropped
    through `comparison_document`.
  - `crates/mokly-graph/src/session_render.rs:67`,
    `Session::read_comparison_document`. Line 70 checks the links of the
    composition through `CheckedArtifact::check`, and line 80 returns it.
    Lines 86-89, in `Session::retain_comparison_document`, skip the cache
    insert, the closure record, and the offer when the closure walk fails.
  - `crates/mokly-static/src/assembly.rs:91` and line 117, in
    `CatalogueAssembler::assemble`, where assembly writes the views and then
    copies the files of `public_files`.
  - `docs/protocol/mokly-public-closure.md`, section "Serve Reads And The
    Static Output", and `docs/protocol/mokly-export.md:127`, the rule of
    `--strict`.
- **Reason:** The gap is older than the branch that found it, and each option
  adds an error, a warning, or a change of output rules.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Build check:** the step of `build` and `publish` that renders and
    checks each view before any write, and keeps them in a bounded head
    capture.
  - **Assembly:** the step after the build check that writes each output file
    to a private folder, in `crates/mokly-static/src/assembly.rs`.
  - **Fallback composition:** the new composition of a view that renders
    again, because the head capture, the render cache, and the render store
    all lack it.
  - **Closure walk:** the check that follows the local references of a
    document and verifies that each target exists and may be published. Its
    files are the public closure of the document.
  - **Unsupported input:** an input that Mokly does not observe, such as the
    clock, random values, environment variables, or file reads
    (`docs/protocol/mokly-watch.md`, "Invalidation Through The Render Graph").
- **Background:**
  - The build check renders and checks each view before any output write.
    Assembly then reads each view again. A view that the head capture dropped
    comes from the render cache, then from the render store, and renders
    again only when neither holds it.
  - A render with unsupported inputs can give another composition each time.
    Its second composition can reference a file that the first did not.
  - Assembly writes the views first, at `assembly.rs:91`. It then copies the
    public files at line 117. `Session::public_files` lists the recorded
    closure files of each document key.
  - On `main` at commit `0af02ed9a`, `comparison_document` checked only the
    links of a fallback composition. So assembly wrote it without a closure
    walk, and copied only the files that the first render recorded.
  - Commit `049aee8d7` of the branch makes `build` and `publish` walk a fresh
    fallback composition before it enters the render cache, in
    `Session::read_comparison_document`. When the walk and the link checks
    pass, its files join the public closure, so assembly copies them.
  - A later change of the branch runs the link checks first, through
    `CheckedArtifact::check` in
    `crates/mokly-graph/src/session_checked_artifact.rs`. The walk then takes
    only a composition that passed them. A fallback composition whose links
    fail gives its link error to the read, so assembly fails the build.
  - When the links pass and the walk fails, lines 86-89 of
    `session_render.rs` skip the cache insert, the closure record, and the
    offer. The read still returns the checked composition, and assembly
    writes it.
  - The closure page says that `build` copies exactly the closure of its
    generation. The output table of `docs/protocol/mokly-export.md` says that
    `static/` holds the authored resources that the documents reference.
  - A failed walk of the first render fails the build, because
    `Session::finish_artifact` returns it as a `GraphError::Attempt`.
  - With `--strict`, a warning fails the build before any write. Assembly
    writes each output file as soon as it makes the file, so a warning that
    only assembly finds comes after writes.
- **Problem:** Assembly writes a fallback composition whose links passed and
  whose closure walk failed, with no error and no warning. Its document can
  reference a file that the output does not contain.
- **Impact if no action:** A published catalogue can show a broken image or
  style in a view with unsupported inputs, and nothing tells the user. A later
  build can give another result.
- **Root question:** What does static output do when a view renders again
  during output and its new composition passes its link checks but fails its
  closure walk?
- **Options:**
  - **A.** Fail the build with the walk failure of the fallback composition,
    as a failed walk fails the first render. Cost: a new build error, and a
    build that passed its check can fail in assembly. Effort: Small.
  - **B.** Write the composition with a build warning that names the view and
    the file that the walk could not reach. Cost: a new warning, and a change
    to the rule that `--strict` fails before any write, because assembly finds
    it after its first writes. Effort: Small.
  - **C.** State the limit: a view with unsupported inputs that renders again
    during output can reference a file that the static output lacks. It
    changes the closure rule of `docs/protocol/mokly-public-closure.md`. Cost:
    the output stays wrong, with no signal. Effort: Small.
  - **D.** Remove the second render in assembly with the disk capture of
    option B of `plans/follow-ups/head-capture-overflow-renders-twice.md`.
    Assembly then writes the checked first composition of each view. Cost:
    disk use that grows with the catalogue, and a view still renders again
    after a disk fault. Effort: Large.
- **Left out:**
  - One more render after a failed walk, because a render with unsupported
    inputs can fail again or differ again.
  - A copy of the files that the failed walk reached, because a failed walk
    can name a file that is missing or that the policy rejects.
- **Wider fix:** D. No second composition then reaches the output, apart from
  a render after a disk fault. A is the direct fix.
- **Previous examples:** Round 1 of the review of the branch, on 2026-12-02,
  found the same gap on the store side: a fallback composition reached the
  render store without a closure walk. Commit `049aee8d7` added the walk, in
  `Session::read_comparison_document` at lines 65-91 of
  `crates/mokly-graph/src/session_render.rs` in that commit.
- **Related:**
  - `plans/follow-ups/render-store-offers-unchecked-compositions.md`: the same
    fallback path. That item ties each store write to the exact checked
    composition.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: its option B is
    D here, and its option C makes fallback renders rarer.
  - `plans/follow-ups/serve-skips-offers-of-rerendered-views.md`: the same
    function, `Session::read_comparison_document`. Option A of that item
    brings the walk of a fresh composition to Serve. This item covers a fresh
    composition whose links pass and whose walk fails, so a change of that
    failure path here also changes what Serve does under that option.
  - `plans/follow-ups/page-write-window-head-of-line.md`: the same stream.
    `assembly.rs:91` calls `assembly_views::write`, which reads each view
    through `CapturedGeneration::render`. Option A here fails the build inside
    that stream, and option B of that item changes how the stream returns a
    failure, so the two changes must agree.
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same code. Its
    options compare the checks of `render` and `comparison_document`, and
    `CapturedGeneration::render` reaches the walk-failure path that this item
    changes.
- **Recommendation:** A. It gives the result that a single render of that
  composition gives. A failure fits the rule that a command fails only when
  its output would be wrong or unsafe, and here the output would lack a file
  that the document references. D protects the codebase best, because no
  second composition then reaches the output.
- **Action:** ask the user, because the recommended option A adds a new build
  error, and a new build error needs the approval of the user.
