# Design test helpers copy the shared HTML reads

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 1,
  finding 2, with the problem outside the scope that the check of that
  finding found in `tests/helpers/design_accessibility.ts`.
- **Location:**
  - `tests/helpers/design_layers_marks.ts:39-52`: its private `hasClass`,
    `text`, and `subtree`.
  - `tests/helpers/html.ts`: the shared reads of parsed HTML, `attribute`
    at `:29` and `textContent` at `:37`, and the private walk `elements` at
    `:15-26`.
  - `tests/helpers/design_accessibility.ts:8-16`: `withAncestors`, the
    generic walk that ten helpers import from here.
  - The six private copies of `hasClass`:
    `tests/helpers/design_appearance_views.ts:26`,
    `tests/helpers/evidence_card_markup.ts:94`,
    `tests/helpers/design_rules.ts:22`,
    `tests/helpers/design_label_places.ts:69`,
    `tests/helpers/design_reasons.ts:88`, and
    `tests/helpers/design_view_facts.ts:14`.
  - The other copies: `tests/helpers/design_layers.ts:36`, an inline class
    check, and `:43-45`, `text`; `tests/helpers/design_reasons.ts:84-86`,
    `words`; `tests/helpers/design_link_checks.ts:13-14`, `classes`;
    `tests/helpers/design_appearance_views.ts:80`, an inline white-space
    join.
  - The walks of a subtree that keep no ancestors:
    `tests/helpers/design_layers_marks.ts:65-66`,
    `tests/helpers/design_label_places.ts:74-78`, `inside`, and `:107-114`,
    `elements`, `tests/helpers/design_link_checks.ts:78-81`, `byClass`, and
    `:102-103`, and `tests/helpers/design_appearance_views.ts:47`.
  - The walks that read ancestors through `withAncestors`:
    `tests/helpers/design_layers.ts:28-40`, `byClass`, and `:126-133`,
    `tests/helpers/design_link_checks.ts:32-40`, and
    `tests/helpers/design_reasons.ts:93-95`, `elements`, which only spreads
    `withAncestors` into an array.
- **Reason:** The fix changes twelve helper files outside the diff of the
  branch that found it, and `evidence_card_markup.ts` serves the comparison
  evidence tests, not the design checks.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **`hasClass`:** a function that tells whether the `class` attribute of an
    element names one class.
  - **`text`:** a function that reads the text of an element and joins its
    runs of white space.
  - **`html.ts`:** `tests/helpers/html.ts`, the shared file for reads of
    parse5 trees. 14 test files import it: `tests/guides_samples.test.ts`
    and 13 helpers.
  - **`withAncestors`:** a generator that yields every element below a node
    with its element ancestors, nearest first.
- **Background:**
  - The test helpers under `tests/helpers/` read the served design views as
    parse5 trees, through `attribute` and `textContent` of `html.ts`.
    `tests/helpers/served_design.ts:138` parses each view.
  - Each helper that needs `hasClass` declares its own private copy. Four
    earlier commits added five of the six older copies.
  - On 2026-12-07 the branch
    `calummoore/element-inspection-layers-mark-check-m32-ie6u` added
    `tests/helpers/design_layers_marks.ts`, the check of the Layers mark of
    every Inspect copy. Its `hasClass` matches five of the six older copies
    word for word. The sixth, `design_rules.ts:22-23`, is an arrow function
    whose parameter has the type `Parameters<typeof attribute>[0]`. Its
    `text`, with the same comment, copies
    `tests/helpers/design_layers.ts:42-45`. Its `subtree` repeats the walk
    of `elements` in `html.ts`.
  - `design_layers_marks.ts` also reads three markup names that
    `design_layers.ts` reads: `data-cv-copy` at `design_layers.ts:22`, the
    Selection label at `:130`, and `data-layer-marked` at `:94`.
  - `design_layers.ts:19-25` tells only the cleared copy from the rest.
    `copyName` in `design_layers_marks.ts:128-134` also names the `selection`
    copy.
  - `accessibleName` at `tests/helpers/design_accessibility.ts:51` also
    joins white space, but over the spoken text: it reads `aria-label`
    first and can leave out hidden wording. So it is another read, not a
    copy of `text`.
  - `withAncestors` lives in the accessibility helper. Ten helpers import it
    from there: `design_appearance_views.ts`, `design_catalogue_checks.ts`,
    `design_highlight.ts`, `design_label_places.ts`, `design_layers.ts`,
    `design_layers_marks.ts`, `design_link_checks.ts`, `design_reasons.ts`,
    `design_rules.ts`, and `design_view_facts.ts`.
