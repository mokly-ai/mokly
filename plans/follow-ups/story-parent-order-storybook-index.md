# Destructured exports choose the wrong parent story

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 304, with the new problem of its check.
- **Location:** `packages/mokly/src/sidecar/export-name-cache.ts:75-98`, the `orderedNames` function, which reads only `Identifier` declarators at line 89. `packages/mokly/src/sidecar/export-order.ts:4-18`, the `orderedExports` function. `packages/mokly/src/sidecar/story-reader.ts:89-114`, where `readStories` selects the included stories in that order. `packages/mokly/src/sidecar/stories.ts:69`, where the first story becomes the parent, and `:18-45`, the `withStorybookIds` function. `packages/mokly/src/sidecar/story-ids.ts:77-108`, which parses a stories file with Storybook's indexer. `packages/mokly/src/sidecar/vite-declaring-exports.ts:130-170`, the `bindingNames` function. `tests/sidecar_export_order.test.ts:9-52` and `tests/sidecar_storybook.test.ts:59`. `docs/protocol/mokly-storybook.md:87-96`, section "The Entry And Its Variants". `docs/guides/authoring/storybook.md:47` and `:281`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option D changes the source-order rule of `docs/protocol/mokly-storybook.md`, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Parent page:** the main page of a stories entry. It renders the first
    included story. Each other included story becomes a variant page.
  - **Storybook's indexer:** the `CsfFile` parser of
    `storybook/internal/csf-tools`, which lists the stories of a file for
    Storybook's sidebar and docs page.
  - **Destructured declaration:** an export such as
    `export const { Zebra, Yak } = stories`, which binds several names in one
    declaration.
- **Background:**
  - The first included story in source order is the parent page, under
    `docs/protocol/mokly-storybook.md:87-96`. On 2026-11-06 the user chose
    this rule, because it matches Storybook's docs page. The guide states
    the same order at `docs/guides/authoring/storybook.md:47` and `:281`.
  - Mokly reads the order from the source, because a compiled module lists
    its exports in another order. `orderedNames` reads export specifiers,
    `export default`, a function or class declaration, and each `Identifier`
    declarator of a variable declaration, at `export-name-cache.ts:75-98`.
  - `orderedExports` then adds each other export name in the order of the
    module namespace keys, which JavaScript sorts, at `export-order.ts:13-14`.
  - Since the commit `fix(sidecar): compose eligible stories individually` of
    2026-12-01, `readStories` builds one ordered list of the included stories
    from `orderedExports`, before any composition, at `story-reader.ts:89-114`.
  - Storybook 10.6.2's indexer records a story only for an `Identifier`
    declarator. It orders the stories by an authored `__namedExportsOrder`
    when the file has one. Its docs page lists only the indexed stories,
    through `componentStoriesFromCSFFile` at
    `node_modules/storybook/dist/preview/runtime.js:35425`.
  - `story-ids.ts:77-108` runs `loadCsf(...).parse()` of the indexer to read
    the Storybook IDs. `withStorybookIds` calls it only for a stories file
    whose folder the request gives Storybook entries for, at
    `stories.ts:26-30`.
- **Problem:**
  - The source reader skips the names of destructured declarations. An
    in-memory esbuild probe declared `Zebra` and `Yak` together in one
    destructured declaration before `Alpha`. The sidecar ordered
    `Alpha, Yak, Zebra` and made `Alpha` the parent.
  - A stories file of this shape shows the case: a meta default export, then
    `export const { Zebra, Yak } = { Zebra: {}, Yak: {} }`, then
    `export const Alpha = {}`.
  - For the source order `Zebra, Yak, Alpha, First, Rest, Deep`, it returned
    `Alpha, Deep, First, Rest, Yak, Zebra`. The sources of the probes are not
    recorded. A file that adds `export const { First, ...Rest } = ...` and a
    nested pattern for `Deep` after `Alpha` shows the same order.
  - Storybook's indexer lists none of the destructured stories, so its docs
    page also starts with `Alpha`. Every story still renders, so the severity
    is Medium.
  - Mokly ignores an authored `__namedExportsOrder`. A probe gave
    `Alpha, Zebra` in Storybook and `Zebra` as Mokly's parent. So the parent
    can differ from the first story of Storybook's docs page. A file that
    exports `Zebra` and then `Alpha`, each with `export const`, and
    `export const __namedExportsOrder = ["Alpha", "Zebra"]` shows the case.
  - The test at `tests/sidecar_export_order.test.ts:9-52` expects a
    destructured name in the fallback position, at line 37.
- **Screenshot:** In Browse, open the parent route of the probe file, and box
  the Story row that shows `Alpha` where the source order gives `Zebra`.
- **Impact if no action:** The parent route can render another story than
  the rule gives, or than Storybook's docs page shows first. A different set
  of stories then gets variant routes.
