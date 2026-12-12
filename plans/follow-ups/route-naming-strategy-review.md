# Re-review how Mokly names delivered stylesheets and assets

- **Severity:** High. **Effort:** Small. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the Storybook support plan, track E decision 1,
  which the user answered with option F "for now".
- **Location:** `crates/mokly-css/src/paths.rs:11-69`, the route form and the
  folder escape, and `:71-106`, the portable segment rule,
  `crates/mokly-graph/src/imported_assets.rs:29`,
  `crates/mkc-mokly-contract/src/paths.rs:82-86`,
  `docs/protocol/mokly-imported-styles.md` section "Routes And Ownership",
  `docs/protocol/mokly-imported-styles-graph-routes.md` section "Routes Of
  Later Graphs", `docs/protocol/mokly-imported-styles-assets.md:66-73`, the
  asset route, and `docs/protocol/mokly-moves.md:76-82`.
- **Reason:** The user chose F on 2026-11-28 to unblock track E, and asked
  for a high-priority re-review of the whole route strategy, because the route
  form gets harder to change once Mokly Cloud stores many publications.

- **Terms:**
  - **Route:** the path under `static/mokly-generated/` at which Serve, a
    static build, and Mokly Cloud deliver a bundled stylesheet or an asset.
  - **Portable segment rule:** each route segment starts with a letter or a
    digit, and a stylesheet segment can also start with `_` or `-`. No
    trailing dot, no Windows device name, no space, and no non-ASCII letter.
  - **Path hash:** a short digest of the file's repository-relative path. It
    stays the same while the file keeps its path.
  - **Content hash:** a short digest of the file's bytes. It changes on every
    edit.
- **Background:**
  - Today a route copies the source path: `src/home.mockup.tsx` delivers
    `styles/src/home.mockup.tsx.css`, and `src/images/logo.svg` delivers
    `assets/src/images/logo.svg`.
  - The route is the identity of a file for three jobs. Changes compares
    resource references by route, accepted moves map routes by their source
    directories, and Serve and the caches key files by route.
  - Mokly Cloud treats each path segment that starts with a dot as private,
    and GitHub Pages skips paths that start with `.` or `_`.
  - On 2026-11-28 the user chose, for now, that each segment that starts
    with a dot is written in a form that starts with a letter, such as
    `dot-storybook` for `.storybook`, in every generated route. No route that
    worked before changes. Mokly's own `node_modules/.mokly-roots/` segment becomes
    `dot-mokly-roots`.
  - On 2026-11-30 the user chose one more route form under the Vite adapter,
    for the stylesheets that several folder graphs link. When the
    roots name several Storybook folders, each folder graph after the first
    that renders a screen or a component delivers its renderer stylesheet at
    `styles/{folder path}/{renderer module path}.css`, with both paths in the
    route form, such as `styles/packages/ui/dot-storybook/src/renderer.tsx.css`.
    The first such graph keeps the route of the renderer module.
  - The configuration parts change keeps that form and extends it. The user
    chose parts on 2026-12-03, option E, "parts as the unit of setup": each
    product of a catalogue is a part with its own base folder, renderer, and
    Storybook folder, and each part has its own Vite setup, the merged setup
    of its Storybook folder or else the app setup of its base folder. Each
    setup has its own folder graph. On 2026-12-06 the user chose that a graph
    bundles a copy of a part's renderer stylesheet exactly when a document
    links that copy, and that each story document links the renderer
    stylesheet of its own part. So a later graph delivers a copy also when it
    renders only the stories or the HTML entries of a part. The core has
    bundled that copy since 2026-12-08, when each renderer module became a
    stylesheet delivery root, once for each graph whose documents link its
    copy. A
    design call of 2026-12-03 on the parts plan gave the later graph of an
    app setup the route
    `styles/{base folder path}/vite-app/{renderer module path}.css`. It
    writes the repository root, an empty path, as the escaped empty segment
    `x~`, such as `styles/x~/vite-app/src/renderer.tsx.css`. Mokly builds
    the app setup and that route since 2026-12-08. That call names this item
    as the place that can change the form with the other routes.
  - On 2026-12-01 the user chose to escape the folder part of that
    later-graph route, and a design call of track H of the same date set the
    form of the escape. The section "Routes Of Later Graphs" of
    `docs/protocol/mokly-imported-styles-graph-routes.md` states both rules,
    and the app setup route. A folder segment
    whose route form fails the portable segment rule at its position is
    written as `x~` and the lowercase hexadecimal of the UTF-8 bytes of the
    source segment, such as `x~4061636d65` for `@acme`. So
    `packages/@acme/ui/.storybook` gives
    `styles/packages/x~4061636d65/ui/dot-storybook/{renderer module path}.css`.
    Each other segment keeps its route form, so no route that worked before
    changes. Removing `x~` and decoding the hexadecimal gives the source
    segment back. A real directory whose name equals an escaped form keeps its
    name, and the route collision check fails a build where two folders then
    give one route. The function `paths::escape_segment` in
    `crates/mokly-css/src/paths.rs` writes the escape, so option D below can
    reuse it. Option B below would replace that later-graph route. The answer
    here should also choose a bounded form for a long escaped segment, or
    record the host limit. The renderer module path and every other route
    keep the `dot-` form of 2026-11-28.
  - An escaped segment is twice as long as its source in bytes, plus 2. So a
    rejected folder segment of more than 126 bytes gives a route segment of
    more than 255 bytes, the file name limit of common file systems such as
    ext4. Track H reproduced it on 2026-12-01: a Storybook folder segment of
    127 bytes with a space gave an escaped segment of 256 bytes, and a static
    build failed with exit status 1 and
    `[mokly/export-invalid] stat failed at {stage directory}/static/mokly-generated/styles/packages/x~7569...: File name too long (os error 36)`.
    Before the escape, such a folder failed the build too, because its route
    failed the portable segment rule. No protocol page states a limit on the
    length of a route segment.
  - Storybook and Vite write flat names with a content hash, such as
    `assets/preview-3f9a1c.css`. Their main reason is caching: a changed file
    gets a new URL, so hosts can cache each file forever.
  - Mokly does not need hashes against stale copies. Serve sends
    `Cache-Control: no-store` (`docs/protocol/mokly-runtime.md:134`). A
    static build is served with `no-cache` revalidation
    (`docs/protocol/mokly-export-delivery.md:93`). Mokly Cloud serves ordinary
    assets with `no-cache` and a SHA-256 `ETag`
    (`docs/protocol/cloud/catalogue-delivery.md:39-41`). A comparison
    generation already has a content-addressed folder.
