# A default-exported factory meta loses its title

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 1. The finding check found it while it checked the Storybook ids.
  The branch fixed the Storybook id of such a file and kept its entry title,
  which the base branch already had.
- **Location:**
  - `packages/mokly/src/sidecar/story-reader.ts:75`, where `readStories`
    takes `module.default` as the raw meta, and `:76`, where it makes the
    meta view from it.
  - `packages/mokly/src/sidecar/story-reader.ts:271-285`, `entryTitle`, and
    `packages/mokly/src/sidecar/story-ids.ts:18-25`, `storybookTitle`.
  - `docs/protocol/mokly-storybook.md:26`, the CSF Factories form, and the
    section "Names, Tags, And The Description".
- **Reason:** The defect predates the branch that found it, which fixed only
  the Storybook id of such a file.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **CSF Factories:** The Storybook story format in which `preview.meta()`
    gives a meta object and `meta.story()` gives each story.
  - **Factory meta:** The object that `preview.meta(input)` gives. In
    Storybook 10.6.2, `defineMeta` builds it as
    `{ _tag: "Meta", input, preview, story }`. The authored fields, such as
    `title`, live under `input`.
  - **Entry title:** The title of the component entry of a stories file,
    which the catalogue tree shows.
- **Background:**
  - The section "Stories Files" of `docs/protocol/mokly-storybook.md` lists
    the forms that Mokly reads. It names CSF Factories without a default
    export, and Mokly takes the meta and the preview of such a file from its
    stories.
  - Storybook also indexes a factories file that ends with
    `export default meta`. Its indexer reads the title from
    `preview.meta({ title })`.
  - `readStories` sets `rawMeta` to `module.default ?? factory?.meta.input`,
    at `story-reader.ts:75`. With `export default meta`, `module.default` is
    the factory meta, not its `input`.
  - Since the commit
    `fix(sidecar): select stories from enumerable meta fields` of
    2026-12-01, `readStories` also makes `meta`, a view of the own enumerable
    fields of `rawMeta`, at line 76. Selection and composition read that
    view.
  - `entryTitle` then reads the `title` and the `component` of `rawMeta`.
    Both live under `input`, so both are undefined. The title falls back to
    the stem of the file name, such as `menu` for `menu.stories.tsx`.
  - The section "Names, Tags, And The Description" says that the entry's
    title is the last segment of the meta `title`. Its decision is that the
    catalogue shows the names of Storybook's sidebar.
  - The line came with commit `0dc90753b` of 2026-11-20, which read CSF 2,
    CSF 3, and CSF Factories stories in one reader.
  - On 2026-11-28 the branch made the Storybook id of such a file follow
    Storybook's indexer, so the id uses `preview.meta({ title })`. The title
    code stayed as it was.
  - Not checked: line 134 gives the composition a copy of the meta view,
    with the top-level fields of the factory meta. Mokly's hook wrapper
    there finds no `beforeEach` at the top level of a factory meta. Nobody
    checked whether a `beforeEach` of the factory's `input` then escapes the
    cleanup of each render.
- **Problem:** A CSF Factories file that also has `export default meta` gets
  the factory meta as its meta. So its entry title ignores
  `preview.meta({ title })` and falls back to the file name.
- **Screenshot:** None, because nobody took a picture of the Browse tree row
  that shows the file name of such a file in place of its title.
- **Impact if no action:** The catalogue tree names such a stories entry by
  its file name, not by the name of Storybook's sidebar.
- **Root question:** How does a factories file with `export default meta`
  get the entry title that Storybook's sidebar shows?
- **Options:**
  - **A.** Read the authored fields of a factory meta. Effort: Small.
    - When `module.default` is a factory meta, use its `input` as the raw
      meta, at `story-reader.ts:75`. Storybook's `isMeta` tells.
      `readStories` already loads `storybook/internal/csf`, which exports
      it, at `story-reader.ts:72`. The meta view, the entry title, and the
      component then come from `input`.
    - Add a test for a factories file with `export default meta` and a
      literal `preview.meta({ title })`. The CSF Factories tests live in
      `tests/sidecar_storybook_exports.test.ts`.
    - Name the form with a default export in the section "Stories Files".
- **Left out:**
  - Take the entry title from the title that Storybook's indexer gives for
    the Storybook id. Mokly runs that indexer only when it read the root's
    `main.*` before the compile. So a root with `dir` and no `url` keeps the
    defect.
  - Reject a factories file with a default export. Storybook indexes it, and
    the protocol adds no error for a form that Storybook reads.
  - Change nothing. The tree then keeps a name that Storybook's sidebar does
    not show.
  - Only A meets the goal for every root, so the item has one option.
- **Wider fix:** A. One rule then reads the authored fields of each meta
  form, so each later reader of `meta` gets the factory's `input` too.
- **Previous examples:** Commit `bcbe15682` of 2026-11-24 fixed another
  difference between the evaluated exports and Storybook's selection of the
  stories of a factories file.
- **Related:**
  - `plans/follow-ups/describe-preview-error-names-a-story.md`: the same
    function, `readStories`. That item changes which file a preview error
    names. This item changes which meta `readStories` reads for a factories
    file. The two changes do not conflict.
  - `plans/follow-ups/story-errors-hide-fatal-cleanup-errors.md`: the same
    `beforeEach` cleanups of a render. That item changes how their errors
    reach the result. The note "Not checked" here asks whether a factory
    meta's `beforeEach` gets its cleanup at all.
  - [untitled-index-story-title.md](./untitled-index-story-title.md): the same
    `entryTitle` function, another defect. Neither item waits for the other.
  - [meta-inherited-title-component.md](./meta-inherited-title-component.md):
    the same code, the raw meta at `story-reader.ts:75` and the `entryTitle`
    function. That item reads the entry title and the component from the
    meta view, not from the raw meta, at lines 85 and 165. With both fixes,
    they come from the view of the meta that A here selects.
- **Recommendation:** A. It reads the fields that the author wrote, as
  Storybook does, and it also gives the composition the factory's `input`.
- **Action:** fix after merge, apply A, because the Low and Rare defect
  predates the branch, and the protocol already settles the title.
