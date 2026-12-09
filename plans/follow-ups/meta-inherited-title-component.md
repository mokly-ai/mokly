# An inherited meta title or component reaches the catalogue

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of `plans/storybook-support.md`: the new problem of the check of finding 503 outside the scope.
- **Location:** `packages/mokly/src/sidecar/story-reader.ts:75-76`, where `readStories` keeps the raw meta and makes the meta view, `:85`, where it reads the entry title from the raw meta, `:165`, where it returns the component of the raw meta, `:179-190`, the `enumerableStoryMeta` function, and `:271-285`, the `entryTitle` function. `packages/mokly/src/sidecar/story-ids.ts:18-25`, the `storybookTitle` function. `packages/mokly/src/sidecar/stories.ts:112-117`, where the component registers as the story component of the entry. `tests/sidecar_storybook_exports.test.ts:154-209`, the tests of inherited meta fields. `docs/protocol/mokly-storybook.md:134-135` ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants): "Under the story component use rules, each ..."), section "The Entry And Its Variants", and `:181-190` ([Names, Tags, And The Description](../../docs/protocol/mokly-storybook.md#names-tags-and-the-description): "The entry's title is the last segment ..."), section "Names, Tags, And The Description".
- **Reason:** The review that found this gap covered only the fixes of an earlier review, and these two reads of the raw meta were in the code before those fixes.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Meta:** the shared settings of a stories file, usually its default
    export.
  - **Inherited field:** a field that an object gets from its prototype, such
    as `title` in `{ __proto__: { title: "Forms/Button" } }`. The object does
    not hold the field as its own field.
  - **Story component:** the `component` of a meta. Mokly records each other
    render of it as an instance of the stories entry.
- **Background:**
  - Storybook's composition reads only the own enumerable fields of a meta,
    because it spreads the meta into a new object. Storybook's indexer reads
    the fields that the meta literal writes in the source, so it does not
    see a field inside `__proto__`.
  - The commit `fix(sidecar): select stories from enumerable meta fields` of
    2026-12-01 gave `readStories` a view of the meta with only its own
    enumerable fields, at `story-reader.ts:76` and `:179-190`. Selection and
    composition use that view, so an inherited `tags`, `includeStories`, or
    `excludeStories` no longer counts, as in Storybook.
  - `readStories` still reads the entry title and the component from the raw
    meta, at lines 85 and 165. `entryTitle`, at lines 271-285, takes the last
    segment of `storybookTitle`, else the name of the component, else the
    slug of the file.
  - The entry's title is the last segment of the meta `title`, under
    `docs/protocol/mokly-storybook.md:181-190`
    ([Names, Tags, And The Description](../../docs/protocol/mokly-storybook.md#names-tags-and-the-description):
    "The entry's title is the last segment ..."). The decision there says that
    the catalogue shows the names of Storybook's sidebar.
  - Each other render of the meta's `component` records an instance of the
    entry, under lines 113-114. `describeStoryFile` registers that component,
    at `stories.ts:112-117`.
- **Problem:**
  - An inherited `title` or `component` of a meta reaches the catalogue, but
    Storybook's composition and indexer ignore it. An in-memory probe of the
    built `readStories` read a meta
    `{ __proto__: { title: "Inherited/Title", component: Base } }`, where
    `Base` has the display name `BaseButton`.
  - Mokly gave the entry title `Title` and the component `Base`. The
    composed story had the id `composedstory--primary`, from Storybook's
    placeholder title, and no component.
  - Storybook's indexer gave the file its automatic title and no component.
  - No test covers an inherited `title` or `component`.
- **Screenshot:** None, because the problem needs its own reproduction
  project in a running Serve. A picture would show the entry title `Title`
  in the catalogue tree of Browse, with a box around it, where Storybook's
  sidebar shows the automatic title of the file.
- **Impact if no action:** The entry title differs from the name in
  Storybook's sidebar. Mokly records the uses of a component that Storybook
  does not link to the file.
- **Root question:** Which fields of a meta give the entry its title and its
  story component, so that they agree with the fields that Storybook reads?
- **Options:**
  - **A.** Read the entry title and the component from the meta view of
    `enumerableStoryMeta`, as selection and composition do. Add a test with
    an inherited `title` and `component`. Effort: Small.
  - **B.** Keep the reads of the raw meta, and state in the section "Names,
    Tags, And The Description" that Mokly also reads the title and the
    component from the prototype of the meta. Cost: the title then differs
    from Storybook's sidebar, against the decision of that section, and the
    uses of a component that Storybook does not link record instances.
    Effort: Small.
- **Left out:**
  - A warning for a meta with an inherited field. It would make `--strict`
    fail for a file that Storybook accepts, and a new warning needs the
    user.
  - Fewer than three approaches are real, because the fix reads the two
    fields either from the view or from the raw meta.
- **Wider fix:** None. The fix of the meta reads already gave one view of
  the meta for selection and composition. A makes the last two reads use it
  too.
- **Previous examples:** The commit
  `fix(sidecar): select stories from enumerable meta fields` of 2026-12-01
  fixed the same difference for the tags and the filters of a meta.
- **Related:**
  - [factory-default-meta-loses-title.md](./factory-default-meta-loses-title.md):
    the same code, the raw meta at `story-reader.ts:75` and the `entryTitle`
    function. Its option A changes which object is the meta of a CSF
    Factories file with a default export. A here must read the view of the
    meta that that rule selects.
  - [untitled-index-story-title.md](./untitled-index-story-title.md): a weak
    link, the same `entryTitle` function, for the title of a file without a
    title. Neither item waits for the other.
- **Recommendation:** A. It reads the two fields as Storybook does, at the
  same Small effort as B, and it keeps the decision that the catalogue shows
  the names of Storybook's sidebar.
- **Action:** fix after merge, apply A, because only a meta with a prototype
  meets the bug, and the review found it outside the fixes that
  it covered.
