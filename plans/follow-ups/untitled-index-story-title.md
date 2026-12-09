# An untitled `index.stories.tsx` gets the title `index`

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`: a new problem outside the scope that the check of finding 455 found.
- **Location:** `packages/mokly/src/sidecar/story-reader.ts:271-285`, the `entryTitle` function, whose file fallback is at line 283. On `origin/main`, the same fallback is at `packages/mokly/src/sidecar/stories.ts:63-67`. `tests/sidecar_storybook.test.ts:104`, the test of untitled stories files. `docs/protocol/mokly-storybook.md:181-190` ([Names, Tags, And The Description](../../docs/protocol/mokly-storybook.md#names-tags-and-the-description): "The entry's title is the last segment ..."), section "Names, Tags, And The Description". `docs/protocol/mokly-paths.md:63-64` ([Derivation](../../docs/protocol/mokly-paths.md#derivation): "An entry's slug `index`, from its file ..."), the index rule. The [title rules](../../docs/protocol/mokly-folders.md#titles) and [row rules](../../docs/protocol/mokly-folders.md#rows-and-clicks) for folders. `docs/guides/authoring/storybook.md`, section "Add a stories file". `node_modules/storybook/dist/preview/runtime.js:35503-35511`, the `sanitize2` function of Storybook's `autoTitle.ts`.
- **Reason:** The fallback is on `origin/main` before this branch, so the problem is outside the scope of its review. Each fix changes the title rule of `docs/protocol/mokly-storybook.md`, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Stories entry:** the component entry that Mokly makes from a stories
    file, with a parent page and a variant page for each other story.
  - **Slug:** the last segment of an entry's path. Without a `slug` field,
    it is the file name up to its first dot.
  - **Index entry:** an entry with the slug `index`. It adds no path
    segment, so it is the page of its folder.
- **Background:**
  - Without a meta `title`, the entry's title is the display name of the
    meta's component, else the component's name, else the slug of the file
    name, under `docs/protocol/mokly-storybook.md:181-190`
    ([Names, Tags, And The Description](../../docs/protocol/mokly-storybook.md#names-tags-and-the-description):
    "The entry's title is the last segment ..."). The slug is the
    file name up to its first dot, under
    `docs/protocol/mokly-entry-modules.md:69-72`.
  - The same paragraph gives the decision: "the catalogue shows the names of
    Storybook's sidebar", at lines 173-174. On 2026-11-06 the user chose
    Storybook's story names, tags, and description for the catalogue, and
    paths that stay derived from the file. That choice rejected paths from
    Storybook's titles and from its automatic titles, so the rejection
    covers paths, not displayed titles.
  - The slug `index` collapses, so the entry owns the path of its folder,
    under `docs/protocol/mokly-paths.md:63-64`
    ([Derivation](../../docs/protocol/mokly-paths.md#derivation): "An entry's
    slug `index`, from its file ...").
  - Since index 10, the folder record can name the folder. Without a record
    title, the index supplies the folder's title. The index row keeps its
    own entry title. An index alone takes the folder's place when the
    folder has no record.
  - Storybook's own automatic title drops a final `index` segment, so its
    sidebar shows the name of the folder. The rule is `sanitize2` of
    `autoTitle.ts`, at `node_modules/storybook/dist/preview/runtime.js:35503-35511`,
    version 10.6.2.
  - Since a guide change of 2026-12-01 on the same branch, the Storybook
    guide says that an untitled entry without a component name uses the
    file name up to its first dot, as its path does.
- **Problem:** An untitled `components/Button/index.stories.tsx` whose meta
  has no named component gets the title `index`, at `story-reader.ts:283`.
  The catalogue tree names the entry `index`. Storybook's sidebar names the
  same story `Button`.
- **Impact if no action:** The author can set a folder title in a folder
  record. The index entry still needs a meta `title` or a named component
  for a useful title.
- **Root question:** Which title does an untitled index stories file show,
  so that the tree names its folder as Storybook's sidebar does?
- **Options:**
  - **A.** For an untitled stories file whose slug is `index`, use the name
    of the directory that holds the file as the fallback title. Update the
    title rule of `mokly-storybook.md`, the Storybook guide, and the test at
    `tests/sidecar_storybook.test.ts:104`. Cost: one more case in the title
    rule. Effort: Small.
  - **B.** Take the whole file-name step from Storybook's own automatic
    title. It gives `Button.compact` for `Button.compact.stories.tsx`, as the
    sidebar shows, and the folder name for `index.stories.tsx`. Paths stay
    derived from the file, so B stays inside the choice of 2026-11-06. Cost: it changes the first-dot fallback that the
    guide now states, so a title and its path segment can differ. Effort:
    Medium.
  - **C.** Use the folder record's title as the fallback entry title. The
    record already names the folder. This option extends it to the index
    entry. Each such folder needs a record. Effort: Medium.
- **Left out:**
  - State the `index` title in the guide only. It fails the goal, because
    the tree and the breadcrumbs still show `index`.
  - A warning for an untitled index stories file. It fails `--strict` for a
    file that Storybook accepts, and it is a new check, which needs the user.
- **Wider fix:** B. One file-name rule then gives the titles of Storybook's
  sidebar for every file name.
- **Previous examples:**
  [factory-default-meta-loses-title.md](./factory-default-meta-loses-title.md):
  another case where an author sees a title from the file name.
- **Related:**
  - [factory-default-meta-loses-title.md](./factory-default-meta-loses-title.md):
    the same `entryTitle` function, another defect. Neither item waits for
    the other.
  - [meta-inherited-title-component.md](./meta-inherited-title-component.md):
    a weak link, the same `entryTitle` function. Under its option A, a meta
    that only inherits its `title` and its `component` also gets the file
    fallback here. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    a weak link, the same page, `docs/guides/authoring/storybook.md`. That item
    splits the guide into pages by concept. Its option A keeps the section "Add
    a stories file", which the **Location** here names, on that page. Its option
    B moves the page to a new path under `docs/guides/storybook/`. Options A and
    B here change the text of that section. Neither item waits for the other.
- **Recommendation:** A. It names the folder as Storybook's sidebar does, and
  it keeps the first-dot rule of other file names, which the guide states.
- **Action:** ask the user, because A changes the title rule of
  `docs/protocol/mokly-storybook.md`, and no recorded user decision covers
  that change. The decision at lines 173-174 supports A, but the title rule
  names the slug.
