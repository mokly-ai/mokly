# Shared previews deliver the first folder's CSS

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 203, with the two new problems of its check.
- **Location:** `crates/mokly-render/src/bundle_style_roots.rs:184-191`, in the `scan` function, where each preview root gets its folder. `crates/mokly-css/src/types.rs:21`, the `vite_folder` field of a stylesheet root, `:63-68`, the `route_prefix` method, and `:121`, the `Bundle` type. `crates/mokly-graph/src/styles.rs:87-102`, the `roots` function, which keeps the first root of each key at `:97-99`. `crates/mokly-graph/src/stylesheet_routes.rs:79-94`, the `module_links` method. `crates/mokly-render/src/stylesheets.rs:145-182`, the `scan_roots` function. `crates/mokly-graph/src/graph.rs:126-131`, where the stylesheet bundles give the watch inputs, and `:174-195`, where they give the protected sources. `crates/mokly-css/src/compiler.rs:56-63`, the route of a root, in the form that names the setup of a route prefix. `crates/mokly-graph/src/stylesheet_keys.rs:55-62`, where the route enters the stylesheet key only for a route prefix. `crates/mokly-graph/src/stylesheet_routes.rs:72`, where the module routes are keyed by the module path alone. `docs/protocol/mokly-vite-adapter-folder-graphs.md:46` and `:67-68`, section "The Graph Of Each File". `docs/protocol/mokly-imported-styles-graph-routes.md:10-58`. `tests/storybook_folder_graph_renderer_links.test.ts`. The line numbers are those of the working tree of the branch `calummoore/mokly-config-parts-jx9q` on 2026-12-08.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`, and it merged as #664 on 2026-12-03. The protocol requires each folder graph to transform the CSS of its own preview, but it gives no delivery route for two sheets from one preview file, so each option adds a requirement.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Part:** one product of a catalogue, with its own base folder, roots,
    renderer, and Storybook folder. A flat configuration is one part. The
    user chose parts on 2026-12-03, option E, "parts as the unit of setup".
    Each part has one Vite setup: the merged setup of its Storybook folder,
    or else the app setup of its base folder.
  - **Folder graph:** the modules that Mokly compiles with one Vite setup,
    when the parts of the catalogue have two or more setups, such as two
    Storybook folders. Parts that share a setup share its graph.
  - **Preview file:** the selected `preview.*` file of a Storybook folder. The
    stylesheets that it imports style the stories of that folder.
  - **Stylesheet root:** one delivered stylesheet bundle, such as the
    renderer, a preview file, or an entry module, with its CSS closure.
  - **Route prefix:** the setup that the route of a later graph's renderer
    sheet names. `route_prefix`, at `crates/mokly-css/src/types.rs:63-68`,
    gives a `ViteRouteSetup`, at `:72-78`: the Storybook folder of a
    Storybook setup, or the base folder of an app setup. The route of a
    Storybook folder, such as `packages/ui/.storybook`, is
    `styles/packages/ui/dot-storybook/`. The route of an app setup names its
    base folder and `vite-app`, such as `styles/apps/site/vite-app/`, or
    `styles/x~/vite-app/` for the repository root. Only the renderer root of
    a later graph has a route prefix.
  - **Protected sources:** the inventory of source files of the catalogue,
    in `CatalogueModel.sources` at `crates/mokly-model/src/catalogue.rs:209`.
    Serve and the static output never deliver them as public files, under
    `docs/protocol/mokly-source-protection.md`.
- **Background:**
  - The selected preview file of a folder runs in the graph of that folder,
    under `docs/protocol/mokly-vite-adapter-folder-graphs.md:46`. Each graph
    transforms the stylesheets that its modules import with its own setup,
    at lines 67-68.
  - Two Storybook folders can select the same real preview file. An example
    is a `packages/ui/.storybook/preview.tsx` that is a symbolic link to
    `.storybook/preview.tsx`. An in-memory probe of 2026-12-01 confirmed that
    both selections then have the same module name in both graphs. The steps
    of that probe are not recorded. A repository with two such folders, and a
    stylesheet alias that each folder's setup resolves to its own file,
    shows the case.
  - The renderer already has a rule for one module that two graphs compile.
    The first graph delivers its CSS at the route of the renderer module.
    Each later graph delivers it at a route that starts with `styles/` and
    the path of its Storybook folder, or of the base folder of its app setup,
    under `docs/protocol/mokly-imported-styles-graph-routes.md:10-58`
    ([Routes Of Later Graphs](../../docs/protocol/mokly-imported-styles-graph-routes.md#routes-of-later-graphs):
    "Under the Vite adapter, a renderer module ..."). Each
    part has its own renderer, and each story document links the renderer
    sheet of its own part from the graph of that part. The user chose that
    link on 2026-12-06, answer B of the decision on the renderer stylesheet
    of a story document. The core has bundled the renderer sheet of each
    part since 2026-12-08, when each renderer module became a stylesheet
    delivery root, once for each graph whose documents link its copy.
  - Each stylesheet root holds the owner of its setup in its `vite_folder`
    field, at `types.rs:21`. `scan` at `bundle_style_roots.rs:184-191` gives
    each preview root the form `Standard`, which has no route prefix, at
    `types.rs:63-68`. Only the renderer root of a later graph gets the form
    `PrefixedRenderer`.
  - `roots` in `styles.rs:87-102` keys each root by its module path and its
    route prefix, and it keeps the first root of each key. So the preview
    root of the second folder drops out.
  - `module_links` links each story to the sheet of its preview module, found
    by the module path alone, at `stylesheet_routes.rs:86-91`.
- **Problem:**
  - The stories of both folders link the sheet of the first folder. When
    each folder resolves a preview stylesheet alias differently, the stories
    of the later folder get the first folder's CSS.
  - When only a later folder's build of the shared preview reaches CSS,
    `scan_roots` gives the first folder no root, at `stylesheets.rs:172`. The
    stories of the first folder then link the later folder's sheet.
  - A file that only the dropped root reads, such as a nested `@import`
    behind a folder alias, misses the Serve watch, at `graph.rs:126-131`, and the
    protected sources, at `:174-195`.
  - No test covers a preview that two folders share.
- **Screenshot:** None, because no repository with two Storybook folders that
  share a preview file exists to render the case, and the probe of
  2026-12-01 ran in memory.
- **Impact if no action:** A story can show the wrong theme, although its
  JavaScript ran with the right setup. Changes can also miss a stylesheet
  edit in the later folder.
- **Root question:** How does each story receive its own preview CSS when
  several Storybook folders share a preview file?
- **Options:**
  - **A.** Put the CSS that each graph builds from the shared preview first
    in each affected story sheet. This repeats CSS, and it changes how
    stories link shared previews. Effort: Medium.
  - **B.** Use the authored preview path of each folder for the delivered
    route. Keep the real module name for compilation. This changes the
    routes of shared previews, and it covers previews only. Effort: Medium.
  - **C.** Key every module root by its module and its folder graph:
    - Give each stylesheet root of a module, not only preview and renderer
      roots, an identity of module and folder. The first-wins rule at
      `styles.rs:97-99` then cannot drop a later root of any kind.
    - Keep the current route for the first sheet of each module. Give each
      later sheet the route form of a later renderer sheet, which names the
      setup of its graph, with the folder forms of `scan` at
      `bundle_style_roots.rs:184-191`. Since the user's answer of 2026-12-01,
      that form escapes each folder segment that the portable segment rule
      rejects, as `x~` and its hexadecimal.
    - Link each story to the preview sheet of its own folder.
    - Add a two-folder test with a linked preview, a folder alias in a
      preview stylesheet, and a nested `@import` behind that alias, beside
      `tests/storybook_folder_graph_renderer_links.test.ts`.
    - Write the route rule in `docs/protocol/mokly-imported-styles.md`, which
      has 246 lines under the protocol cap of 250, and in the folder-graphs
      page. The rule may need its own page, as the later-graph routes have
      in `docs/protocol/mokly-imported-styles-graph-routes.md`.
    - Cost: a new route form for the later sheets of every module, and the
      widest change of the three options.
    - Effort: Large.
- **Left out:**
  - Keep one shared sheet. It fails when the folders emit different CSS.
  - Fail the build for a shared preview. It stops a project that Storybook
    builds, and it is a new build error, which needs the user.
  - A warning or a protocol limit. Each fails the goal.
  - One shared route while the builds are equal. A CSS edit in one folder
    then moves the links of the other folder.
  - An inline `<style>` element in each story document. A is better on every
    point.
  - Change the preview selection of the sidecar, or set
    `resolve.preserveSymlinks` in the setup. Each changes how the project's
    own Storybook resolves its modules, so a story then differs from
    Storybook.
- **Wider fix:** C. One identity of module and folder serves compilation,
  delivery, and links for every module stylesheet that varies by folder.
- **Previous examples:** The renderer CSS already takes a setup-named
  route when the same renderer compiles in several graphs, under
  `docs/protocol/mokly-imported-styles-graph-routes.md:10-58` ([Routes Of Later Graphs](../../docs/protocol/mokly-imported-styles-graph-routes.md#routes-of-later-graphs): "Under the Vite adapter, a renderer module ..."). This item is the same
  class for preview files and other modules.
- **Related:**
  - [vite-standalone-stylesheet-evidence-by-setup.md](./vite-standalone-stylesheet-evidence-by-setup.md):
    the same code and a shared wider fix. Both need each stylesheet build to
    carry the owner of the setup that made it. Each root already holds that
    owner in its `vite_folder`: a module root names its graph, and a
    standalone root names its owner part, as `ViteStylesheetFolder::Part`
    at `crates/mokly-css/src/types.rs:47-49`, not a folder. A `Bundle`, at
    `types.rs:121`, holds neither. C here can carry the owner of each root
    into its bundle, and that item can read the same field. Neither waits
    for the other.
  - [stylesheet-delivery-record.md](./stylesheet-delivery-record.md): it
    changes the same preview drop sets in `prepare_roots`, at
    `crates/mokly-render/src/bundle_style_roots.rs:31`.
  - [route-naming-strategy-review.md](./route-naming-strategy-review.md): its
    open answer can change the route text of B and C.
  - [dot-route-loses-extension.md](./dot-route-loses-extension.md): the
    same route form. B and C here deliver a later sheet at a route that
    names the Storybook folder, such as `dot-storybook`. Option C of that
    item writes such a segment as `dot.storybook`, so it changes the routes
    of B and C here. Neither item waits for the other.
  - [preparation-passes-skip-cancel-check.md](./preparation-passes-skip-cancel-check.md):
    a weak link, the same registration loop. C here gives each folder graph
    its own roots, so the loop takes more passes, and that item adds a
    cancellation check before each pass. Neither item waits for the other.
  - [closure-root-compiles-twice-in-batch.md](./closure-root-compiles-twice-in-batch.md):
    a weak link, the same code. `prepare_roots` reads the closure of each
    preview root through `closure_bundle`, so C here adds such a read for each
    later folder. These roots come from the Vite adapter, whose attempts never
    run the class-map batch that that item changes. Neither item waits for the
    other.
  - [decisions-with-several-rejected-alternatives.md](./decisions-with-several-rejected-alternatives.md): a weak link, the same lines. A rewrite of the decision at `docs/protocol/mokly-imported-styles-graph-routes.md:51` under option A there moves the lines that this item cites. Neither item waits for the other.
- **Recommendation:** C. It keeps every current route, reuses the route form
  of the renderer for later graphs, and lets each story link the preview
  sheet that its own folder built. B costs less, but it covers previews only.
- **Action:** ask the user, because the protocol requires separate
  transforms but gives no delivery route for two sheets from one preview
  file, and C adds that route.
- **Done when:** Each story links the preview CSS of its own folder, and a
  test shows it. The status line of
  `docs/protocol/mokly-vite-adapter-folder-graphs.md` then no longer names
  this case.
