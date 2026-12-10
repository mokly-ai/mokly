# Nothing catches output that depends on checkout folders

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from round 3 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 402.
  It is the wider fix D of the finding check. D is blocked, because it adds
  a test for the class. The branch applied the direct fix A of the finding in
  commit `6a183eebf`. A fresh check of the item on the same day added the
  facts that it looked up and the related items.
- **Location:**
  - `tests/sidecar_vite_storybook_fonts.test.ts:223`, the test that builds
    the font fixture in two folders and compares two of its documents.
  - `tests/fixtures/storybook_vite_fonts.ts:17`, `fontFixture`, a Vite
    Storybook fixture with `@storybook/nextjs-vite` and a local font.
  - `tests/helpers/mokly_serve.ts:16-50`, `consumer`, which makes the folder
    of each fixture.
  - `crates/mokly-render/tests/integration/render_key_tests.rs:12`, the test
    that builds one fixture in two folders and compares its keys.
  - `examples/basic/mokly.config.json`, the example catalogue of option E.
  - `docs/protocol/mokly-rendering.md:166-167`
    ([Document Assembly](../../docs/protocol/mokly-rendering.md#document-assembly):
    "The document is serialized once.") and
    `docs/protocol/mokly-shell-delivery.md:70-73`, the rules that the check
    tests.
- **Reason:** A test for the class waits for the user, and the branch that
  found the class fixed only the names of local fonts.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Checkout folder:** The absolute path of the folder that holds one
    source tree. Changes reads the head from the working repository and the
    base from a separate folder.
  - **Changes:** The Mokly view that compares the rendered documents of a
    base commit with the documents of the working tree.
  - **Vite adapter:** The optional compile path that compiles JavaScript and
    transforms stylesheets through the project's own Vite setup.
  - **Document key:** `documentKey`, the hash of the inputs of one rendered
    document, in the catalogue index. The `deploymentId` of a build hashes
    the generated files, the document keys included.
  - **Test for the class:** A test that catches every case of a defect
    class. The `decisions-and-findings` skill of the shared skills lists
    such a test as a blocked option, so its choice waits for the user.
- **Background:**
  - Two rules forbid output that depends on the checkout folder:
    - `docs/protocol/mokly-rendering.md:166-167`
      ([Document Assembly](../../docs/protocol/mokly-rendering.md#document-assembly):
      "The document is serialized once.") says that identical inputs give
      identical bytes on every platform.
    - `docs/protocol/mokly-shell-delivery.md:70-73` says that the checkout
      folder is not an input of the document key. Two checkouts of one
      commit with equal installed dependencies give equal document keys.
      Builds of both checkouts with the same options and base commit give
      the same `deploymentId`.
  - Design call 26 of the Storybook work, made on 2026-11-18, applies the
    same reason to a story that cannot render. The failure reason that Mokly
    shows for it holds no absolute path.
    `docs/protocol/mokly-storybook-failures.md:152-155` states it as a
    decision.
  - The font plugin of `@storybook/nextjs-vite` names each `next/font/local`
    font `font-` and an MD5 hash of its sources. It does this at line 152 of
    `node_modules/vite-plugin-storybook-nextjs/dist/index.js`, version
    10.6.2. In development mode, lines 284-287 of that file join each font
    path with the working directory, so the hash holds the absolute checkout
    path.
  - Mokly kept those names in its class names and its CSS. So the same font
    at the same repository path got different names on the two sides of
    Changes. A comment-only edit of a screen module then listed the screen
    as changed.
  - On 2026-11-30, commit `6a183eebf` named each local font from the logical
    path of each font file and from the font options, in `portableLocalFont`
    at `packages/mokly/src/sidecar/storybook-vite-next-fonts.ts:100-138`.
    Its test "Next.js stories and screens deliver local fonts and produce
    equal documents across checkouts" builds the font fixture in two folders.
    Each build checks the bytes of the two font files, at lines 218-219.
    Between the two folders, it compares only the HTML and the inline CSS of
    two documents, at lines 226-233.
  - `consumer` in `tests/helpers/mokly_serve.ts:16-50` makes a new temporary
    folder for each fixture and links the workspace `node_modules` into it.
    So two fixtures share the installed dependencies, as the document key
    rule requires. `fontFixture` makes its folder through `storyProject` in
    `tests/fixtures/storybook_vite.ts:59-64`, which calls `consumer`.
  - On 2026-11-01, commit `3378cb3ba` made document keys and the
    `deploymentId` independent of the checkout folder. Before it, two builds
    of one commit of `examples/basic` from two folders differed in 549 of
    594 document keys. Its tests in
    `crates/mokly-render/src/_tests_/render_environment_paths_tests.rs`
    compare render environments, not generated files.
  - The test `equal_catalogues_in_two_checkout_folders_share_render_input_keys`,
    at `crates/mokly-render/tests/integration/render_key_tests.rs:12`, builds
    the `tests/fixtures/render-keys` fixture in two folders. It compares the
    render input keys only.
  - The cloud check `apps/mockups/scripts/check-determinism.mjs` compares
    every file of two builds of the cloud mockup catalogue. It runs as
    `test:determinism`, at `apps/mockups/package.json:17-18`. Both of its
    builds run in the same checkout.
  - No test builds one catalogue from two folders and compares every
    generated file.
- **Problem:** No test fails when a generated file depends on the checkout
  folder. The names of local fonts reached a review before a test caught
  them.
- **Impact if no action:** The next output that depends on the folder shows
  only in a review or in use. Changes then lists unchanged entries as
  changed, and two builds of one commit give different bytes.
- **Root question:** How do the tests catch a generated file whose bytes
  depend on the checkout folder?
- **Options:** The letter D follows the options of the review finding on
  local font names, on the source branch, and of its check. The branch
  applied A, the direct fix. B and C of that finding fix only the names of
  local fonts, so they are under **Left out**.
  - **D.** Add a two-folder byte check. Effort: Medium.
    - Build one Vite Storybook fixture from two source folders. Include a
      local font, a CSS Module, and an asset.
    - Make both folders with `consumer`, and build both with the same
      options and no base commit. Then the rules above require equal bytes.
    - Assert that each generated file has equal bytes.
    - It catches each output of that fixture that depends on the checkout
      folder, not only font names.
    - It adds one test with two builds of one fixture.
  - **E.** Run the same byte check over the example catalogue under
    `examples/basic`. Effort: Medium.
    - Its `mokly.config.json` does not turn on the Vite adapter. So it covers
      the default compile path, the renderer, PostCSS, and many kinds of
      entries.
    - It does not cover the Vite adapter, where the font names came from.
    - The catalogue renders hundreds of documents, so two builds of it cost
      more test time than D.
  - **F.** Build each fixture of the Vite and Storybook build tests in a
    second folder too, and compare every generated file. Effort: Large.
    - These are the 13 files under `tests/` whose names hold `vite` or
      `storybook` and that run a `build`: `sidecar_storybook_folders`,
      `sidecar_storybook_reads`, `sidecar_storybook_roots`,
      `sidecar_vite_assets`, `sidecar_vite_storybook_cli`,
      `sidecar_vite_storybook_fonts`, `storybook_failures`,
      `storybook_mock_source`, `storybook_mock_warning`,
      `storybook_preview_styles`, `storybook_renderer_styles`,
      `storybook_strict_build`, and `vite_build`, each with `.test.ts`.
    - It covers each feature that those fixtures hold, such as mocks, folder
      graphs, and env values.
    - It about doubles the build time of those tests.
- **Left out:**
  - B and C of the review finding on local font names. B keeps the names of
    Storybook and compares trusted font identities in Changes, and C waits
    for a font identity from Storybook. Both cover only the names of local
    fonts, not the class.
  - A guard that scans each generated file for the absolute path of the
    source root. It misses a hash of a path, such as the old font names, so
    it fails the goal.
  - One fixed path for every checkout, so that no output can depend on the
    folder. The two sides of Changes read their sources from two folders,
    and one shared path needs operating-system mounts that Mokly cannot use
    on every platform.
  - A check of keys only, such as the test at
    `crates/mokly-render/tests/integration/render_key_tests.rs:12`. The font
    names did not move the keys of an unchanged entry, so it misses them. D
    or E can start from that test and compare the generated files too.
  - Change nothing. The next case then shows only in a review or in use.
- **Wider fix:** D. It is a detection fix. It compares every generated file
  of one build, so each kind of file is in the check: documents,
  stylesheets, assets, and the index. F checks more inputs of the same kinds
  of file, at about twice the build time of those tests. No structural fix
  removes the checkout folder from every compile, because each side reads
  its own folder.
- **Previous examples:**
  - Commit `6a183eebf`, on 2026-11-30: local `next/font` names hashed the
    absolute checkout path.
  - Commit `3378cb3ba`, on 2026-11-01: document keys and the `deploymentId`
    hashed physical paths.
  - The review of 2026-11-25 of the branch
    `calummoore/storybook-track-f-failed-stories-omid`: the failure reason of
    a story that cannot render kept an absolute path after `<` and inside an
    `@fs` URL. `plans/follow-ups/sidecar-diagnostic-text-conversion.md`
    holds the cases that stay open in Vite diagnostics.
- **Related:**
  - `plans/follow-ups/mockup-determinism-rebuilds-in-same-checkout.md`: the
    same class, graded Medium too. Its option C adds a build of the cloud
    mockup catalogue in a moved checkout, which must match every file except
    the index, the deployment file, and the marker. That is E here for
    another catalogue. One helper that builds in two folders and compares
    every file can serve both checks.
  - `plans/follow-ups/fallback-keys-checkout-folder.md`: the same class. It
    records a fallback document key that still depends on the checkout
    folder for a linked Storybook preview. D catches that case only when its
    fixture links the preview folder.
  - `plans/follow-ups/sidecar-diagnostic-text-conversion.md`: the same
    class. Its open Vite diagnostic cases can put an absolute path or a home
    folder name into a failure reason. D catches them only when its fixture
    has a story that fails.
  - `plans/follow-ups/nextjs-vite-config-root.md`: the same code, the font
    test and `localFontRequest` in
    `packages/mokly/src/sidecar/storybook-vite-next-fonts.ts:79-97`. Its
    option B changes the directory from which Mokly builds the path of each
    local font. D then shows whether the font names and files still do not
    depend on the checkout folder.
  - [test-fixture-file-url-paths.md](./test-fixture-file-url-paths.md): a
    weak link, the same font fixture, `fontFixture` in
    `tests/fixtures/storybook_vite_fonts.ts`. That item converts each
    `URL.pathname` that a test fixture gives as a file path. When D here
    names one of its two folders with a space or a non-ASCII letter, D also
    finds that class. Neither item waits for the other.
  - [fixture-undeclared-package-imports.md](./fixture-undeclared-package-imports.md):
    options that interact, the same harness. D here makes both folders with
    `consumer`, which links the whole workspace `node_modules` at
    `tests/helpers/mokly_serve.ts:37`, so both folders share the installed
    dependencies. Option D there replaces that link with links to the
    declared packages only. Both folders must then still get the same
    packages, also `next`, which no manifest declares directly.
  - `plans/follow-ups/serve-head-reads-base-renders.md`: the effect of
    this class in Serve. A render that depends on its checkout folder can
    give other bytes on the base under an equal key, and Serve can then
    show that base render as a page of the working tree. A test here
    lowers the likelihood there. Neither item waits for the other.
  - [base-folder-outside-repository.md](./base-folder-outside-repository.md):
    a weak link, the same class. A base folder outside `repoRoot` gives
    absolute folder strings, so render keys of that setup depend on the
    checkout path. Neither item waits for the other.
- **Recommendation:** D. One fixture covers the outputs that hold a path or
  a hash of one, a local font, a CSS Module, and an asset, on the compile
  path where the font names came from. F best protects the codebase, at
  about twice the build time of each Vite fixture test.
- **Action:** ask the user, because D adds a test for the class, which the
  shared skills list as a blocked option.
