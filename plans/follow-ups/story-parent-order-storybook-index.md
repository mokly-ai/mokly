# Some export forms misorder or repeat stories

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 304, with the new problem of its check. Review round 2 of the same milestone added the options F, G, and H, the type-only export case, and the wrong comment, from finding 553 and the re-check of finding 304.
- **Location:** `packages/mokly/src/sidecar/export-name-cache.ts:75-98`, the `orderedNames` function, which reads only `Identifier` declarators at line 89 and the `id` of each other declaration at lines 90-95. `packages/mokly/src/sidecar/export-order.ts:3`, the comment, and `:4-18`, the `orderedExports` function. `packages/mokly/src/sidecar/story-reader.ts:89-114`, where `readStories` selects the included stories in that order. `packages/mokly/src/sidecar/stories.ts:69`, where the first story becomes the parent, and `:18-46`, the `withStorybookIds` function. `packages/mokly/src/sidecar/story-ids.ts:28-69`, the `storyIds` function, which caches the IDs, `:71-109`, the `indexedIds` function, which parses a stories file with Storybook's indexer, and `:111-127`, the `indexedTitle` function. `packages/mokly/src/sidecar/vite-declaring-exports.ts:130-170`, the `bindingNames` function. `packages/mokly/src/sidecar/README.md:94`. `tests/sidecar_export_order.test.ts:9-52`, `tests/sidecar_storybook.test.ts:59`, and `tests/sidecar_storybook_exports.test.ts:129`. `docs/protocol/mokly-storybook.md:107-116` ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants): "The first included story in source order ..."), section "The Entry And Its Variants". `docs/guides/authoring/storybook.md:47` and `:296`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option F changes the source-order rule of `docs/protocol/mokly-storybook.md`, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Parent page:** the main page of a stories entry. It renders the first
    included story. Each other included story becomes a variant page.
  - **File index:** the list of stories that Storybook's indexer, the
    `CsfFile` parser of `storybook/internal/csf-tools`, reads from one stories
    file.
  - **`storySort`:** the preview setting `parameters.options.storySort`. It
    sorts the entries of Storybook's index after Storybook combines the file
    indexes.
  - **Autodocs page:** the docs page that Storybook makes for a stories file
    whose stories have the `autodocs` tag.
  - **Destructured declaration:** an export such as
    `export const { Zebra, Yak } = stories`, which binds several names in one
    declaration.
- **Background:**
  - The first included story in source order is the parent page, under
    `docs/protocol/mokly-storybook.md:107-116`
    ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants):
    "The first included story in source order ..."). On 2026-11-06 the user
    chose
    this rule, because it matches Storybook's docs page. The guide states
    the same order at `docs/guides/authoring/storybook.md:47` and `:296`, and
    the sidecar README at `packages/mokly/src/sidecar/README.md:94`.
  - Mokly reads the order from the source, because the compiled module lists
    its exports in another order. On the esbuild path, esbuild sorts the
    export object by name. Under the Vite adapter, Vite's module runner
    defines the export keys in the order of the transformed module, at
    `node_modules/vite/dist/node/module-runner.js:1255`.
  - `orderedNames`, at `export-name-cache.ts:75-98`, reads export
    specifiers, `export default`, and each `Identifier` declarator of a
    variable declaration. It also reads the `id` of each other declaration,
    at lines 90-95. So it also lists the names of `export type` and
    `export interface`.
  - `orderedExports` adds each other export name in the key order of the
    compiled module, at `export-order.ts:13-14`. It keeps each listed name
    that the module exports, also a name that the list holds twice. Its
    comment at line 3 says that JavaScript sorts the keys. This is wrong for
    both compile paths.
  - Since the commit `fix(sidecar): compose eligible stories individually` of
    2026-12-01, `readStories` builds one ordered list of the included stories
    from `orderedExports`, before any composition, at
    `story-reader.ts:89-114`. `describeStoryFile` makes the first story of
    that list the parent, at `stories.ts:69`.
  - Storybook 10.6.2's indexer records a story for an `Identifier`
    declarator, a function declaration, and an export specifier. It records
    none for a destructured declaration, a class, a type, or a name of
    `export *`. A probe with each of these forms listed `Fn, Spec, Id`. The
    indexer orders the file index by an authored `__namedExportsOrder` when
    the file has one.
  - Storybook then combines the file indexes and sorts all entries with the
    preview's `storySort`, at
    `node_modules/storybook/dist/core-server/index.js:17065-17067`. The sort
    is stable, at `:9704-9707`, so a sort of one file alone keeps the
    relative order of the whole index. The sidebar and the docs page of an
    MDX file show the sorted order, through `componentStoriesFromCSFFile` at
    `node_modules/storybook/dist/preview/runtime.js:35425-35428`.
  - An autodocs page keeps only the stories with the `autodocs` tag, at
    `runtime.js:36452`. So it shows first the first story in sorted order
    that has the tag.
  - `describe` is the sidecar request that lists the stories of a
    generation. Its `storybookEntries` field gives the `stories` entries of
    each Storybook folder, at `stories.ts:21`.
  - `indexedIds`, at `story-ids.ts:71-109`, runs `loadCsf(...).parse()` of the
    indexer to read the Storybook IDs, and `storyIds`, at lines 28-69, caches
    them. `withStorybookIds` calls `storyIds` only for a stories file whose
    folder has entries in `storybookEntries`, at `stories.ts:26-30`. When one
    of those entries matches the file, `indexedTitle`, at
    `story-ids.ts:111-127`, gives Storybook's automatic title, at lines 36-38
    and 81-83.
