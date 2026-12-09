# A story error while listing stops the build

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 452, its code part, which is also option C of the check of finding 301. Review round 2 of the same milestone added option E, from the check of finding 552.
- **Location:** `packages/mokly/src/sidecar/describe.ts:33-45`, the `withSource` function, and `:207-218`, the loop over the stories files. `packages/mokly/src/sidecar/story-reader.ts:89-114`, where `readStories` reads the inclusion of each story, and `:142-161`, where it composes each included story for the listing. `packages/mokly/src/sidecar/story-render.ts:55-59`, where `renderStory` gives a failed view, `:65-73`, the `isFatalRenderError` function, and `:151`, where `prepareStory` wraps an error as the story's own work. `tests/sidecar_methods.test.ts:153-170`, the test `describe names only the stories file whose collection fails`. `docs/protocol/mokly-storybook-failures.md:10-16` and `:26-33`, section "Failed Views". `docs/protocol/mokly-sidecar.md:220` ([Fail-Closed Rules](../../docs/protocol/mokly-sidecar.md#fail-closed-rules)), the `bundle-failed` row of the fail-closed rules. `docs/guides/authoring/storybook.md`, section "When a story cannot render".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option B adds listing rules for a story whose name, args, or inclusion Mokly cannot read, and no requirement covers them.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Composition:** Storybook's step that combines a story with the settings
    of its file and its preview.
  - **Listing:** the `describe` request of the sidecar. It reads the included
    stories of each stories file, with their names, tags, and props, before
    any view renders.
  - **Failed view:** a saved view of a stories entry whose story render
    fails. Its document is an error document, and it gives one
    `story-render-failed` warning.
  - **`!mokly`:** a Storybook tag that leaves a story out of the Mokly
    catalogue and keeps it in Storybook.
  - **`mokly` parameter:** the story parameter that maps Mokly's views to
    Storybook globals. Without it, a story uses its default views and keeps
    its content slots.
