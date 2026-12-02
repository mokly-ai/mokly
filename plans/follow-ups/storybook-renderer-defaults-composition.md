# The renderer defaults repeat or miss the story

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of `plans/storybook-support.md`: the two new problems of the check of finding 502 outside the scope.
- **Location:** `packages/mokly/src/sidecar/story-reader.ts:81-88`, where `readStories` gives the annotations of a preview to `setProjectAnnotations` of `@storybook/react`. `packages/mokly/src/sidecar/story-setup.ts:10-25`, the `previewSetupHooks` function. `packages/mokly/src/sidecar/plugins.ts:160-173`, where the esbuild path keeps only `react` and `react-dom` external. `packages/mokly/src/sidecar/vite-external.ts:27-56`, the `viteExternalResolver` function, through which the Vite adapter loads installed packages natively. `tests/sidecar_vite_storybook.test.ts:46-60`, the test `React renderer setup runs before a plain preview's beforeAll`. `node_modules/@storybook/react/dist/index.js:30-49`, `setProjectAnnotations` and `INTERNAL_DEFAULT_PROJECT_ANNOTATIONS`. `node_modules/@storybook/react/dist/_browser-chunks/chunk-64GECWYS.js:13-30`, `__definePreview`. `docs/protocol/mokly-storybook-setup.md:11-12` and `:49-51`, section "Setup Before Render".
- **Reason:** The review that found these gaps covered only the fixes of an earlier review. The double composition and the bundled copy of `storybook/test` were in the code before those fixes.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Renderer defaults:** the default project annotations of the React
    renderer, `INTERNAL_DEFAULT_PROJECT_ANNOTATIONS` of `@storybook/react`.
    They hold its decorators, its argTypes enhancers, and its `beforeAll`
    hook.
  - **`definePreview` preview:** a preview file that exports the result of
    `definePreview`, for CSF Factories. A plain preview exports its settings
    directly.
  - **`storybook/test`:** Storybook's testing module. The renderer's
    `beforeAll` hook sets its event, async, and timer wrappers for React.
- **Background:**
  - The setup page says that the sidecar runs the loaders and the hooks "as
    Storybook's portable stories do", at
    `docs/protocol/mokly-storybook-setup.md:11-12`. The setup runs each
    `beforeAll` hook that Storybook composes for the preview, at lines
    49-51.
  - `setProjectAnnotations` of `@storybook/react` sets the renderer defaults
    as Storybook's default project annotations, and then composes the
    annotations that it gets, at `node_modules/@storybook/react/dist/index.js:30-34`.
  - `__definePreview` adds the renderer's preview annotations as addons, at
    `chunk-64GECWYS.js:13-30`. So the composed annotations of a
    `definePreview` preview already hold the renderer defaults.
  - `readStories` gives `setProjectAnnotations` the composed annotations of a
    `definePreview` preview, or the module of a plain preview, at
    `story-reader.ts:81-88`.
  - On the esbuild path, only `react`, `react-dom`, and their subpaths stay
    external, at `plugins.ts:160-173`. esbuild bundles each other package
    that a story imports, `storybook/test` included. The sidecar loads
    `@storybook/react` and the setup hooks from the installed packages.
  - Under the Vite adapter, installed packages load natively, through
    `vite-external.ts:27-56`. So a story and the renderer's hook share one
    copy of `storybook/test`.
  - The commit `fix(sidecar): run renderer setup` of 2026-12-01 added the
    renderer defaults to the setup hooks of a plain preview. Its test, at
    `tests/sidecar_vite_storybook.test.ts:46-60`, reads the wrappers in a
    preview hook under the Vite adapter.
- **Problem:**
  - For a `definePreview` preview, the project composition adds the
    renderer defaults a second time. An in-memory probe with Storybook 10.6.2
    composed `__definePreview({})`: its composed annotations had three
    decorators, and the project of `setProjectAnnotations` had five. The
    probe found no visible effect.
  - On the esbuild path, a story reads its own bundled copy of
    `storybook/test`, which no renderer hook configures. This comes from a
    read of the code. Nobody ran it. A loader that reads the wrappers with
    `getConfig()` then sees the defaults of `storybook/test`, where Storybook
    gives the React wrappers.
- **Impact if no action:** A decorator of the renderer can run twice around
  each story of a `definePreview` preview. On the esbuild path, story code
  that uses Testing Library's settings runs with other settings than in
  Storybook.