- **Problem:**
  - The source reader skips the names of destructured declarations. An
    in-memory esbuild probe declared `Zebra` and `Yak` together in one
    destructured declaration before `Alpha`. The sidecar ordered
    `Alpha, Yak, Zebra` and made `Alpha` the parent. Under the Vite adapter,
    the module defines `default, Zebra, Yak, Alpha`, so Mokly orders
    `Alpha, Zebra, Yak`. So `Alpha` is the parent on both paths.
  - A stories file of this shape shows the case: a meta default export, then
    `export const { Zebra, Yak } = { Zebra: {}, Yak: {} }`, then
    `export const Alpha = {}`.
  - For the source order `Zebra, Yak, Alpha, First, Rest, Deep`, the esbuild
    path returned `Alpha, Deep, First, Rest, Yak, Zebra`. The sources of the
    probes are not recorded. A file that adds
    `export const { First, ...Rest } = ...` and a nested pattern for `Deep`
    after `Alpha` shows the same order.
  - Storybook's indexer lists none of the destructured stories, so its docs
    page also starts with `Alpha`. Every story still renders in this case.
  - Mokly ignores an authored `__namedExportsOrder`. A probe gave
    `Alpha, Zebra` in Storybook and `Zebra` as Mokly's parent. A file that
    exports `Zebra` and then `Alpha`, each with `export const`, and
    `export const __namedExportsOrder = ["Alpha", "Zebra"]` shows the case.
  - Mokly reads no `storySort`. With
    `storySort: { method: "alphabetical", includeNames: true }`, Storybook
    sorts `Zebra, Alpha` into `Alpha, Zebra`. Its sidebar and its docs page
    then start with `Alpha`, and Mokly makes `Zebra` the parent.
  - An autodocs page skips a story with `!autodocs`. A probe with the meta
    tag `autodocs`, then `Zebra` with `!autodocs`, then `Alpha`, and no
    `storySort` gave the index order `Zebra, Alpha` and `Alpha` first on the
    docs page.
  - A type-only export with the name of a story lists that story twice. A
    probe of `orderedExports` on `export type Primary`, then
    `export const Secondary`, then `export const Primary` gave
    `Primary, Secondary, Primary`. So the parent `Primary` repeats as a
    variant. When `Secondary` comes first, `Primary` gives two variants at
    one path, and the build fails with `duplicate-path`, from
    `crates/mokly-catalogue/src/identity.rs:172-175`. The path rules call
    this code a build failure, at `docs/protocol/mokly-paths.md:147`
    ([Diagnostics](../../docs/protocol/mokly-paths.md#diagnostics): "Every
    message below is a build failure ..."). So the
    severity of the item is High. Storybook's indexer lists each of these
    stories once. On `origin/main`, such a name also came twice, as two
    variants.
  - The test at `tests/sidecar_export_order.test.ts:9-52` expects a
    destructured name in the fallback position, at line 37. It also expects
    the name `Shared` twice, from `export interface Shared` and
    `export const Shared`, at lines 34-35.
- **Screenshot:** None, because the problem needs its own reproduction
  project in a running Serve. A picture would show the parent route of the
  probe file in Browse, with a box around the Story row that shows `Alpha`
  where the source order gives `Zebra`.
- **Impact if no action:** The parent route can render another story than
  the rule gives, or than Storybook shows first. A different set of stories
  then gets variant routes. A type export with the name of a story repeats
  that story, or it stops the build with `duplicate-path`.
- **Root question:** Which order of a file's stories decides its parent page
  and its variants, so that the parent is the story that Storybook shows
  first, and each story comes once, for every export form?
- **Options:**
  - **A.** Parent: the first included story in source order, with the names
    of destructured declarations. Read the names of object and array binding
    patterns in the export-order reader, and skip each type-only declaration.
    Add one story test that checks the parent and the variant order. Limit:
    as with B and C, the parent becomes `Zebra`, which Storybook does not
    list. `__namedExportsOrder` and `storySort` stay ignored. Effort: Small.
  - **B.** Parent: as A. Use Babel's binding extraction in the shared reader,
    order the names by source position, and skip each type-only declaration.
    Costs: it needs `@babel/types` at run time, which no workspace manifest
    declares, and all sidecar imports of it are types today. Babel's helper
    returns the names breadth-first, so B must sort them: for the source
    order `Deep, Zebra, Rest`, it returned `Zebra, Rest, Deep`.
    `getBindingIdentifiers` returns function parameters only when it runs on
    a function node. So B calls it on each declarator `id`, or it uses
    `getOuterBindingIdentifiers`. Limit: as A. Effort: Small.
  - **C.** Parent: as A. Move `bindingNames` from `vite-declaring-exports.ts`
    into the shared export-name module, call it from `orderedNames`, and skip
    each type-only declaration. One walker then serves stories, entry
    modules, and the Vite declaring exports, with no new dependency and no
    sort. Update the test at lines 34-35 and 37, and add a parent and variant
    order test beside `tests/sidecar_storybook.test.ts:59`. Limit: as with A
    and B, the parent becomes `Zebra`, which Storybook does not list, so the
    parent page has no Storybook ID and no Storybook link. Effort: Small.
  - **D.** Parent: the first included story of the file index.
    - Take the order of `loadCsf(...).parse().indexInputs`.
    - Put the stories that the indexer does not list after them, in source
      order from the walker of C. Skip each name that the list already holds.
    - When Storybook's parser throws, use today's order, so no new build
      failure appears. This also covers a file without a default export,
      which `parse()` rejects with `NoMetaError` and Mokly reads today, as
      the test at `tests/sidecar_storybook_exports.test.ts:129` shows.
    - Change "source order" to the new order in `mokly-storybook.md:107`
      ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants):
      "The first included story in source order ..."), in
      the guide at lines 47 and 296, and in the sidecar README at line 85.
    - This also covers an authored `__namedExportsOrder`. For the probe
      file, the parent stays `Alpha`.
    - Limit: the parent is the first story of Storybook's sidebar and docs
      page only when no `storySort` reorders the stories of the file, and no
      earlier story of an autodocs page has `!autodocs`. An edit of
      `__namedExportsOrder` moves the parent page and changes the variant
      routes of the file.
    - Costs: each stories file gets a parse, because `story-ids.ts` parses
      only the files of a folder with Storybook entries. `parse()` throws when
      the file gets no title and its meta has no `id`. For a file that an
      entry of `storybookEntries` matches, `indexedTitle` gives the title.
      For every other file, D needs a placeholder title, such as the slug of
      the file.
    - Effort: Medium.
  - **E.** Parent: as D. Also leave out each story that Storybook's indexer
    does not list, with no warning, as Mokly does for `!dev`. Mokly then
    shows the same stories as Storybook's sidebar. Put the index check in the
    same inclusion step as the tag and filter checks, at
    `story-reader.ts:89-114`. Cost: it changes the rule for included stories,
    and it removes stories that Mokly lists today, also on `origin/main`. It
    also needs the fallback and the placeholder title of D. Effort: Medium.
  - **F.** Parent: the first included story of Storybook's sorted index of
    the file, which the sidebar and the docs page of an MDX file show first.
    - Do D. Then sort the entries of the file index as one file.
    - Read `storySort` from the source of the preview file with
      `getStorySortParameter` from `storybook/internal/csf-tools`, as
      Storybook's index does.
    - Sort the entries with `sortStoriesV7` from
      `storybook/internal/preview-api`. Mokly builds the `id`, `title`,
      `name`, `importPath`, and `tags` of each entry.
    - Put the stories that the index does not list after them, as in D.
      Keep the file index order when either call throws.
    - A probe with `{ method: "alphabetical", includeNames: true }` turned
      `Zebra, Alpha` into `Alpha, Zebra`.
    - Limits: a comparator that is not consistent can still give another
      order. An autodocs page shows another first story when an earlier
      story has `!autodocs`. A `storySort` edit can move the parent page and
      change the variant routes of each file that the sort touches.
    - Costs: F also needs D's placeholder title and the source of the
      preview file at `describe`.
    - Effort: Medium.
  - **G.** Parent: the first included story of Storybook's whole index.
    - Get the index of each Storybook folder from `buildIndex` in
      `storybook/internal/core-server`, run in the `main.*` worker. Order the
      included stories of each file by that index, with unlisted stories
      last.
    - G also follows custom indexers and preset `stories` entries.
    - Limits: an autodocs page shows another first story when an earlier
      story has `!autodocs`. A `storySort` edit can move the parent page and
      change the variant routes of each file that the sort touches.
    - Costs: it loads every preset and addon of `main.*`, and it indexes
      every stories file. `describe` becomes slower, and Serve gets more
      inputs. Mokly no longer reads the order of each stories file on its own
      at `describe`. The read rules of `docs/protocol/mokly-storybook-main.md`
      change.
    - Effort: Large.
  - **H.** Parent: the first story that Storybook's autodocs page shows. Do
    F. Then make the first included story in sorted order whose combined
    tags hold `autodocs` the parent. When no included story has the tag, the
    file has no autodocs page, so use the parent of F. Limits: the parent
    then differs from the first story of the sidebar and of an MDX docs page
    when an earlier story has `!autodocs`. An edit of an `autodocs` or
    `!autodocs` tag can move the parent page and change the variant routes
    of the file. Effort: Medium.
