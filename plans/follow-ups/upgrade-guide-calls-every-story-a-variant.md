# Upgrade guide calls every story a variant

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-25, from the review fix round 1 of the branch
  `calummoore/storybook-track-f-failed-stories-omid`, as a problem outside
  its scope.
- **Location:**
  - `docs/guides/start/upgrade.md:86-87`, a bullet of the section "Update
    your authoring".
  - `docs/protocol/mokly-storybook.md`, sections "The Entry And Its
    Variants" and "Args And Props".
  - `docs/guides/authoring/storybook.md:47-51`, in the section "Add a
    stories file".
- **Reason:** The stale line is older than the branch that found it, and that
  branch does not change the entry rules of a stories file.

- **Source:** Implementation.
- **Category:** Docs or spec.
- **Terms:**
  - **Parent page:** the page of the component entry of a stories file, at
    the path of the file, which renders the first included story.
  - **Variant:** a page at the parent's path plus the export name of its
    story as the slug.
  - **Data args:** the args of a story that Mokly keeps as props, after it
    leaves out actions, functions, React elements, and args that argTypes
    hide.
- **Background:**
  - `docs/guides/start/upgrade.md`, "Upgrade to the Rust core", tells authors
    what to change when they upgrade. The guides under `docs/guides` ship
    with the npm package and describe the released product.
  - Lines 86 and 87 say: "A Storybook file is one component. Its stories are
    variants, and their args are props. `argTypes` gives control hints only."
  - Section "The Entry And Its Variants" of `docs/protocol/mokly-storybook.md`
    makes the first included story in source order the parent page. Each
    other included story is a variant.
  - The user chose this on 2026-11-06, in the brainstorm of the Storybook
    work, because it matches the docs page of Storybook. On 2026-11-23 the
    branch `calummoore/mokly-storybook-integration` made the first included
    story the parent page. That change did not edit the upgrade guide.
  - The integration branch merged into `main` on 2026-12-03 as `e7631becf`
    (#664). On `main`, `docs/protocol/mokly-storybook.md:107` says "The first
    included story in source order is the parent page." Release v0.26.0
    contains #664 and ships the stale bullet. So the line is already wrong on
    `main` and in a release.
  - Section "Args And Props" of the same protocol page says that only the
    data args of a story are props. The composed argTypes decide which args
    are data args, and each story render applies their `mapping` and `if`.
    So argTypes give more than control hints.
  - `docs/guides/authoring/storybook.md:47-51` already says that the first
    included story becomes the parent page, and that each other included
    story renders as a variant.
- **Problem:** The upgrade guide says that every story of a stories file is a
  variant, but the first included story is the parent page. It also says
  that all args are props and that argTypes give only control hints.
- **Impact if no action:** An author who upgrades looks for the first story
  among the variants and does not find it there. The author can also expect
  an action or a function arg to show as a prop.
- **Root question:** How should the upgrade guide describe the entry that a
  stories file gives?
- **Options:**
  - **A.** Rewrite the bullet to match the protocol, for example: "A
    Storybook file is one component. Its first included story is the parent
    page, and each other included story is a variant. Their data args are
    props, and `argTypes` give control hints." End it with a link to the
    Storybook guide, at the site route `/docs/authoring/storybook/`. Effort:
    Small.
  - **B.** Replace the bullet with one sentence that links the Storybook
    guide. The upgrade guide then states no Storybook rule of its own, and the
    reader must open the guide to see what changes. Effort: Small.
- **Left out:** Change the code back so that every story is a variant: it
  breaks the choice that the user made on 2026-11-06, a decision in force.
- **Wider fix:** None. The `documentation` skill already requires a guide and
  its protocol page to describe the same behaviour.
- **Previous examples:** Lines 109 and 110 of the same guide say that each
  component render sets up its own providers, which is also wrong.
- **Related:**
  - `plans/follow-ups/upgrade-guide-overstates-component-providers.md`,
    the same file. One branch can fix both. Neither fix waits for the other.
  - [story-parent-order-storybook-index.md](./story-parent-order-storybook-index.md):
    under options D to H of that item, the source-order rule that this item
    copies changes to an order that Storybook gives: the order of its index
    under D to G, or the first story of its autodocs page under H.
  - [upgrade-guide-frame-wire-version-mismatch.md](./upgrade-guide-frame-wire-version-mismatch.md):
    the same file and the same kind of fix, a sentence of
    `docs/guides/start/upgrade.md` that needs a correction. One guide change
    can carry both. Neither fix waits for the other.
  - [storybook-guide-says-argtypes-skip-validation.md](./storybook-guide-says-argtypes-skip-validation.md):
    the same rule in another guide. That item corrects the Storybook guide,
    which says that `argTypes` do not change validation. Line 87 of the
    upgrade guide says "`argTypes` gives control hints only", and A here
    keeps a sentence that leaves out the effect of the hints on live edits
    and `--strict` builds. One pass can give both guides the same words.
    Neither item waits for the other.
  - [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md): the same file. Its option B moves the Rust core sections of `docs/guides/start/upgrade.md`, with `:86-87` that this item cites, to a new guide. [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): the same file, `docs/guides/authoring/storybook.md`. Under option A of that item, `:47-51` stays on that page and can move to other lines. Under its option B, the page moves to a new route and a new path. The branch that lands second updates the paths and the lines. Neither item waits for the other.
  - [upgrade-steps-name-no-removed-fields.md](./upgrade-steps-name-no-removed-fields.md):
    a weak link, the same file. That item asks how each upgrade step names
    every field that a release removes. Neither item waits for the other.
  - [data-url-error-advice.md](./data-url-error-advice.md): a weak link, the
    same section "Update your authoring" of `docs/guides/start/upgrade.md`.
    That item cites the relative URL advice at `:96-98`. One guide change can
    carry both. Neither item waits for the other.
- **Recommendation:** A. The bullet then matches the protocol, and the reader
  still sees what changes for a stories file.
- **Action:** fix after merge, apply A, because the line is outside the scope
  of the branch that found it.