- **Problem:**
  - The class read has nine homes: six private `hasClass` copies, the one in
    `design_layers_marks.ts`, the inline check in `design_layers.ts`, and
    `classes` in `design_link_checks.ts`.
  - The white-space text read has four homes: `text` in `design_layers.ts`
    and in `design_layers_marks.ts`, `words` in `design_reasons.ts`, and the
    inline join in `design_appearance_views.ts`.
  - The walk of every element of a subtree has eight homes: the private
    `elements` in `html.ts`, `subtree` and an inline walk in
    `design_layers_marks.ts`, `inside` and `elements` in
    `design_label_places.ts`, `byClass` and an inline walk in
    `design_link_checks.ts`, and an inline walk in
    `design_appearance_views.ts`.
  - Three more walks filter `withAncestors` by hand with their ancestors:
    `byClass` and the Selection lookup in `design_layers.ts`, and the link
    walk at `design_link_checks.ts:32-40`. `elements` in `design_reasons.ts`
    only spreads `withAncestors` into an array.
  - The generic reads have two homes. `withAncestors` is in
    `design_accessibility.ts`, and the other generic reads are in
    `html.ts`.
- **Impact if no action:** A change in how a class list or a text is read
  must change each copy, and a fix in one place misses the others. Each new
  design check adds another copy. Each copy costs little.
- **Root question:** How does a new design check reuse the parsed-HTML reads
  that other test helpers already define, instead of copying them?
- **Options:**
  - **A.** Change nothing. The new file matches the older copies. Effort:
    Small.
  - **B.** Export `hasClass`, `text`, and the subtree walk from `html.ts`.
    `design_layers_marks.ts` imports them, and its three private copies go.
    The older copies stay, so two ways stand side by side. Effort: Small.
  - **C.** Do B, and move every other copy to the shared functions. Effort:
    Medium.
    - The six private `hasClass` copies, the inline class check of
      `design_layers.ts`, and `classes` of `design_link_checks.ts` use
      `hasClass`.
    - `text` of `design_layers.ts`, `words` of `design_reasons.ts`, and the
      inline join of `design_appearance_views.ts` use `text`.
    - Each walk of a subtree that keeps no ancestors uses the exported
      walk: `subtree` and the inline walk of `design_layers_marks.ts`,
      `inside` and `elements` of `design_label_places.ts`, `byClass` and the
      inline walk at `:102-103` of `design_link_checks.ts`, and the inline
      walk of `design_appearance_views.ts`.
    - `elements` of `design_reasons.ts` goes, and its callers use
      `withAncestors` itself.
    - The three walks that read ancestors keep `withAncestors`, now from
      `html.ts`, because their filters read the ancestors.
    - `withAncestors` moves to `html.ts`, and its ten importers import it
      from there. `design_accessibility.ts` keeps only its accessibility
      reads.
    - It reaches twelve helper files outside the diff of the branch that
      found the problem. Nine hold a copy, or `html.ts`. The move of
      `withAncestors` also changes `design_accessibility.ts`,
      `design_catalogue_checks.ts`, and `design_highlight.ts`.
  - **D.** Give the Inspect markup reads one owner. `design_layers.ts`
    exports them, or a new `tests/helpers/inspect_markup.ts` holds them.
    They are three tests of an element: which copy holds it, whether it is
    the Selection section, and whether it is a marked row. Both Layers
    helpers import them. The shared code must keep both copy readings:
    `design_layers.ts` tells only the cleared copy from the rest, and
    `design_layers_marks.ts` also names the `selection` copy. D works with B
    or C. Effort: Small.
  - **E.** Parse the served design views into a DOM with `happy-dom`, which
    is already a root dev dependency. Then `classList.contains`,
    `querySelectorAll`, and `closest` replace the hand-written reads. Only
    the white-space join stays a helper. About 15 helper files move off the
    parse5 tree, happy-dom can build another tree than parse5, which follows
    the HTML standard, and the 866 design documents parse more slowly.
    Effort: Large.
