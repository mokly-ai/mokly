# Dot routes can lose file types

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from review round 1 of the branch
  `calummoore/storybook-track-e-storybook-folders-87sk`, finding 203.
- **Location:** `crates/mokly-css/src/paths.rs:15`, the route mapper, and
  `:61-69`, `route_segment`, which writes the `dot-` form of one segment.
  `crates/mokly-css/src/compiler_assets.rs:109`, where Mokly accepts a CSS
  asset by the extension of its source path.
  `crates/mokly-server/src/backend_assets.rs:85` and
  `crates/mkc-publications/src/reservation/reserve.rs:213`, where Serve and
  Mokly Cloud choose the content type from the route.
  `crates/mokly-graph/src/resource_edges.rs:11`,
  `crates/mokly-compare/src/resource_memo.rs:101`, and
  `crates/mokly-compare/src/comparison_resources.rs:186`, which treat a route
  as CSS only when it ends in `.css`. The section "Routes And Ownership" of
  `docs/protocol/mokly-imported-styles.md`.
- **Reason:** The recommended option changes the `dot-` spelling that the user
  chose on 2026-11-28, and two other options add a rejection, so the user
  must choose.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Route:** The path under which Serve, a static build, and Mokly Cloud
    deliver a generated stylesheet or asset.
  - **Content type:** The value that a host sends to tell a browser what kind
    of file it received.
  - **Dot segment:** A path segment that starts with a dot, such as
    `.storybook`.
- **Background:**
  - On 2026-11-28 the user chose, "for now", to write each dot segment of a
    generated route as `dot-` and the rest of the segment. So
    `.storybook/preview.tsx` delivers `styles/dot-storybook/preview.tsx.css`.
    Mokly's own `node_modules/.mokly-roots/` segment becomes
    `node_modules/dot-mokly-roots/`. The section "Routes And Ownership" of
    `docs/protocol/mokly-imported-styles.md` states this rule.
  - The user also asked for a high-priority re-review of the whole route
    strategy, which `plans/follow-ups/route-naming-strategy-review.md`
    records.
  - Mokly accepts a CSS asset, such as an image in `url()`, by the extension
    of its source path, before it builds the route. The section "Assets,
    Links And Delivery" of `docs/protocol/mokly-imported-styles-assets.md`
    says that the extension is the text after the last dot of the last path
    segment. So `.svg` has the extension `svg`.
  - Serve and Mokly Cloud choose the content type from the extension of the
    delivered route, and a static host does the same. The section "Content
    Type Rule" of `docs/protocol/mokly-content-types.md` decides that the
    extension alone gives the type. The section "Hosting Contract" of
    `docs/protocol/mokly-export-delivery.md` says that correctness never
    depends on host configuration.
  - Node's `path.extname` and Rust's `Path::extension` give a name such as
    `.svg` no extension. So a JavaScript import of `./.svg` already fails in
    the sidecar, at `packages/mokly/src/sidecar/asset-imports.ts:59`, while a
    CSS `url(.svg)` passes.
  - Before the `dot-` form, the route rule refused names such as `.svg` and
    `.css`. Under A or C below, no route that worked before the `dot-` form
    changes. Tests hold dot routes, such as the `dot-storybook` routes of `tests/fixtures/storybook_renderer_styles.ts:23-24`, which C changes.
  - On 2026-11-28 the branch that found this item made each stylesheet link
    read the route that registration gave its source. So A or C below changes
    the route in one place.
  - The renderer route of a later folder graph copies the path of the
    graph's Storybook folder, such as `dot-storybook`, through
    `prefixed_renderer_route` and `route_segment` in
    `crates/mokly-css/src/paths.rs` and the route of `Compiler::prepare` at
    `crates/mokly-css/src/compiler.rs:56`. So C below also changes that
    route. Since the user's answer of 2026-12-01, its folder part writes a
    segment as `x~` and the hexadecimal of its source bytes only when its
    route form fails the portable segment rule. Under C, `.storybook` gives
    `dot.storybook`, which passes the rule, so the two fixes compose.
  - The configuration parts change adds a second form of that route, for the
    app setup of a part without a Storybook folder:
    `styles/{base folder path}/vite-app/{renderer module path}.css`, where
    the path of the repository root is written as the escaped empty segment
    `x~`. The section "Routes Of Later Graphs" of
    `docs/protocol/mokly-imported-styles-graph-routes.md:19-22` states it.
    Mokly builds the app setup and that route since 2026-12-08, in
    `prefixed_renderer_route` of `crates/mokly-css/src/paths.rs`. A dot
    segment of the base folder path
    takes the same `dot-` form, so C below changes that route too.
- **Problem:**
  - A CSS `url()` can read a file named `.svg`, which passes the SVG
    extension check. Its route ends in `dot-svg`, so Serve and Mokly Cloud
    send `application/octet-stream` for the SVG bytes.
  - The same rewrite sends a configured stylesheet named `.css` to
    `styles/dot-css`, so the published stylesheet loses its CSS content type.
  - Three places treat a route as CSS only when it ends in `.css`. For
    `styles/dot-css`, the closure walk skips its `url()` references. Changes
    then loses its rule evidence, and it can miss an edit of an asset that
    only this stylesheet references.
- **Screenshot:** Open a published story with a configured file named `.css`
  and box an element that appears with its default styling.
- **Impact if no action:** A published story can lose its configured styles.
  An imported image can arrive with the wrong content type after a
  successful build.
- **Root question:** How does every file that Mokly delivers under a generated
  route keep the type that Mokly accepted it as?