- **Background:**
  - A story render fails when the story's own work throws. This work
    includes the composition of the story, under
    `docs/protocol/mokly-storybook-failures.md:10-16`. A failed view does not
    stop the build, at lines 26-28.
  - On 2026-11-06 the user chose this failure rule: a render failure becomes
    a warning with an error document in place of the story, and `--strict`
    still fails. Leaving the views out was rejected, because reviewers must
    see each failed story in place.
  - Mokly composes each story twice: once while it lists the stories, and
    again for each render. For a render, `prepareStory` wraps an error as the
    story's own work, at `story-render.ts:151`. `renderStory` then gives a
    failed view, at lines 55-59, unless `isFatalRenderError` finds a Mokly
    error, at lines 65-73.
  - `describe` turns each error that is not Mokly's own into `bundle-failed`
    for its stories file, at `describe.ts:33-45` and `:207-218`. The
    fail-closed rules give `bundle-failed` the condition "bundling or
    evaluation fails", at `docs/protocol/mokly-sidecar.md:220`
    ([Fail-Closed Rules](../../docs/protocol/mokly-sidecar.md#fail-closed-rules):
    the row "`bundle-failed`"). No rule names
    a composition error while Mokly lists the stories.
  - Since the commit `fix(sidecar): compose eligible stories individually` of
    2026-12-01, `readStories` reads the inclusion of each story with
    Storybook's filter and tag rules before any composition, at
    `story-reader.ts:89-114`. Then it composes each included story on its
    own, at lines 142-161. So an excluded story is never composed.
  - The section "Included Stories" of `docs/protocol/mokly-storybook.md`
    says that Mokly composes no story that its tags or its filters leave out.
  - Since a guide change of 2026-12-01 on the same branch, the guide's
    section "When a story cannot render" limits its promise of a failed view
    to an error while Mokly renders a view. It says that an error while
    Mokly reads the stories in a file stops the build with `bundle-failed`.
  - Since the commit
    `docs(guides): give one remedy for each story read error source` of
    2026-12-01, that section gives one remedy for each source of such an
    error:
    - When the composition of one story throws, for example its `args`, fix
      the story or add `!mokly` to its tags.
    - When the stories file, or a module that only it imports, cannot load
      on the server, fix that code, or leave the file out with the `exclude`
      glob of a folder record. Storybook still shows the file.
    - When the meta, the preview, or a module that several stories share
      throws, fix that code. A `!mokly` tag on one story does not skip it.
- **Problem:** An included story whose composition throws while Mokly lists
  the stories stops the whole build with `bundle-failed` for its file. A
  throwing `args` getter is an example, and so is a throwing args enhancer,
  a preview function that changes the args of each story. The test at
  `tests/sidecar_methods.test.ts:153-170` expects that. The failures page
  counts the composition as the story's own work, so it promises a failed
  view, and no rule covers the listing. An error of the meta or of the
  preview's own composition also stops the whole file, and `!mokly` cannot
  skip it. An in-memory probe showed this for a throwing meta `title`
  getter, a preview `args` getter, and a preview `beforeAll` getter. The
  error names the stories file but not the export, at `describe.ts:43`.
- **Impact if no action:** One broken story stops the catalogue build before
  any view renders, and reviewers see no failed view in its place.
- **Root question:** Which Storybook errors allow a build to continue?
- **Options:**
  - **A.** Limit the guide's promise of recovery to the render of a saved
    view, and state that an error while Mokly collects the definitions stops
    the build. Cost: the protocol still promises a failed view for such an
    error. The branch applied the guide part on 2026-12-01. Effort: Small.
  - **B.** Recover while Mokly lists the stories as well:
    - Catch the error of one story while Mokly reads its inclusion and while
      it composes it, at `story-reader.ts:89-114` and `:142-161`. A Mokly
      error, as `isFatalRenderError` defines it, still stops the build.
    - Keep the story with the facts that need no composition: its title from
      its module, its custom tags, no data props, and the default `mokly`
      parameter.
    - Store the error with the story. Each render of it then fails with that
      error as the story's own work, so each saved view is a failed view
      with the error's reason.
    - Write the listing rules in `mokly-storybook-failures.md` and in the
      guide. Change the expectation of the test at
      `tests/sidecar_methods.test.ts:153-170`.
    - Effort: Medium, on the composition path of each story that the branch
      built.
  - **C.** Do A, and write the same boundary in `mokly-storybook-failures.md`:
    a throw while Mokly reads the stories of a file stops the build with
    `bundle-failed`. Record B as the rejected alternative. The guide keeps
    the remedy that works today. It narrows the failed-view rule that the
    user chose on 2026-11-06. Effort: Small.
  - **D.** Keep the entry of a stories file whose stories Mokly cannot read:
    - Keep only its parent page, with each parent view a failed view with
      the reason and a `story-render-failed` warning.
    - Take the route and the title from the file and the meta.
    - The variant pages disappear on that side of a comparison.
    - It needs protocol rules, and it also covers an error of the preview's
      composition.
    - Effort: Medium.
  - **E.** Do C. Also put the recovery step in the error. When the
    composition of one story throws while Mokly reads the stories, fail with
    `{file} export {name}` and the `!mokly` hint of the render warning, so
    the error names the export. Keep the other read errors as they are.
    Change the expected message of the test at
    `tests/sidecar_methods.test.ts:153-170`, and the sidecar README. Costs:
    the failures page rejects the tag as the only remedy for a failure that
    stops the build, at `docs/protocol/mokly-storybook-failures.md:30-33`.
    So E fits only with C, which writes today's boundary as the rule. An
    error of the meta or the preview that throws inside the composition of
    one story also gets that story's name and the hint. A probe moved a
    throwing preview `argsEnhancers` function to the next story when the
    first story had `!mokly`. Effort: Small.
- **Left out:**
  - Remove the guide section. It loses useful recovery instructions.
  - Leave out a story whose composition throws, with a warning. The user's
    choice of 2026-11-06 rejected leaving the views out.
  - Catch the error and drop the export with no warning. It silently removes
    an included story.
  - Make the whole stories file the unit of failure for every error. It
    breaks the user's choice that shows each failed story in place.
- **Wider fix:** B. Each story error then gives a failed view in the listing
  as in the render.
- **Previous examples:**
  [describe-preview-error-names-a-story.md](./describe-preview-error-names-a-story.md)
  records a `bundle-failed` from a throwing preview setting.
- **Related:**
  - [storybook-setup-before-describe.md](./storybook-setup-before-describe.md):
    work that waits. Under its option C, the `beforeAll` hook runs at
    `describe`, and its error must not stop the build. So the listing rules
    here must say what such an error gives.
  - [describe-preview-error-names-a-story.md](./describe-preview-error-names-a-story.md):
    the same code, not a repeat. B and C here must not say that the error
    names the failing file. Under E here, an error of the preview that throws
    inside the composition of one story names that story and its export.
  - [mokly-parameter-getters-run-early.md](./mokly-parameter-getters-run-early.md):
    the same class. The catch of B can also cover a throwing getter of the
    `mokly` parameter at `describe`.
  - [story-errors-hide-fatal-cleanup-errors.md](./story-errors-hide-fatal-cleanup-errors.md):
    the same section "Failed Views" and the same rule of which errors are
    fatal. B here must keep the fatal rule that item chooses.
  - [story-parent-order-storybook-index.md](./story-parent-order-storybook-index.md):
    a weak link. Both change the selection of the included stories in
    `readStories`.
  - [storybook-render-listener-leak.md](./storybook-render-listener-leak.md):
    a weak link, the same composition path in `story-reader.ts`. Its option
    D restores the global project annotations after each composition, so B
    here must keep that restore on the path of a failed listing.
  - [links-to-failed-stories-fail-builds.md](./links-to-failed-stories-fail-builds.md):
    a weak link, the same failed views. Under B here, a story whose listing
    fails gets failed views, but a link to an anchor of such a story still
    stops the build until that item has an answer.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "When a
    story cannot render", which the **Location** here names, to a new page, such
    as `authoring/story-rendering.md`. Option B here changes the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
- **Recommendation:** B, on the composition path of each story that the
  branch built, changed from the review's A by its check. It keeps the
  user's promise of a failed view for an error while Mokly lists the
  stories. If the user wants the boundary written as it is today, choose C.
  E adds the recovery step to the error, but it can also give the hint for
  an error of the meta or the preview.
- **Action:** ask the user, because B adds listing rules for a story whose
  name, args, or inclusion Mokly cannot read, and no requirement covers them.
- **Done when:** The failures page and the guide state the chosen boundary,
  and the code and a test agree with it. The status line of
  `docs/protocol/mokly-storybook-failures.md` then no longer names this case.
