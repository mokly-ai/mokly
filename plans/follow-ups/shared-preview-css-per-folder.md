# Shared previews deliver the first folder's CSS

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 203, with the two new problems of its check.
- **Location:** `crates/mokly-render/src/bundle_style_roots.rs:141-145`, where each preview root gets its folder. `crates/mokly-css/src/types.rs:16-17`, the `vite_folder` field of a stylesheet root, `:44-49`, the `route_prefix` method, and `:92`, the `Bundle` type. `crates/mokly-graph/src/styles.rs:86-93`, in the `roots` function, which keeps the first root of each key. `crates/mokly-graph/src/stylesheet_routes.rs:61-80`, the `module_links` method. `crates/mokly-render/src/stylesheets.rs:145-168`, in the `scan_roots` function. `crates/mokly-graph/src/graph.rs:158-194`, where the stylesheet bundles give the watch inputs and the protected sources. `docs/protocol/mokly-vite-adapter-folder-graphs.md:48` and `:60-68`, section "The Graph Of Each File". `docs/protocol/mokly-imported-styles.md:86-113`. `tests/storybook_folder_graph_renderer_links.test.ts`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The protocol requires each folder graph to transform the CSS of its own preview, but it gives no delivery route for two sheets from one preview file, so each option adds a requirement.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Folder graph:** the modules that Mokly compiles with the Vite setup of
    one Storybook folder, when the roots name two or more Storybook folders.
  - **Preview file:** the selected `preview.*` file of a Storybook folder. The
    stylesheets that it imports style the stories of that folder.
  - **Stylesheet root:** one delivered stylesheet bundle, such as the
    renderer, a preview file, or an entry module, with its CSS closure.
  - **Route prefix:** the folder part of the route of a later graph's
    renderer sheet. `route_prefix` gives the Storybook folder path, such as
    `packages/ui/.storybook`, and the route writes it as
    `styles/packages/ui/dot-storybook/`.
  - **Protected sources:** the inventory of source files of the catalogue,
    in `CatalogueModel.sources` at `crates/mokly-model/src/catalogue.rs:208`.
    Serve and the static output never deliver them as public files, under
    `docs/protocol/mokly-source-protection.md`.
- **Background:**
  - The selected preview file of a folder runs in the graph of that folder,
    under `docs/protocol/mokly-vite-adapter-folder-graphs.md:48`. Each graph
    transforms the stylesheets that its modules import with its own setup,
    at lines 64-66.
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
    the folder path, under `docs/protocol/mokly-imported-styles.md:86-113`.
  - Each stylesheet root holds its folder in its `vite_folder` field, at
    `types.rs:16-17`. `bundle_style_roots.rs:141-145` gives each preview root
    the folder form `Standard`, which has no route prefix, at
    `types.rs:44-49`. Only the renderer root of a later graph gets the form
    `PrefixedRenderer`.
  - `roots` in `styles.rs:86-93` keys each root by its module path and its
    route prefix, and it keeps the first root of each key. So the preview
    root of the second folder drops out.
  - `module_links` links each story to the sheet of its preview module, found
    by the module path alone, at `stylesheet_routes.rs:72-75`.
- **Problem:**
  - The stories of both folders link the sheet of the first folder. When
    each folder resolves a preview stylesheet alias differently, the stories
    of the later folder get the first folder's CSS.
  - When only a later folder's build of the shared preview reaches CSS,
    `scan_roots` gives the first folder no root, at `stylesheets.rs:160`. The
    stories of the first folder then link the later folder's sheet.
  - A file that only the dropped root reads, such as a nested `@import`
    behind a folder alias, misses the Serve watch and the protected sources,
    at `graph.rs:175-193`.
  - No test covers a preview that two folders share.
- **Screenshot:** In Browse, open a story from the second folder and mark the
  element that shows the first folder's theme colour.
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
      `styles.rs:91-93` then cannot drop a later root of any kind.
    - Keep the current route for the first sheet of each module. Give each
      later sheet the folder-prefixed route form of the renderer.
    - Link each story to the preview sheet of its own folder.
    - Add a two-folder test with a linked preview, a folder alias in a
      preview stylesheet, and a nested `@import` behind that alias, beside
      `tests/storybook_folder_graph_renderer_links.test.ts`.
    - Write the route rule in `docs/protocol/mokly-imported-styles.md`, which
      is at its cap of 250 lines, and in the folder-graphs page.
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
- **Previous examples:** The renderer CSS already takes a folder-prefixed
  route when the same renderer compiles in several graphs, under
  `docs/protocol/mokly-imported-styles.md:86-113`. This item is the same
  class for preview files and other modules.
- **Related:**
  - [vite-standalone-stylesheet-evidence-by-setup.md](./vite-standalone-stylesheet-evidence-by-setup.md):
    the same code and a shared wider fix. Both need each stylesheet build to
    carry the folder whose setup made it. Each root already holds its folder,
    but a `Bundle`, at `types.rs:92`, does not. C here can carry the folder
    of each root into its bundle, and that item can read the same field.
    Neither waits for the other.
  - [renderer-route-folder-path.md](./renderer-route-folder-path.md): the
    same folder forms at `bundle_style_roots.rs:141-145` and the same route
    prefix. That item decides the later-graph route form, which C here
    reuses for preview sheets. Decide that item first, or with this one.
  - [stylesheet-delivery-record.md](./stylesheet-delivery-record.md): it
    changes the same preview drop sets in `prepare_roots`.
  - [route-naming-strategy-review.md](./route-naming-strategy-review.md): its
    open answer can change the route text of B and C.
  - [cold-stylesheet-batch-after-prerequisites.md](./cold-stylesheet-batch-after-prerequisites.md):
    a weak link. It concerns the compile of the renderer and preview roots
    in `prepare_roots`, and C here adds a preview root for each later folder.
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