- **Left out:**
  - The export list of the compiled module. esbuild sorts it by name, so it
    cannot give the order on the esbuild path.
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
  - An authored parent setting. It fails the goal for a file that does not
    set it.
  - A `__namedExportsOrder` that the compiler writes from the source. C is
    better on every point.
  - A `storySort` that Mokly reads from the composed preview at run time. It
    accepts comparators that Storybook rejects: a probe with an imported
    comparator made Storybook's reader throw "should be defined inline".
  - A render of the docs page with `@storybook/addon-docs`. It needs a DOM
    render and an addon that Mokly does not install.
- **Wider fix:** F, changed from D by the second check of the review. F takes
  the order that Storybook's index and sort give, so the parent follows
  Storybook for each export form that the indexer lists. For the stories that
  the indexer does not list, F keeps the walker of C, so the names of
  `export *` stay in the fallback position, as under B and D. G is wider,
  because it also follows custom indexers, but it is Large. H follows only
  the autodocs page, so a tag that hides a story from the docs would also
  move its parent page.
- **Previous examples:** None found.
- **Related:**
  - [storybook-link-id-url-check.md](./storybook-link-id-url-check.md): the
    same code, for options D, E, F, and H. They read
    `loadCsf(...).parse().indexInputs` in `story-ids.ts`, where that item
    changes the ID check. Use one parse and one cache. G takes the order from
    `buildIndex` in place of that parse.
  - [vite-plugin-generated-declaring-exports.md](./vite-plugin-generated-declaring-exports.md):
    the same code, for option C, and for the fallback of D to H, which uses
    the walker of C. That item changes the declared exports in
    `vite-declaring-exports.ts`, which holds the `bindingNames` walker that
    C moves. They do not conflict.
  - [upgrade-guide-calls-every-story-a-variant.md](./upgrade-guide-calls-every-story-a-variant.md):
    it copies the source-order rule of the section "The Entry And Its
    Variants". Under D to H, its copy follows the new order rule.
  - [storybook-listing-composition-failures.md](./storybook-listing-composition-failures.md):
    a weak link. Both change the selection of the included stories in
    `readStories`, at `story-reader.ts:89-114`.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): the same file. This item cites `:47` and `:281` of `docs/guides/authoring/storybook.md`. Under option A of that item, those lines stay on that page and can move to other lines. Under its option B, the page moves to a new route and a new path. The branch that lands second updates the path and the lines. Neither item waits for the other.
- **Recommendation:** F, changed from D by the second check of the review. D
  gives the file index, but Storybook sorts the index with `storySort` before
  its sidebar and its docs page read it. F gives the first story of the
  sidebar and of an MDX docs page at the same Medium effort. F differs from
  an autodocs page only when an earlier story has `!autodocs`. H follows
  that page, but then a tag that only hides a story from the docs also moves
  the parent page and the variant routes, and the parent differs from the
  first story of the sidebar. A, B, and C move the parent to a story that
  Storybook does not show and cannot link. If the user keeps the words
  "source order", apply C.
- **Action:** ask the user, because F changes the source-order rule of
  `docs/protocol/mokly-storybook.md`, and no recorded user decision covers
  that change.
- **Done when:** The parent page of each stories file follows the chosen
  order rule, and each story comes once. Tests show it with a destructured
  export, an authored `__namedExportsOrder`, and a type-only export with the
  name of a story. The section "The Entry And Its Variants" names the chosen
  order. It also says whether a preview `storySort` and a story with
  `!autodocs` move the parent, and a test shows each case that the chosen
  option covers. The guide, the sidecar README, and the comment at
  `export-order.ts:3` agree with the code. The status line of
  `docs/protocol/mokly-storybook.md` then no longer names this case.
