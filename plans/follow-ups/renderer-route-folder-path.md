# Renderer route rejects some Storybook folder paths

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  [Storybook support plan](../storybook-support.md), while it applied the
  answers of 2026-11-30. Design call H19 of
  [Milestone 30](../storybook-support.md#milestone-30-storybook-setup-on-vite-documentation)
  set the route form of this item.
- **Location:**
  - `crates/mokly-css/src/compiler.rs:56-68`, `Compiler::prepare`. Line 61
    writes the Storybook folder before the renderer module path. Lines 64-68
    check the route and return `CssError::RootRoute` with the module path.
  - `crates/mokly-css/src/error.rs:23-30`, `CssError::RootRoute`, with its
    message at line 25, and `crates/mokly-cli/src/render_errors.rs:176-178`,
    a second copy of that message text.
  - `crates/mokly-render/src/failures.rs:20-61`, `RenderError::diagnostic`,
    which has no arm for `RootRoute`, and
    `crates/mokly-render/src/runtime_factories.rs:31-35`, which then reports
    the error as an internal catalogue error.
  - `crates/mokly-css/src/paths.rs:9-18`, `route`, which writes a segment
    that starts with a dot as `dot-` and the rest, `:20-36`,
    `prefixed_renderer_route`, which escapes the folder part, and `:54-89`,
    `portable` and `portable_segment`, the segment check.
  - `crates/mokly-css/src/types.rs:26-50`, `ViteStylesheetFolder` and its
    `route_prefix`.
  - `crates/mokly-render/src/bundle_style_roots.rs:141-145`, which gives the
    renderer root of each later graph the folder prefix.
  - `crates/mokly-graph/src/route_inventory.rs:42-48`, the route collision
    check.
  - `docs/protocol/mokly-imported-styles.md:87-118`, the route of a later
    graph and its decision, and `:120-126`, the segment rule.
  - `docs/protocol/mokly-artifact-paths.md:26-36`, which also states the
    route of a later graph.
  - `docs/protocol/mokly-imported-styles-errors.md:82`, the catalogued row
    "Root stylesheet route not portable", and `:83`, the row of the route
    collision.
  - `tests/storybook_renderer_styles.test.ts` and
    `tests/fixtures/storybook_renderer_styles.ts`, the tests of the route of a
    later graph. Their folders `packages/web/.storybook` and
    `packages/ui/.storybook` form routes, and their scoped folder and their
    folder with a space take the escape.
  - Design call H19 in `plans/storybook-support.md`, under Milestone 30.
- **Reason:** Each option either keeps a new build error, changes a
  catalogued message, or changes the route form, which
  `plans/follow-ups/route-naming-strategy-review.md` holds for the user.

- **Source:** Implementation: track H, the answers of 2026-11-30.
- **Category:** Product bug.
- **Terms:**
  - **Route:** the path under `static/mokly-generated/` at which Serve, a
    static build, and Mokly Cloud deliver a bundled stylesheet or an asset.
  - **Route form:** the way a route copies a source path, with `dot-` in
    place of a leading dot, such as `dot-storybook` for `.storybook`.
  - **Portable segment rule:** the check that each route segment uses only
    ASCII letters, digits, `.`, `_`, `~`, and `-`, with more limits on its
    first and last character.
  - **Folder graph:** the Vite server and module graph of one Storybook
    folder, when the roots name several Storybook folders under the Vite
    adapter.
  - **Renderer stylesheet:** the bundle of the CSS that the catalogue
    renderer imports, the module that the `renderer` configuration field
    names.
- **Background:**
  - Under the Vite adapter, each folder graph that renders a screen or a
    component builds its own renderer stylesheet. The user chose this on
    2026-11-30, as answer F of decision 18e-7 of the Storybook support plan.
    A graph builds it only when its renderer imports CSS.
  - The first such graph, in configuration order, delivers at the route of
    the renderer module, such as `styles/src/renderer.tsx.css`.
  - Design call H19, made on 2026-11-30, gives each later graph
    `styles/{folder path}/{renderer module path}.css`, with both paths in the
    route form. The folder `packages/ui/.storybook` and the renderer
    `src/renderer.tsx` give
    `styles/packages/ui/dot-storybook/src/renderer.tsx.css`. Its reason:
    answer F requires a route that names the graph, and the folder path names
    it with the route rules in force and no new kind of segment.
  - Before track H applied the answer, `docs/protocol/mokly-imported-styles.md`
    kept that choice as a decision. It rejected "a new kind of route segment,
    and one route for all graphs whose bundles are equal, which makes a route
    depend on the CSS."
  - The portable segment rule lets a segment start with an ASCII letter, a
    digit, `_`, or `-`. A segment that starts with `@` passes only below
    `node_modules`. A trailing dot, a Windows device name such as `con`, a
    space, and a non-ASCII letter fail.
  - `docs/protocol/mokly-imported-styles.md:120-126` says that a root module
    whose file or directory name cannot form a route fails with the
    catalogued message.
  - Before commit `e90215448` of 2026-11-30, every graph used the route of
    the renderer module, so no folder path entered a route.
- **Problem:**
  - A Storybook folder path with a segment that the portable segment rule
    rejects fails the build when its graph is a later renderer graph.
    Examples are `packages/@acme/ui/.storybook` and a folder name with a
    space.
  - The route check at `crates/mokly-css/src/compiler.rs:64-68` fails such a
    route. The message text names the renderer module, which forms a route,
    and not the folder:
    `cannot deliver imported CSS for src/renderer.tsx: the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)`.
  - `RenderError::diagnostic` has no arm for this error, so a build reports
    it as an internal catalogue error. The terminal then shows the text
    inside the wrapper
    `[mokly-catalogue/internal] runtime adapter failed: [mokly-render] [mokly-css/build-invalid]`,
    not as the catalogued row. No test checks this text.
  - A root module whose own path has such a segment already fails under the
    rule in force. So the new case is a later renderer graph whose preview
    and entries bring no CSS of their own, or lie outside that folder's
    directories. An example is a graph whose screens get all their CSS
    through the renderer. Such a catalogue built before commit `e90215448`.
  - No test covers such a folder path. A read of the code shows the failure,
    and no run reproduced it.
- **Impact if no action:** A monorepo that keeps its packages under a scope
  directory, such as `packages/@acme/ui`, cannot build when a later renderer
  graph of such a folder has no root that already fails, such as a preview
  or an entry that imports CSS. The message sends the author to the renderer
  module. To put such a root first in `roots` helps for one such folder
  only, and the other way out is to rename directories.
- **Root question:** How does the renderer stylesheet of a later folder graph
  get a route for every Storybook folder path, or a failure that names the
  folder?
- **Options:**
  - **A.** Change nothing. Such a catalogue keeps the failure and the message
    that names the renderer module. The build error case that commit
    `e90215448` added stays without a user decision. Effort: Small.
  - **B.** Keep the failure with a message that names the folder, such as
    `cannot deliver the renderer stylesheet of the Storybook folder {folder}: the folder path is not URL-safe; rename its directories`.
    Add its row to `docs/protocol/mokly-imported-styles-errors.md`. Give the
    error an arm in `RenderError::diagnostic`, so the terminal shows the
    catalogued text and not the internal wrapper. Change the copy at
    `crates/mokly-cli/src/render_errors.rs:176-178` too. Cost: a new
    catalogued message, and the new build error case stays. Effort: Small.
  - **C.** B, and one sentence in the segment rule of
    `docs/protocol/mokly-imported-styles.md:102-108`: a Storybook folder path
    that cannot form a route fails the build when its graph is a later
    renderer graph. Cost: as B, and a requirement then states the new build
    error case. Effort: Small.
  - **D.** Give the route a folder part that every folder path can form:
    - Write each folder segment that the portable segment rule rejects in one
      escaped form that the rule accepts, such as a fixed prefix and the
      hexadecimal bytes of the segment.
    - Each segment that forms a route today stays as it is, so no route that
      works today changes.
    - It changes design call H19 and the decision of
      `docs/protocol/mokly-imported-styles.md:96-100`, which rejects a new
      kind of route segment.
    - The escape can be the one that option D of
      `plans/follow-ups/route-naming-strategy-review.md` gives every route.
    - The route form at `docs/protocol/mokly-imported-styles.md:66-83` and
      the route of a later graph at `docs/protocol/mokly-artifact-paths.md:26-28`
      then name the escape.
    - Cost: an escaped segment is hard to read. An escaped form can equal a
      real directory name, and the route collision check at
      `crates/mokly-graph/src/route_inventory.rs:42-48` then fails the build
      with the row at `docs/protocol/mokly-imported-styles-errors.md:83`.
    - Effort: Medium.
  - **E.** Name each later graph by its position, such as
    `styles/{renderer module path}.{n}.css`, where `n` counts the renderer
    graphs in configuration order from 2. No folder path enters a route. It
    changes design call H19, the route rule of
    `docs/protocol/mokly-imported-styles.md:85-100`, and
    `docs/protocol/mokly-artifact-paths.md:26-28`. Cost: the route names the
    folder less clearly. A new or removed Storybook root renumbers the later
    graphs, so Changes sees new routes in each document of those graphs.
    Effort: Medium.
- **Left out:**
  - One route for all graphs whose renderer bundles are equal: a graph whose
    bundle differs still needs its own route, so this fails the goal.
  - `@` in every route segment: it covers scope directories only, not a
    space, a non-ASCII letter, a trailing dot, or a Windows device name, so
    this fails the goal.
  - A short hash of the folder path, or the position of E, only for a folder
    path that the route form rejects: a detail of D, which also keeps each
    folder path that forms a route as it is.
  - A configuration field that names the route part of each Storybook
    folder: the build still fails until the author sets the field, so this
    fails the goal.
  - The renderer CSS of a later graph inside each document, with no route:
    the rendering page requires a separate renderer link before the preview
    and the entry stylesheets.
  - No renderer stylesheet for such a graph, with a warning: its screens and
    components then miss the renderer CSS, which is wrong output, and the
    warning fails `--strict`.
- **Wider fix:** D. A folder part that every folder path can form removes the
  failure for every folder name and keeps each route that works today. E
  removes it too, but its routes move when the roots change.
- **Previous examples:**
  - Answer F of track E decision 1, of 2026-11-28: a route segment that
    starts with a dot became `dot-` and the rest, because Mokly Cloud and
    some static hosts refuse dot segments.
    `plans/follow-ups/route-naming-strategy-review.md` records it.
  - The rule in force at `docs/protocol/mokly-imported-styles.md:120-126`,
    which fails a root module whose own file or directory name cannot form a
    route.
- **Related:**
  - `plans/follow-ups/route-naming-strategy-review.md`: a shared wider fix,
    and work that waits for the answer. That item asks the user for the
    long-term route form of every delivered stylesheet and asset. Its option
    D, one escape for each segment that the portable segment rule rejects, is
    option D here for the folder part. Its option B, flat names with a path hash,
    would replace the route of this item. Its answer settles the form of
    option D here.
  - `plans/follow-ups/dot-route-loses-extension.md`: the same code, `route`
    at `crates/mokly-css/src/paths.rs:10` and the route of `Compiler::prepare`
    at `crates/mokly-css/src/compiler.rs:56`. Its recommended option C writes
    `dot.` in place of a leading dot, so `.storybook` gives `dot.storybook`.
    That also changes the example route of this item and the routes at
    `tests/fixtures/storybook_renderer_styles.ts:23-24`. The escape of option
    D here applies only to the segments that the portable segment rule still
    rejects after that spelling, so the two fixes compose.
  - `plans/follow-ups/vite-css-url-resolution.md`: a weak link, the same
    class. A CSS asset URL with an alias fails with "CSS asset route is not
    portable", and its fix text asks the author to rename path segments,
    while the cause lies elsewhere. Its cause is an unresolved alias, so the
    fixes share no code.
  - `plans/follow-ups/css-root-route-diagnostic.md`: the same code. That
    item adds the missing arm of `RenderError::diagnostic` for
    `CssError::RootRoute`, so that a root module path that cannot form a
    route reports the catalogued row and not the internal wrapper. Answer D
    here removes only the Storybook folder case, so that item stays.
  - [shared-preview-css-per-folder.md](./shared-preview-css-per-folder.md): the
    same folder forms at `bundle_style_roots.rs:141-145`. Its option C gives the
    later sheets of a shared preview file the route form that this item decides.
- **Recommendation:** D. The always-on rules forbid a new build error without
  the user, and D removes it with every working route kept.
- **Action:** ask the user, because each option either keeps a new build
  error, changes a catalogued message, or changes the route form, which
  `plans/follow-ups/route-naming-strategy-review.md` holds for the user.
- **Answer:** On 2026-12-01 the user chose D. The route of a later graph
  escapes each folder segment that the portable segment rule rejects, and
  each segment that forms a route today stays as it is. Track H applies it,
  and the item stays until that change merges.
