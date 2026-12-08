# Vite watch test sends full bundle params

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-28, from review round 1 of the branch
  `calummoore/storybook-track-e-storybook-folders-87sk`, outside the scope,
  from the finding check of finding 104.
- **Location:** `tests/sidecar_vite_incremental.test.ts`, the
  `setup: fixture.params` field of the `transformViteCss` call in the two
  tests "Vite dispatches each watched change once to a watchChange" and
  "Vite dispatches each watched change once to a configureServer listener".
  The field was at line 68 when the review found it, and at line 112 on
  2026-12-08.
- **Reason:** The two tests predate the branch that found them, and that
  branch does not change them.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Vite setup:** The Vite configuration and plugins that compile the
    files of a part: the merged setup of its Storybook folder, or else the
    app setup of its base folder. A sidecar opens one setup for each
    distinct setup of the parts of a request, and keys each setup on the
    settings of the request.
  - **Stylesheet transform request:** The `transformViteCss` request. Its
    `setup` field holds the side's `bundle` settings for the Vite setup.
- **Background:**
  - The `transformViteCss` row of the methods table in
    `docs/protocol/mokly-sidecar.md` says that the setup is the side's
    `bundle` settings with empty entry and stories file lists.
  - The core builds that setup with no source files, at
    `crates/mokly-render/src/vite_stylesheets.rs:50`, through
    `crates/mokly-render/src/bundle_inputs.rs:60-105`. So it carries empty
    `entryFiles`, `storiesFiles`, and `fileParts`, the map of each file to its
    part. It keeps `parts`, each part with its renderer, its Storybook folder,
    and its base folder `dir`, as a compile request does.
  - The Vite setup key leaves out `entryFiles`, `storiesFiles`, `fileParts`,
    `evaluation`, `instanceNameProps`, and `viteInputs.rebuildFiles`, at
    `packages/mokly/src/sidecar/vite-context.ts:118-140`. So today the full
    params and the core's stylesheet setup give the same setup key.
  - When the setup key of a request differs from the open setup, the sidecar
    answers `fresh-worker-required`. The pool then replaces the worker and
    retries, and the new worker loads the setup again.
  - The two tests alternate compiles and one stylesheet transform request,
    and they check that each watched change reaches the plugin once. They
    send `setup: fixture.params`, the full bundle params of the compile.
    `reviewFixture` builds these params at
    `tests/fixtures/vite_review.ts:50-60`. They keep `storiesFiles: []`
    from `viteFixture`, at `tests/fixtures/vite/support.ts:56-62`, set
    `entryFiles` to `["src/review.mockup.ts"]`, and keep the `fileParts`
    that `bundleParams` in `tests/helpers/sidecar.ts:100-120` computed for
    the earlier entry list, `{ "src/screen.mockup.tsx": 0 }`. So against the
    core's stylesheet setup, only `entryFiles` and this leftover `fileParts`
    entry differ.
  - On 2026-11-28 a review found that the map of Storybook folders in the
    bundle params gave the two request kinds different setup keys. The
    branch that found it fixed the key. It also added a test to the same
    file that builds the stylesheet setup as the core does: the fixture
    params with empty `entryFiles` and `storiesFiles`. On 2026-12-08 the
    configuration parts work deleted that map from the bundle params, and
    gave each part its Storybook folder. The test, "Vite keeps one setup for
    a story bundle, a stylesheet, and an added story", now also sends empty
    `fileParts`.
- **Problem:** The stylesheet request of these tests carries the entry list
  of the compile and a leftover entry of the file map, but the core's
  request carries both empty. So the tests cannot catch a setup key difference
  between the two request kinds.
- **Impact if no action:** A later change that gives the two request kinds
  different setup keys passes these tests. Serve then restarts the Vite
  worker on each alternation, and the tests do not show it.
- **Root question:** How do the tests send the stylesheet transform request
  that the core sends?
- **Options:**
  - **A.** In these tests, build the stylesheet setup as the core does: the
    fixture params with empty `entryFiles`, `storiesFiles`, and `fileParts`.
    Effort: Small.
  - **B.** Add one fixture helper that returns the core's stylesheet setup for
    a set of bundle params. Use it in these tests and in each other test that
    sends `transformViteCss`. `tests/` holds 21 `transformViteCss` calls in 12
    files: the call of these two tests at
    `tests/sidecar_vite_incremental.test.ts:111`, and 20 others. Each other
    call must be read to see whether it sends a setup on purpose. Effort:
    Medium.
- **Left out:** Generate the request in the Rust core for the tests. It needs a
  new fixture across the two languages for one field set, and A and B send
  the same fields.
- **Wider fix:** B. One helper gives every test the core's stylesheet setup,
  so a new test does not send the full params again.
- **Previous examples:** The setup-key split of 2026-11-28: the map of
  Storybook folders in the bundle params gave a compile and a stylesheet
  transform request different setup keys. Its fix merged with #664, in
  commit `e7631becf`, with the test "Vite keeps one setup for a story
  bundle, a stylesheet, and an added story".
- **Related:**
  - [vite-config-request-kind.md](./vite-config-request-kind.md): the same
    request. Its options C and D change the lists of the `transformViteCss`
    setup, so the helper of B here must build the setup that the answer
    there gives. Neither item waits for the other.
  - [vite-entry-list-stale-imports.md](./vite-entry-list-stale-imports.md):
    the same setup key in `packages/mokly/src/sidecar/vite-context.ts`.
    That item covers a reused setup whose entry list changes, which these
    tests would catch only when they send the core's setup. Neither item
    waits for the other.
  - [bundle-file-parts-completed-per-reader.md](./bundle-file-parts-completed-per-reader.md):
    the same leftover `fileParts`. The Vite fixtures that copy the params of
    `viteFixture`, `reviewFixture` included, send an entry module that the
    leftover map leaves out, so the sidecar gives it the first part by its
    fallback. That item moves the fallback to the places where a `bundle`
    request enters the sidecar. The helper of B here changes the same test
    requests. Neither item waits for the other.
- **Recommendation:** B. It fixes these tests and keeps later tests from the
  same mistake. It costs more than A, because each other call must be
  checked, but A leaves the 20 other calls free to repeat the mistake.
- **Action:** fix after merge, apply B, because the two tests predate the
  branch that found them, and B also reaches other test files.
