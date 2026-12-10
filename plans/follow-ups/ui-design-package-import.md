# Design mockups import the UI package by path

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from PR #243 and its completed plan, the follow-up
  of finding 1 of its first review.
- **Location:** 39 repository-path imports of `@mokly/ui` in 33
  design library files. The shared design sheets and screen files have
  56 more imports in 41 files. Search the TypeScript and CSS files
  under `docs/design` for `packages/ui/src` to list them. The decision in
  force is in `docs/protocol/mokly-design-components.md`.
- **Reason:** On 2026-10-28 the user chose repository-path imports for now,
  and no choice approves the switch, which needs the core fix for built
  repository packages in Changes.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **`@mokly/ui`:** the shared UI package under `packages/ui`. It holds the
    presentational components of the Browse shell and their CSS.
  - **Design library:** the shared mockup components under
    `docs/design/specs/library`, with their styles under
    `docs/design/design-library`.
  - **Built repository package:** a workspace package whose `exports` point
    to its `dist` build output, which Git ignores.
- **Background:**
  - The design library renders the appearance selector through
    `@mokly/ui`. Since PR #249 of 2026-10-30, it also renders the top bar
    and the catalogue navigation with its tree through the package. It also
    renders the change status, the tag chip, the tag picker, the metadata
    row, the prop field, the empty state, and the comparison panes through
    the package. Since PR #664 of 2026-12-03, it renders the external link
    through the package. Since the live presence branch of 2026-12-04, it
    renders the cursor, the row readers and the selection of another reader
    through the package, and its schemas read the people colours of the
    package palette. The reader's own selection stays a design copy. The
    appearance
    selector sheet also imports the CSS of the change mark, which the
    selector renders. The views
    import the package sources by repository path, such as
    `../../../../../packages/ui/src/appearance-selector/appearance-selector.js`.
    The sheets import the package CSS by repository path too. These imports
    started with five lines at `f93afcea`. The location above gives the current count.
  - The decision in force names the sheets of the design library. Its reason,
    that the base side of a comparison renders from Git, holds for every
    design file.
  - On 2026-10-28 the user chose this repository-path import, option A,
    "for now". A package-name import resolves to `dist`, and the base side
    of a later Changes comparison renders from Git, which has no `dist`. The
    base would fail to bundle, and Changes would go unavailable.
  - The user rejected package-name imports with Changes unavailable on later
    bases, option B. The user rejected for now a source export condition,
    option C, because the CSS would still need the relative import, and the
    release manifest check would need an exception.
  - Option D, the core fix for built repository packages in Changes, is a
    separate plan that the user picks up.
  - `docs/protocol/mokly-design-components.md:75-78` states the decision in
    force: the repository path, not the package name.
- **Problem:** The mockups reach the package through deep relative paths
  instead of its public name. The Rust design fixtures and the packed
  consumer smoke test copy `packages/ui/src` for the same reason.
- **Impact if no action:** The mockups do not test the public entry points
  of `@mokly/ui`. A broken export can pass the mockup checks, and each new
  package component adds more deep paths.
- **Root question:** How do the design mockups use `@mokly/ui` through its
  public name while each Changes side still bundles from its own files?
- **Options:**
  - **A.** Keep the repository-path imports, as the user chose on
    2026-10-28. Effort: Small.
  - **B.** Import by package name, and accept that Changes is unavailable on
    later bases. Effort: Small.
  - **C.** Add a source export condition to `@mokly/ui`, so that a
    package-name import resolves to its sources. The CSS keeps the relative
    import. Effort: Medium.
  - **D.** After the core fix for built repository packages lands, import
    `@mokly/ui` by package name in the design library, the shared design
    sheets and the design screens: all 95 lines. Update the design
    components contract. Effort: Large.
- **Left out:** None. The options keep the letters of the user's decision of
  2026-10-28.
- **Wider fix:** D. Built repository packages in Changes let every
  workspace package be imported by name on both sides.
- **Previous examples:** The Rust design fixtures and the packed consumer
  smoke test both copy `packages/ui/src`.
- **Related:**
- **Related:**
  - `plans/follow-ups/design-copies-of-package-parts.md`: its option B makes the design mockups render more package parts by repository path, and option D here changes how the design imports the package. Apply them in one order, so that the new imports follow the chosen way.
  - `plans/follow-ups/storybook-row-rule-single-source.md`: its
    option B adds design library files that import a new `@mokly/ui` row by
    repository path. The answer here decides the form of those imports.
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: its option
    B makes five design parts and the design glyphs render `@mokly/ui`
    parts, and its options C and D make all eleven parts do so. Each moved
    part adds at least one view import and one sheet import by repository
    path. The answer here decides the form of those imports.
  - [docs-deny-package-canvas-parts.md](docs-deny-package-canvas-parts.md):
    its option C makes eleven Canvas library parts render package
    components, which adds a view import and a sheet import for each part.
    The answer here decides the form of those imports too.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same imports. Its option C adds repository-path imports of a new package sheet to `docs/design/design-canvas-changes.css` and `docs/design/design-library/inspector/metadata-row.css`, in the form that this item settles. Neither item waits for the other.
  - `plans/follow-ups/design-rows-anchor-readers-by-css.md`: the steps that
    its options B, C and D share add the readers and avatar stylesheets of
    `@mokly/ui` to the catalogue navigation sheet by repository path. The
    answer here decides their form.
- **Recommendation:** D. It removes the deep paths without losing Changes,
  once its prerequisite lands.
- **Action:** decide after merge, because D changes the repository-path import
  decision of 2026-10-28 in `docs/protocol/mokly-design-components.md`.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/ui-package.md?plain=1#L501).