- **Left out:**
  - A lint rule that bans a local `hasClass`. A detection fix is proposed
    only when no structural fix exists, and C is one. A new lint also needs
    the user.
  - An export of `text` from `design_layers.ts`. Other helpers would import
    a generic function from a Layers file, and B is better on every point.
  - A new shared module beside `html.ts`. `html.ts` already holds the shared
    reads of 14 files.
  - A merge of `design_layers_marks.ts` into `design_layers.ts`. Together
    the two files have 436 lines, and the cap is 300 lines.
  - The cloud copy of `hasClass` at
    `docs/mockups/src/_tests_/design-site-changelog-helpers.ts:51`. It reads
    the DOM of its own AGPL project through that project's own helpers.
- **Wider fix:** C. It is a structural fix: every helper then uses one
  definition of each generic read, and no guard is needed.
- **Previous examples:** No other follow-up item records this class. Four
  commits added five of the six older copies of `hasClass`:
  - `db15510a3` added `design_appearance_views.ts` and `design_reasons.ts`.
  - `e7631becf` added `design_view_facts.ts`.
  - `e974f7b0f` added `design_label_places.ts`.
  - `a1c740caa` added `evidence_card_markup.ts`.
  - `plans/follow-ups/repository-path-rule-copies-differ.md` records the
    same kind of problem in Rust, with the same fix after the merge.
- **Related:**
  - `plans/follow-ups/inspect-body-owns-selection-section.md`: the same
    helper, through its options B and C only. B and C there change
    `tests/helpers/design_layers_marks.ts`, and its recommended D changes
    only the mockup source. Under B or D there, the check keeps the skip of
    a copy without a Selection section. Under C there, the skip becomes a
    violation. A shared Selection lookup under D here must keep that
    outcome. The options do not conflict, and neither answer waits for the
    other.
  - `plans/follow-ups/design-stop-check-skips-focusable-anchors.md`: the same
    files. Its option B adds a function for a link to
    `tests/helpers/design_accessibility.ts` and changes `keyboardStopViolations`
    in `tests/helpers/design_rules.ts`. C here moves `withAncestors` out of
    that accessibility helper and the private `hasClass` out of
    `design_rules.ts`. The changes touch different functions and do not
    conflict.
  - `plans/follow-ups/design-view-headings-untested.md`: the same file. Its
    option A adds the expected heading lines to
    `tests/helpers/design_reasons.ts`, where C here replaces `words`,
    `hasClass`, and `elements`. The heading check can read its lines with
    the shared `text`. The changes do not conflict.
  - `plans/follow-ups/design-screen-lists-single-source.md`: the same files.
    Its option G, which Cal chose on 2026-12-04, replaces the list of the
    three startup pages at `tests/helpers/design_appearance_views.ts:17-21`
    with one shared list. Its option D changes the inputs that
    `inventoryViolations` at `tests/helpers/design_catalogue_checks.ts:27`
    reads. C here changes other lines of both files: the reads of
    `design_appearance_views.ts` and the import of `withAncestors` in
    `design_catalogue_checks.ts`. The changes do not conflict.
  - `plans/follow-ups/design-views-draw-unregistered-links.md`: the same
    cause. Its options C and D add a design check that reads the class
    `mbk-external-link` over each design view. That check then needs a class
    read. After C here, it imports `hasClass` from `html.ts`. If it lands
    first, C here moves its copy too. Neither answer depends on the other.
  - `plans/follow-ups/test-helper-comments-cite-plan-calls.md`: the same
    files. Its option C rewords the comments at
    `tests/helpers/design_layers.ts:139` and `:211` and at
    `tests/helpers/design_label_places.ts:27`, `:118`, and `:161`, which cite
    design calls of a plan. C here changes the reads of the same files. The
    changes touch other lines and do not conflict. One branch can do both.
- **Recommendation:** C, with D in the same work. One shared module of reads
  removes the class and needs no guard, and D gives the Inspect markup reads
  one owner. B alone leaves two ways side by side.
- **Action:** fix after merge, apply C and D, because they change twelve
  helper files outside the diff of the branch that found them, and
  `evidence_card_markup.ts` serves another area.