- **Root question:** Which story order must a stories file use, so that its
  parent page is the story that Storybook's docs page shows first?
- **Options:**
  - **A.** Read the names of object and array binding patterns in the
    export-order reader. Add one story test that checks the parent and the
    variant order. Cost: as with B and C, the parent becomes `Zebra`, which
    Storybook does not list, and `__namedExportsOrder` stays ignored.
    Effort: Small.
  - **B.** Use Babel's binding extraction in the shared reader, and order the
    names by source position. Costs: it needs `@babel/types` at run time,
    which no workspace manifest declares, and all sidecar imports of it are
    types today. Babel's helper returns the names breadth-first, so B must
    sort them, and it also returns function parameters. Effort: Small.
  - **C.** Move `bindingNames` from `vite-declaring-exports.ts` into the
    shared export-name module, and call it from `orderedNames`. One walker
    then serves stories, entry modules, and the Vite declaring exports, with
    no new dependency and no sort. Update the test at line 37, and add a
    parent and variant order test beside `tests/sidecar_storybook.test.ts:59`.
    Risk: as with A and B, the parent becomes `Zebra`, which Storybook does
    not list, so the parent page has no Storybook ID and no Storybook link.
    Effort: Small.
  - **D.** Order the included stories by Storybook's indexer:
    - Take the order of `loadCsf(...).parse().indexInputs`.
    - Put the stories that the indexer does not list after them, in source
      order from the walker of C.
    - When Storybook's parser throws, use today's order, so no new build
      failure appears.
    - Change "source order" to Storybook's story order in
      `mokly-storybook.md:87` and in the guide at lines 47 and 281.
    - This also covers an authored `__namedExportsOrder`. For the probe
      file, the parent stays `Alpha`.
    - Costs: each stories file gets a parse, because `story-ids.ts` parses
      only the files of a folder with Storybook entries. A file without a
      title needs a placeholder title, such as the slug of the file, because
      `parse()` throws without one.
    - Effort: Medium.
  - **E.** Leave out each story that Storybook's indexer does not list, with
    no warning, as Mokly does for `!dev`. Mokly then shows the same stories
    as Storybook's sidebar. Cost: it changes the rule for included stories,
    and it removes stories that Mokly lists today, also on `origin/main`. It
    also needs the fallback and the placeholder title of D. Effort: Medium.
- **Left out:**
  - The export list of the compiler. JavaScript sorts it by name, so it
    cannot give the order.
  - A warning for a story that Storybook does not list. It does not decide
    the order, and it would make `--strict` fail for a file that Storybook
    accepts.
  - A change of the docs only. Today's order of the other names is the
    compiler's key order, so the rule would name a detail of the
    implementation.
  - A reader for stories only, with entry modules unchanged. Entry modules
    use the export order only for the first location of a diagnostic, under
    `docs/protocol/mokly-entry-modules.md:61-63`, so one shared reader costs
    nothing more.
- **Wider fix:** D. It takes the order from the indexer that Storybook uses,
  so it needs no rule for each export form. B is a direct fix that leaves
  the names of `export *` in the fallback position and ignores
  `__namedExportsOrder`.
- **Previous examples:** None found.
- **Related:**
  - [storybook-link-id-url-check.md](./storybook-link-id-url-check.md): the
    same code, for options D and E only. Both read
    `loadCsf(...).parse().indexInputs` in `story-ids.ts`, where that item
    changes the ID check. Use one parse and one cache.
  - [vite-plugin-generated-declaring-exports.md](./vite-plugin-generated-declaring-exports.md):
    the same code, for option C only. That item changes the declared exports
    in `vite-declaring-exports.ts`, which holds the `bindingNames` walker
    that C moves. They do not conflict.
  - [upgrade-guide-calls-every-story-a-variant.md](./upgrade-guide-calls-every-story-a-variant.md):
    it copies the source-order rule of the section "The Entry And Its
    Variants". Under D, its copy follows the new order rule.
  - [storybook-listing-composition-failures.md](./storybook-listing-composition-failures.md):
    a weak link. Both change the selection of the included stories in
    `readStories`, at `story-reader.ts:89-114`.
- **Recommendation:** D, changed from the review's B by its check. D keeps
  the reason of the user's choice of 2026-11-06, a parent that matches
  Storybook's docs page, for every export form. A, B, and C move the parent
  to a story that Storybook does not show and cannot link. If the user keeps
  the words "source order", apply C.
- **Action:** ask the user, because D changes the source-order rule of
  `docs/protocol/mokly-storybook.md`, and no recorded user decision covers
  that change.
- **Done when:** The parent page of each stories file follows the chosen
  order rule, and a test with a destructured export and with
  `__namedExportsOrder` shows it. The status line of
  `docs/protocol/mokly-storybook.md` then no longer names this case.
