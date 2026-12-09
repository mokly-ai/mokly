# Root route failure shows an internal wrapper

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  Storybook support plan, while it applied the answer of 2026-12-01 to
  `plans/follow-ups/renderer-route-folder-path.md`.
  The primary orchestrator asked to record it, because `main` has the same
  gap.
- **Location:** The line numbers are those of the branch
  `calummoore/mokly-connect-580-a-structured-7nau` at `4c31c0cb8`, on
  2026-12-09.
  - `crates/mokly-render/src/failures.rs:27-87`, `RenderError::diagnostic`.
    Lines 36-41 map only `CssError::Runtime`, `CssError::Transform`, and
    `CssError::Asset`. Line 81 returns `None` for every other error.
  - `crates/mokly-css/src/error.rs:33-36`, `CssError::RootRoute`. Lines 38-52
    hold `CssError::Import` and `CssError::WorkspaceImport`, which also have
    no arm. `CssError::text` at lines 121-155 writes the text of each
    variant once, as fixed words and input values, and `Display` prints its
    joined text. Lines 129-134 hold the root route message, and
    `unresolved_import` at line 185 holds the shared start of the two import
    messages.
  - `crates/mokly-css/src/compiler.rs:66-70`, `Compiler::prepare`, which
    returns `CssError::RootRoute`. `portable` and `portable_segment` in
    `crates/mokly-css/src/paths.rs` hold the segment check.
  - The places that wrap the error in `RenderError::Css`:
    - `crates/mokly-render/src/bundle_styles.rs:137-209`, `prepare`, in the
      describe step.
    - `crates/mokly-render/src/bundle_style_roots.rs:122-130`,
      `stylesheet_closure`, which the describe step and the graph step call.
    - `crates/mokly-render/src/bundle_styles.rs:119-132`,
      `local_input_digest`, in the graph step.
    - `crates/mokly-render/src/postcss_nested.rs:96-98`, in the PostCSS
      step, for a missing `@import`.
  - The places that turn an error without a diagnostic into an internal
    error:
    - `crates/mokly-render/src/runtime_factories.rs:31-35`, in the describe
      step.
    - `crates/mokly-render/src/graph.rs:69-79`, in the graph step, with
      `GraphError::Internal` at line 73. Lines 157-158 call
      `local_input_digest`. Line 214 calls `module_styles::prepare`, which
      calls `prepare_roots` at `crates/mokly-render/src/module_styles.rs:65`.
    - `crates/mokly-render/src/postcss.rs:97-101`, in the PostCSS step.
  - `crates/mokly-catalogue/src/error.rs:75` and `:94`, the wrapper texts, and
    `crates/mokly-cli/src/build_output.rs:226-230`, which prints the wrapped
    text.
  - `crates/mokly-cli/src/render_errors.rs:253-267`, `css`, which prints the
    text of a `CssError`. For `RootRoute`, `Import`, `WorkspaceImport`, and
    `PostcssUnavailable`, lines 259-265 print the text of `CssError::text`
    without its leading tag. The CLI holds no copy of these messages.
  - The Changes outcome of an internal error:
    - `crates/mokly-cli/src/changes_policy.rs:24` and `:64` give an internal
      catalogue error and an internal graph error no outcome. Line 68 gives
      an internal stylesheet error of the graph step no outcome.
    - The `?` at `crates/mokly-cli/src/changes_diagnostics.rs:98` then returns
      `None`, and `crates/mokly-cli/src/build_changes.rs:132-136` fails the
      build with
      `BuildError::Comparison`.
  - `docs/protocol/mokly-imported-styles-errors.md:91`
    ([Build (`build-invalid`)](../../docs/protocol/mokly-imported-styles-errors.md#build-build-invalid)),
    the catalogued row
    "Root stylesheet route not portable", and `:116-117`
    ([Build (`build-invalid`)](../../docs/protocol/mokly-imported-styles-errors.md#build-build-invalid):
    the row "Missing or invalid local CSS `@import`"), the rows of a
    missing CSS `@import`.
  - `docs/protocol/mokly-imported-styles.md:95-101`
    ([Routes And Ownership](../../docs/protocol/mokly-imported-styles.md#routes-and-ownership):
    "Each route segment in the route form ..."), the portable segment
    rule, and `docs/protocol/mokly-base-preparation.md:94-108`
    ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
    "Historical runtime failures keep typed diagnostic codes ..."), the Changes
    outcome of a base failure.
  - Test homes: the test at `tests/static_imported_assets.test.ts:203-227`
    checks, at lines 223-226, the exact terminal text of a similar route failure for a file name with a space.
    `crates/mokly-cli/src/_tests_/changes_policy_tests.rs` checks Changes
    outcomes.
- **Reason:** The gap is on `main` from before the Storybook branch, it is a
  rare product bug of Medium severity, and its fix lies outside the files
  that the Storybook branch changes.

- **Source:** Implementation: track H, the user's answer of 2026-12-01 on
  the renderer route of a later folder graph.
- **Category:** Product bug.
- **Terms:**
  - **Portable segment rule:** the check that each segment of a route, the
    path at which Mokly delivers a bundled stylesheet, is URL-safe on every
    host.
  - **Root module:** a module whose imported CSS Mokly bundles into one
    stylesheet with its own route, such as the renderer or an entry module.
  - **Runtime diagnostic:** `RuntimeDiagnostic` in
    `crates/mokly-model/src/runtime_diagnostic.rs`, an expected failure with
    a category and the catalogued text, without internal crate prefixes.
  - **Describe step:** the step that bundles the JavaScript and the CSS roots
    and reads the entries, before the graph step prepares the documents.
  - **Changes:** the comparison of the head catalogue with the catalogue of a
    base commit, which a build and Serve show.
- **Background:**
  - `docs/protocol/mokly-imported-styles.md:95-101`
    ([Routes And Ownership](../../docs/protocol/mokly-imported-styles.md#routes-and-ownership):
    "Each route segment in the route form ...") says that each route
    segment starts with a letter, a digit, `_`, or `-`. Later characters can
    also be `.` or `~`. A Windows device name and a trailing dot are invalid.
    The code also accepts an `@` scope segment after `node_modules`.
  - The same lines say that a root module whose file or directory name
    cannot form a route fails with the catalogued message. The row at
    `docs/protocol/mokly-imported-styles-errors.md:91`
    ([Build (`build-invalid`)](../../docs/protocol/mokly-imported-styles-errors.md#build-build-invalid):
    the row "Root stylesheet route not portable") gives its exact text:
    `cannot deliver imported CSS for {module}: the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)`.
  - `Compiler::prepare` checks the route of each root and returns
    `CssError::RootRoute` with the root path.
  - The describe step bundles the CSS root of each entry module, each stories
    module, and each Storybook preview. It also bundles one renderer
    root for each renderer module that a part names, once even when several
    parts name the same module (`RendererRoots.modules` at
    `crates/mokly-render/src/renderer_copies.rs:17-18`), except under folder
    graphs (`RendererRoots` in
    `crates/mokly-render/src/renderer_copies.rs:13-74`).
    The core has done so since 2026-12-08, when each renderer module became a
    stylesheet delivery root, under folder graphs once for each graph whose
    documents link its copy. A folder graph is the Vite module graph of
    one setup, when the parts of the catalogue have several setups under the
    Vite adapter. A part is one product of a catalogue, with its own
    renderer, and the user chose parts on 2026-12-03, option E. A part's
    setup is the merged setup of its Storybook folder, or else the app setup
    of its base folder. Under folder graphs, the graph step bundles the
    renderer roots in `prepare_roots`, which `graph.rs:214` reaches through
    `module_styles::prepare` and its call at
    `crates/mokly-render/src/module_styles.rs:65`.
  - `RenderError::diagnostic` turns an expected failure into a runtime
    diagnostic. The callers report an error with a diagnostic as
    `CatalogueError::Runtime`, `GraphError::Runtime`, or `CssError::Runtime`,
    and the terminal then prints the catalogued text. An error without a
    diagnostic becomes an internal error.
  - The `mokly-graph` crate reports its own CSS failures as `GraphError::Css`,
    and `crates/mokly-cli/src/render_errors.rs:253-267` prints them correctly.
    The test `hash_in_module_path_keeps_its_stylesheet_root_and_reports_route_error`
    in `crates/mokly-render/src/_tests_/graph_tests.rs:26` covers only that
    path. It calls the graph step directly and skips the describe step.
- **Problem:**
  - `RenderError::diagnostic` has no arm for `CssError::RootRoute`. So a root
    module with a path such as `src/my cards/card.tsx` fails the describe
    step as an internal catalogue error. The terminal shows
    `[mokly/build-invalid] [mokly-catalogue/internal] runtime adapter failed: [mokly-render] [mokly-css/build-invalid] cannot deliver imported CSS for src/my cards/card.tsx: ...`,
    not `[mokly/build-invalid] cannot deliver imported CSS for src/my cards/card.tsx: ...`.
  - The graph step has the same gap. Under the Vite adapter, a configured or
    component-declared local stylesheet fails in `local_input_digest`. Under
    folder graphs, a renderer root fails in `stylesheet_closure`. Both become
    `GraphError::Internal` at `crates/mokly-render/src/graph.rs:73`, and
    the terminal shows the catalogued text after
    `runtime adapter failed: [mokly-render] [mokly-css/build-invalid]`.
  - In Changes, an internal error gets no outcome, so a base commit with such
    a root fails the whole build with a comparison error.
    `docs/protocol/mokly-base-preparation.md:98-100`
    ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
    the row "Configuration, build, bundle, render") requires
    "Changes unavailable: base validation failed" for a base build failure.
    Lines 108-109 say that internal failures remain comparison failures.
  - `CssError::Import` and `CssError::WorkspaceImport` also have no arm. A
    read of the code shows that a missing `@import` in the CSS of a root
    module takes the same path. In the PostCSS step,
    `crates/mokly-render/src/postcss.rs:97-101` turns it into
    `CssError::Internal`. No run reproduced these cases.
  - `main` has the same gap. Check it with
    `git show origin/main:crates/mokly-render/src/failures.rs`. On `main`,
    the describe step is `prepare` at
    `crates/mokly-render/src/bundle_styles.rs:137`, which bundles the roots
    through its call of `class_maps` at line 189.
  - The renderer route of a later folder graph first showed this gap for a
    Storybook folder path, such as `packages/@acme/ui/.storybook`. On
    2026-12-01 the user chose to escape each folder segment of that route
    that the portable segment rule rejects, as `x~` and the hexadecimal of
    its bytes. The section "Routes Of Later Graphs" of
    `docs/protocol/mokly-imported-styles-graph-routes.md` states the escape.
    A root module path that fails the portable segment rule still fails with
    `CssError::RootRoute`.
  - No test checks the terminal text of a root route failure in the describe
    step or the graph step. A read of the code shows the failure.
- **Impact if no action:** An author whose root module path has a space, a
  non-ASCII letter, or a trailing dot sees internal crate prefixes and may
  think that Mokly failed. A head build whose base has such a root fails,
  where Changes must report the base as unavailable.
- **Root question:** How does a build report each catalogued stylesheet
  failure of the `mokly-render` crate with its catalogued text?
- **Options:**
  - **A.** Add a `CssError::RootRoute` arm to `RenderError::diagnostic`. It
    returns a runtime diagnostic with the category `RuntimeCode::Build` and
    the catalogued text. Add regression tests for the terminal text in the
    describe step and the graph step, and for the Changes outcome of a base
    failure. Cost: the arm adds a second copy of the root route words, beside
    `CssError::text` at `crates/mokly-css/src/error.rs:129-134`.
    `CssError::Import` and `CssError::WorkspaceImport` keep the gap. Effort:
    Small.
  - **B.** Add one method in `crates/mokly-css/src/error.rs`, such as
    `CssError::diagnostic`, that returns an optional runtime diagnostic:
    - It matches every variant, with no catch-all arm. So a new variant must
      choose its diagnostic.
    - `Runtime` returns its diagnostic. `RootRoute`, `Import`,
      `WorkspaceImport`, `Asset`, and `Transform` return `RuntimeCode::Build`
      and the catalogued text. `Internal` and `PostcssUnavailable` return
      `None`, because they have no catalogued row.
    - `CssError::text` at `crates/mokly-css/src/error.rs:121-155` already
      writes the words of each message once, as a `MessageText` of fixed
      words and input values, and `Display` prints its joined text. The
      method takes each catalogued message from the same code without the
      crate tag, for example from a private function that `text` and the
      method share. `RenderError::Dependency` already uses this form: its
      `#[error]` at `crates/mokly-render/src/error.rs:75-78` and its arm at
      `crates/mokly-render/src/failures.rs:61-66` both call
      `DependencyFailure::message`.
    - The `Self::Css` arms of `RenderError::diagnostic` call the method. So
      the describe step, the graph step, and the PostCSS step all report the
      catalogued text.
    - `css` in `crates/mokly-cli/src/render_errors.rs:253-267` holds no copy
      of a catalogued text. It prints the text of `CssError::text` without
      its leading tag. It can stay, or print the diagnostic of the method
      for the catalogued variants.
    - Add regression tests for a root route failure in the describe step and
      the graph step, for a missing `@import`, and for the Changes outcome of
      a base failure. Each terminal test checks the exact line, as
      `tests/static_imported_assets.test.ts:223-226` does.
    - The runtime diagnostic holds its message as a `MessageText`, so the
      words of each catalogued text stay fixed parts. Only the path, the
      stylesheet, the specifier, and the package are input. A short secret,
      such as the connect code `e`, does not change the words.
    - Cost: one more method, which each new variant of `CssError` must fill.
    - Effort: Small.
- **Left out:**
  - Change nothing: `docs/protocol/mokly-imported-styles.md:95-101`
    ([Routes And Ownership](../../docs/protocol/mokly-imported-styles.md#routes-and-ownership):
    "Each route segment in the route form ...") requires
    the catalogued message, so this fails the goal.
  - A new `CatalogueError` variant that carries the `CssError`:
    `mokly-catalogue` would then depend on `mokly-css`, the graph step still
    needs its own fix, and B gives the same text with no new dependency.
  - A CLI that unwraps the internal error and prints its CSS source:
    Changes still gives an internal error no outcome, so a base failure still
    fails the build.
  - The route escape of option D of
    `plans/follow-ups/route-naming-strategy-review.md`: the user has not
    chosen it, and it leaves the missing `@import` case.
- **Wider fix:** B. One exhaustive mapping in `mokly-css` makes each new
  `CssError` variant choose its diagnostic, and it leaves one copy of each
  catalogued text.
- **Previous examples:** Commit `c345aa04a` of 2026-11-27 added
  `CssError::WorkspaceImport`. The exhaustive matches made it add the text
  copy in `crates/mokly-cli/src/render_errors.rs` and the Changes outcome in
  `crates/mokly-cli/src/changes_policy.rs`. The catch-all arm, now at
  `crates/mokly-render/src/failures.rs:81`, let it skip
  `RenderError::diagnostic`. The `RootRoute` gap dates from commit
  `d935e6a66` of 2026-10-25, which rebuilt the backend in Rust.
- **Related:**
  - `plans/follow-ups/route-naming-strategy-review.md`: the same cause. Its
    options B and D give every source path a route, so a root module could
    no longer fail the portable segment rule. Its answer can remove the root
    route failure. B here still covers the missing `@import` case.
  - `plans/follow-ups/library-texts-still-print-as-input.md`: a weak link,
    the same wrapped text. That item keeps the text of a boxed adapter
    failure, such as `runtime adapter failed: [mokly-render] ...` in the
    Problem here, as one input part. B here gives these stylesheet failures
    a runtime diagnostic, so they no longer reach the terminal through that
    boxed failure. Neither item waits for the other.
  - `plans/follow-ups/dot-route-loses-extension.md`: the same code. Both
    items read the route check of `Compiler::prepare`, at
    `crates/mokly-css/src/compiler.rs:53-70`. Its option C changes the route
    form that this check tests, and B here changes how a failure of the
    check reaches the terminal. Neither item waits for the other.
  - `plans/follow-ups/producer-sentences-keep-second-copies.md`: the same
    class and the same `RenderError::diagnostic`. That item gives each
    producer sentence one copy. Option A here adds a second copy of the root
    route words, and option B here keeps one. Neither item waits for the
    other.
- **Recommendation:** B. It fixes each catalogued stylesheet failure of the
  `mokly-render` crate and leaves one copy of each text.
- **Action:** fix after merge, apply B, because the gap predates the
  Storybook branch on `main`, and a rare product bug of Medium severity
  waits for a separate branch.