- **Options:**
  - **A.** Keep the `dot-` form, and add the delivery extension when the
    mapping consumes it. Use the same rule for links and output files.
    Effort: Medium.
  - **B.** Give generated files stable names with an explicit extension chosen
    for delivery. This changes public routes and needs the broader naming
    decision of `plans/follow-ups/route-naming-strategy-review.md`. Effort:
    Large.
  - **C.** Write `dot` in front of each segment that starts with a dot, and
    keep the dot:
    - `.storybook` gives `dot.storybook`, `.svg` gives `dot.svg`, `.css`
      gives `dot.css`, and `node_modules/.mokly-roots/` gives
      `node_modules/dot.mokly-roots/`.
    - Each segment keeps the text after its last dot, so the rule needs no
      special case.
    - Add a table test that checks that the route mapper keeps the extension
      of each name shape. Add cases for `url(.svg)` and for a configured
      `.css`.
    - Cost: it changes the `dot-` spelling in the protocol, the styles guide,
      and the tests, and the example of the user's answer. The table test
      `later_renderer_routes_name_their_setup_and_escape_only_rejected_segments` in
      `crates/mokly-css/src/_tests_/compiler_tests.rs` expects
      `dot-storybook` and `dot-mokly-roots`, and the routes at
      `tests/storybook_renderer_styles.test.ts:45` and `:123-129` and
      `tests/fixtures/storybook_renderer_styles.ts:23-24` hold
      `dot-storybook`, so they change too. The test "a mapped
      preview stylesheet collides with a real dot-storybook route" in
      `tests/storybook_preview_styles.test.ts` must then name a real
      `dot.storybook` folder.
    - Effort: Medium.
  - **D.** Refuse a source whose route would change its extension:
    - Check it where Mokly accepts a stylesheet root
      (`crates/mokly-css/src/compiler.rs:56`), a CSS asset
      (`crates/mokly-css/src/compiler_assets.rs:118`), and a JavaScript asset
      (`crates/mokly-graph/src/imported_assets.rs:29`).
    - Compare the extension of the route with the extension of the source.
      Fail with a diagnostic that asks for a rename.
    - Today this refuses only names such as `.svg` and `.css`. It also
      catches a later route form that drops an extension.
    - Cost: a new build error and a new catalogued message.
    - Effort: Small.
  - **E.** Find extensions as Node and the Rust standard library do: a dot
    that is the first character of a name does not start an extension:
    - Change `file_extension` in `crates/mokly-content-types/src/lib.rs:81`,
      and the extension rule of `docs/protocol/mokly-imported-styles-assets.md`.
    - Apply the same rule where Mokly accepts a configured or declared
      stylesheet, such as the check of a declared stylesheet at
      `crates/mokly-render/src/declarations.rs:54-68`, with its `.css` test
      at line 58.
    - `url(.svg)` then fails with the existing unsupported-extension
      diagnostic, as `url(png)` has failed since commit `ec6cea334`. The CSS
      and JavaScript asset rules then agree.
    - Cost: a later route form stays unguarded, and it adds a rejection.
    - Effort: Small.
- **Left out:** A type manifest, or a type lookup at delivery. Static hosts
  read only the extension, and the hosting contract forbids correctness that
  depends on host configuration, so static output would stay wrong.
- **Wider fix:** C, with its table test of the route mapper. One rule that
  keeps the dot keeps every extension. A is a direct fix, because it must
  detect a name whose only dot is its first character. D applies the same
  check during the build instead of in a test.
- **Previous examples:** Commit `ec6cea334` fixed an earlier disagreement
  between the CSS asset check and the extension rule of the delivered path.
- **Related:**
  - `plans/follow-ups/route-naming-strategy-review.md`: the same route rule.
    B here is the broad renaming of that item, so one answer settles both. A
    or C here changes only the spelling of the current route form.
  - `plans/follow-ups/css-root-route-diagnostic.md`: the same code. Both
    items read the route check of `Compiler::prepare`, at
    `crates/mokly-css/src/compiler.rs:56-68`. C here changes the route form
    that this check tests, and that item changes how a failure of the check
    reaches the terminal. Neither item waits for the other.
  - `plans/follow-ups/css-analysis-span-covers-whole-view.md`: the same
    `evidence` call of `crates/mokly-compare/src/comparison_resources.rs`.
    A route that keeps its extension changes the resources that it treats as
    stylesheets, and so the pairs that options B and D of that item count.
    Neither item waits for the other.
  - `plans/follow-ups/shared-preview-css-per-folder.md`: the same route
    form. Its options B and C deliver the preview sheet of a later Storybook
    folder at a route that names that folder, such as `dot-storybook`. C
    here changes those segments to `dot.storybook`. Neither item waits for
    the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records the stale lines of the test routes at line 122 here, which a
    later branch fixes. Neither item waits for the other.
  - [mixed-case-public-html.md](./mixed-case-public-html.md): the same code
    and the same class. It names the same suffix checks at
    `crates/mokly-graph/src/resource_edges.rs:11`,
    `crates/mokly-compare/src/resource_memo.rs:101` and
    `crates/mokly-compare/src/comparison_resources.rs:186`, and the content
    type at `crates/mkc-publications/src/reservation/reserve.rs:213`. In both
    items a name rule decides how Mokly reads or types a file. Neither item
    waits for the other.
  - [generated-asset-media-types.md](./generated-asset-media-types.md): a
    weak link, the same file. It changes the content type of a generated
    asset in `crates/mokly-server/src/backend_assets.rs`, which the
    **Location** here names. Neither item waits for the other.
- **Recommendation:** C. It keeps every extension without a special case,
  costs the same as A, and changes only routes that the `dot-` form added.
  The rule to prefer graceful handling puts C and A above D and E, because
  Mokly can deliver these names correctly.
- **Action:** decide after merge, because C changes the `dot-` spelling that
  the user chose on 2026-11-28, and D and E add a rejection, which needs the
  user.