- **Problem:** The `dot-` form of 2026-11-28 keeps source paths in routes. Outside the folder part
  of a later-graph renderer route, a file whose name has a space, a non-ASCII
  letter, or a Windows device name still fails the build, and a real
  `dot-storybook` folder beside `.storybook` collides. An escaped segment can
  pass the file name limit of the host and fail the build. Every page
  load also sends one revalidation request for each stylesheet and asset.
- **Impact if no action:** The route form stays a protocol and Mokly Cloud
  contract. Each later change of it changes every published URL, the contract
  fixtures, and the Changes, move, and cache rules at once.
- **Root question:** Which route form should Mokly use for delivered
  stylesheets and assets in the long term, so that every source file name
  works on every host, and Changes, moves, and caches keep a stable identity
  for each file?
- **Options:**
  - **A.** Keep the `dot-` form of 2026-11-28: source-path routes, with
    leading dots written as `dot-`, and the `x~` escape of 2026-12-01 only in
    the folder part of a later-graph renderer route. No route that works today
    changes. Rejected names outside that folder part still fail, and a
    rejected folder segment of more than 126 bytes fails at the file name
    limit of the host. Effort: Small, because track E builds the `dot-` form
    and track H builds the escape.
  - **B.** Flat names with a path hash, such as
    `styles/preview.tsx-3f9a1c7b.css` and `assets/logo-9c0d1e2f.svg`. Every
    file name works, and routes stay stable for Changes and the caches. Every
    route changes, a route no longer shows the source folder, warnings need a
    map back to the source path, and moves must map through stored source
    paths. It changes the route rules of about six protocol pages, the Rust
    route code, its tests, and the Mokly Cloud contract fixtures. Effort:
    Large.
  - **C.** Flat names with a content hash, as Vite does. Hosts can then cache
    every file forever. Each edit changes the route, so Changes sees a
    removed and an added file, moves lose their route map, and Serve must
    rewrite every document that links an edited file. Each of these needs a
    new mechanism. Effort: Large.
  - **D.** Keep source-path routes, and escape every segment that the portable
    rule rejects, such as dots, spaces, and non-ASCII letters, in one
    reversible form. The `x~` escape of 2026-12-01 and
    `paths::escape_segment` can be that form. Every file name works, names
    get hard to read, and a few routes that work today change. A long
    rejected name passes the file name limit of the host in its escaped form,
    so D needs a bounded form, such as a digest for a long segment, or a
    recorded host limit. Effort: Large.
  - **E.** Do A or B, and add a content-hash query string to each reference,
    such as `?v=3f9a1c`, for immutable caching. The route keeps its identity,
    but Changes compares references with their query, so each edit changes
    the reference in every linking document. Effort: Medium.
- **Left out:** A rewrite of routes at publish time, because publish uploads
  the output of `build`, and Serve and the static build would then use other
  routes than Mokly Cloud.
- **Wider fix:** B, because it removes every rejected-name failure and keeps
  a stable identity for each file.
- **Previous examples:**
  - The `.mokly-roots` segment that Mokly Cloud rejects, recorded in the
    [Storybook plan](https://github.com/mokly-ai/mokly/blob/a362ee6416fa841b0b60c542d955da4bc000e8ae/plans/storybook-support.md?plain=1#L4302).
  - The design call of 2026-12-01 on the `x~` escape of the folder part of a
    later-graph renderer route, described in the background.
- **Related:**
  - `plans/follow-ups/css-root-route-diagnostic.md`: the same cause. A root
    module whose path fails the portable segment rule fails the build, and
    the terminal shows that failure inside an internal error wrapper. Options
    B and D here would give every path a route and remove that failure. That
    item still fixes the wrapper for a missing CSS `@import`.
  - `plans/follow-ups/dot-route-loses-extension.md`: the same route rule. Its
    option B is the broad renaming of this item, so one answer settles both.
    Its options A and C change only the spelling of the current route form,
    also of the folder part of a later-graph route.
  - [shared-preview-css-per-folder.md](./shared-preview-css-per-folder.md): the
    answer here can change the route text of its options B and C, which give the
    later sheets of a shared preview file a route.
  - `plans/follow-ups/entry-path-has-no-length-limit.md`: the same failure
    class. Serve accepts an entry path whose segment or output path the
    static build cannot write, and the build fails with "File name too long
    (os error 36)" or "is not portable". A recorded host limit for option D
    here can serve both items, and its option C, a check of each output path
    in serve, covers both.
- **Recommendation:** A, until a user reports a file name that the portable
  rule rejects, or until Mokly Cloud needs immutable asset caching. B is then
  the next step, and C is not worth its new mechanisms while revalidation
  keeps every copy current.
- **Action:** ask the user, because every option except A changes the route
  contract that Mokly Cloud and every published catalogue use, and the user
  asked for this re-review.