- **Root question:** How does each story get the renderer defaults exactly
  once, in the copy of `storybook/test` that the story itself loads, as
  Storybook's portable stories do?
- **Options:**
  - **A.** Fix each place:
    - For a `definePreview` preview, compose the project without a second
      copy of the renderer defaults, because its composed annotations hold
      them. For example, clear Storybook's default project annotations before
      Mokly composes such a project.
    - On the esbuild path, keep `storybook` and its subpaths external, as
      `react` and `react-dom` are. A story and the renderer's hook then load
      one copy of `storybook/test`.
    - Add a test that counts the decorators of a story of a `definePreview`
      preview, and an esbuild case of the renderer setup test.
    - Cost: one more external package on the esbuild path. Its resolution
      joins `compiled.peers`, which the generation reads at
      `packages/mokly/src/sidecar/compiled.ts:66-73`. The bundle records each
      peer resolution in its reuse evidence, at `bundle-recipe.ts:160`, and
      the `reuse` function checks that evidence before it reuses a bundle, at
      `compiled.ts:139`. Storybook 10 ships ES modules only, so the bundle
      must load it as one.
    - Effort: Medium.
  - **B.** Give the composition and the setup one ordered list of annotation
    sources for each folder: the core annotations, the renderer defaults
    once, and the preview module, or the addons and the settings of a
    `definePreview` preview. Compose the stories with Storybook's core
    composition from that list, and read the setup hooks from it. Keep the
    esbuild change of A. Cost: Mokly owns Storybook's composition order for
    both kinds of preview, and it must stop `setProjectAnnotations` from
    adding the core annotations and the defaults twice. Effort: Medium.
- **Left out:**
  - Run the renderer's hook against the bundled copy of `storybook/test`.
    Mokly would need to reach a module inside each bundle, and A gives the
    same result with one external package.
  - Bundle `@storybook/react` into the story bundle. It changes how Mokly
    selects the renderer of each folder.
  - State the two limits in the guide only. It fails the goal.
- **Wider fix:** A. Storybook's own composition then holds the renderer
  defaults once, and one copy of each Storybook module serves the story and
  the setup. A keeps `previewSetupHooks`, the list of hook sources that
  Mokly keeps by hand and that once missed the renderer's default hook. B
  makes that list serve the composition too. Option A of
  `storybook-setup-failure-process-replacement.md` removes the list.
- **Previous examples:** The setup list of a plain preview missed the
  renderer's default hook, until the commit
  `fix(sidecar): run renderer setup` of 2026-12-01.
- **Related:**
  - [storybook-setup-failure-process-replacement.md](./storybook-setup-failure-process-replacement.md):
    the same code. Its option A lets Storybook choose the setup hooks, and
    its option F runs the combined hook of the composed `definePreview`
    preview, because the project holds the renderer defaults twice. A fix
    here can change which combined hook F runs.
  - [storybook-render-listener-leak.md](./storybook-render-listener-leak.md):
    a weak link, the same `setProject` call at `story-reader.ts:86-87`.
    Neither item waits for the other.
  - [storybook-setup-before-describe.md](./storybook-setup-before-describe.md):
    a weak link. A here changes the composition that `describe` uses, and B
    changes the source of the setup hooks that its options C and E run at
    `describe`. Neither item waits for the other.
  - [esbuild-retained-worker-react.md](./esbuild-retained-worker-react.md):
    the same class, under A. A makes `storybook` an external peer of the
    esbuild path, as React is, and a retained worker keeps an old copy of
    such a peer.
  - [fixture-undeclared-package-imports.md](./fixture-undeclared-package-imports.md):
    options that interact, the same `storybook/test` import. A here keeps
    `storybook` external on the esbuild path, so each compiled fixture then
    loads `storybook/test` from the installed packages. No manifest declares
    `storybook` directly. Option D there gives compiled fixtures only the
    declared packages, so D must declare `storybook`, or the esbuild test of
    A fails. D already lists `storybook` among the imports that it declares
    or replaces, so neither item waits for the other.
- **Recommendation:** A. It removes the second copy where Mokly adds it, and
  it gives a story and the setup one `storybook/test`, at the same Medium
  effort as B. It adds no second list of Storybook's sources that Mokly
  keeps in Storybook's order, which B adds for the composition.
- **Action:** fix after merge, apply A, because the probe found no visible
  effect of the second copy, and the bundled copy matters only to story code
  that reads Testing Library's settings on the esbuild path.
