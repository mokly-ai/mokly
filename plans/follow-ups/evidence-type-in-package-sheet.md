# Host sheets give the evidence its type

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1,
  finding 4. It is the wider fix C that the branch split off. It also holds
  the gap in the type of the Browse evidence, which the finding check found
  outside the scope. Updated on 2026-12-10 from the branch
  `calummoore/agents-panel-m12-session-screens-nx6b`: its round 2 browser
  smoke showed the gap, so the item gives the screenshot and the browser
  result.
- **Location:**
  - Where the Browse tab renders `ComparisonEvidence`: for a component, through
    `packages/viewer/src/shell/workspace_panel.tsx:149-151`,
    `packages/viewer/src/shell/workspace_browse.tsx:41`, and
    `packages/viewer/src/shell/workspace_evidence.tsx:73`. For a page that the
    Changes filter does not list, `PageEvidence` at
    `packages/viewer/src/shell/target_panel.tsx:136-138`. Its "Comparison
    details" heading is an `h3` with only the class `mbk-reset`, at
    `packages/ui/src/comparison-evidence/evidence-files.tsx:42`.
  - The rule of Mokly Cloud that sizes a bare `h3`:
    `docs/mockups/styles/base.css:111-114`, with the token of
    `packages/tokens/src/tokens.ts:147-150`.
  - `packages/ui/src/changes-panel/changes-panel.css:52-87`, the type rules of
    the evidence in the Changes tab. They set the heading, the sentences, the
    outcome lines, the code chip of a moved entry's previous path, and the
    links. The rule at lines 44-50 frames the evidence as a section.
  - `examples/basic/design-canvas-changes.css:90-125`, the Canvas copies of
    the same type rules. The rule at line 84 frames the evidence.
  - `packages/ui/src/comparison-evidence/comparison-evidence.css`, the package
    sheet of the evidence, which holds its spacing and its cards.
  - `packages/ui/src/workspace-layout/workspace-layout.css:61`, the rule that
    frames the evidence in the right panel, with 16px at the sides.
  - `packages/ui/src/inspect-panel/inspect-panel.css:5`, `.mbk-inspect`, and
    `packages/ui/src/shell-layout/shell-layout.css:10`, the colour and the
    13px size that the Browse evidence inherits.
  - `examples/basic/specs/design/canvas/evidence/parts/inspect.tsx:26`,
    `InspectEvidence`, the Browse evidence of the Canvas mockups, and
    `.cv-sec` at `examples/basic/design-canvas-inspect.css:8`, its 14px inset.
  - The three mockups that draw the Browse evidence:
    - `design/canvas/evidence/unchanged`, through `ExcludedOnlyBrowse` at
      `examples/basic/specs/design/canvas/evidence/unchanged.tsx:38`.
    - `design/canvas/evidence/unchanged/action`, through
      `ActionExcludedBrowse` at
      `examples/basic/specs/design/canvas/evidence/unchanged.tsx:69`.
    - `design/canvas/evidence/ignored`, through `IgnoredBrowse` at
      `examples/basic/specs/design/canvas/evidence/ignored.tsx:30`.
  - `tests/browser/comparison_page_evidence.spec.ts:189`, a spec that opens a
    page's evidence in the Browse tab.
  - `packages/ui/README.md:201-211`, the paragraph of `ComparisonEvidence`, and
    `examples/basic/design-library/README.md:101-105`, the paragraph that says
    which sheet sets the type of the evidence.
- **Reason:** The wider fix changes the type and the inset of the viewer's
  Browse evidence, which the file cards did not need.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Comparison evidence:** The comparison details of an entry, which
    `ComparisonEvidence` of `@mokly/ui` draws in the right panel.
  - **Browse evidence:** The comparison evidence of an entry without a Changes
    tab, which the right panel's Browse tab shows after the entry's head,
    inside the package `InspectPanel`.
  - **Host sheet:** A stylesheet of the place that holds the evidence, such as
    the Changes tab's `changes-panel.css` or the Canvas mockups'
    `design-canvas-changes.css`.
  - **Canvas mockups:** The design catalogue pages under
    `examples/basic/specs/design/canvas` that show the approved layouts of the
    viewer.
- **Background:**
  - The evidence stands in the Changes tab for an entry that the Changes
    filter lists. Any other entry keeps it in the Browse tab, after the head.
  - `docs/protocol/mokly-css-evidence-shell.md:21-31` names the approved
    design: the Comparison evidence folder of the Canvas mockups. It draws the
    comparison details and the Browse evidence. Three of its mockups show the
    Browse evidence, as **Location** lists.
    `design/canvas/evidence/page/inspect` shows the head of a page alone.
  - In the Canvas mockups, the evidence has the same type in Changes and
    Browse. The heading is 12px at weight 600, and the sentences and
    outcome lines are 12px in `--cv-text-secondary`. The Browse evidence
    stands in a `.cv-sec` section, inset 14px.
  - In the viewer, only `changes-panel.css` gives the evidence that type, and
    only in the Changes tab.
  - On 2026-12-04 the branch made `comparison-evidence.css` the one source of
    the evidence's spacing. It deleted the host copies of the paragraph and
    list margins and of the layout of the Compared frames list.
- **Problem:**
  - By the CSS rules, the viewer's Browse evidence shows a default `h3` and
    13px sentences in `--cv-text`, inset 16px at the sides. The approved
    Browse mockups draw 12px `--cv-text-secondary` text, inset 14px.
  - A browser smoke of the live screens on 2026-12-10, on the branch
    `calummoore/agents-panel-m12-session-screens-nx6b`, showed it on the
    Browse tab of the component Action. The heading "Comparison details"
    drew at about 24px, while the section heads beside it, such as
    "Variants" and "Frames", drew at 12px. In Mokly Cloud, the cloud sheet
    `docs/mockups/styles/base.css:111-114` gives every bare `h3` the
    `heading3` token, 1.5rem (`packages/tokens/src/tokens.ts:147-150`). In
    Serve, the heading takes the browser's default `h3` size. The same CSS
    is on `origin/main`.
  - The type rules live in two host sheets, which copy each other. A change of
    the type reaches one placement and leaves the others on the old values.
- **Screenshot:** The smoke picture of 2026-12-10, with no box, showed the
  right panel's Browse tab of a component, with the heading "Comparison
  details" much larger than the 12px heads "Variants" and "Frames" below
  it.
- **Impact if no action:** Every entry that keeps its evidence in the Browse tab shows
  a type that differs from its approved design. Each new placement or host
  copies the type rules once more.
- **Root question:** How does the evidence keep the same approved type and
  spacing in each place that shows it?
- **Options:** The letters follow the options of the finding and of its
  finding check. The branch applied B. A and B are under **Left out**.
  - **C.** `comparison-evidence.css` owns the evidence's type as well as its
    spacing, in every placement. Effort: Medium.
    - Move the heading, sentence, outcome-line, code-chip, and link rules of
      `changes-panel.css:52-87` into the package sheet, as rules of the
      evidence itself.
    - Keep their weight at two classes or more, as in the Changes tab. Mokly
      Cloud loads its own sheets after the viewer's, at
      `packages/app/public/index.html:8-12`. Those sheets come from
      `docs/mockups/styles/` and hold container rules such as `.folio-root p`
      at `docs/mockups/styles/product/shared.css:175`. A rule of one class and
      one element would lose to such a rule for each property that both set.
    - The package sheet has no host class for the second class. Use the reset
      class `mbk-reset`, which each package element carries, as
      `packages/ui/README.md:52` says. An example is
      `.mbk-comparison-evidence > h3.mbk-reset`.
    - Delete them from `changes-panel.css`, and delete their copies from
      `design-canvas-changes.css:90-125`.
    - Each host keeps only the rule that frames the section:
      `changes-panel.css:44-50` in the Changes tab, `workspace-layout.css:61`
      in the right panel, and `design-canvas-changes.css:84` in the mockups.
    - The viewer's Browse evidence then takes the type of the approved
      Browse mockups. Give the frame rule of `workspace-layout.css:61` the
      14px side inset of the mockups too.
    - Confirm the change in a browser, in light and in dark. Add a check of
      the type of the Browse evidence to an existing evidence spec, such as
      `tests/browser/comparison_page_evidence.spec.ts`.
    - Update the paragraph of `ComparisonEvidence` in `packages/ui/README.md`
      and the evidence paragraph of `examples/basic/design-library/README.md`.
    - The Canvas sheet changes, so run the mockup check of `AGENTS.md`:
      `npm run build`, then
      `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
      Then smoke-test the changed pages through `npm run dev`, the three
      Browse mockups of **Location** among them.
    - Cost: a visible change of the viewer's Browse evidence in Serve, the
      static build, and Mokly Cloud. It also edits three host sheets, two
      READMEs, and one browser spec.
  - **D.** Give the Browse placement its own copy of the type, beside its
    frame rule in `workspace-layout.css`. It fixes the gap in the Browse tab. Cost: a
    third copy of the type rules, which can drift from the other two. Effort:
    Small.
- **Left out:**
  - A and B, which delete the host copies of the layout rules. The branch
    applied B on 2026-12-04. They leave the type in the host sheets.
  - Shared CSS variables for the type. They centralise the numbers, but the
    host rules stay in two or three places.
  - A prop of `ComparisonEvidence` that picks the type for each placement. The
    approved mockups give the evidence the same type in Changes and Browse,
    so there is nothing to pick.
  - Render the package `ChangesPanel` in the Canvas mockups. C is better on
    every point, because the mockups keep their own `cv-sec` sections.
  - A lint that rejects host rules inside `.mbk-comparison-evidence`. It is a
    detection fix, and C removes the rules that it would find. A new lint also
    needs the user.
- **Wider fix:** C. The package sheet then gives every placement the
  evidence's spacing and type, and a new host sets only its frame.
- **Previous examples:**
  - `plans/follow-ups/storybook-row-rule-single-source.md` records a similar
    split: the viewer and the mockups each compose the Story and Storybook
    rows.
  - On 2026-12-04 the branch that found this item deleted the host copies of
    the evidence's margins and of the Compared frames layout.
- **Related:**
  - `plans/follow-ups/evidence-paired-props-unstyled.md`: a shared fix. The
    paired props are part of the evidence's type, and the Canvas mockups style
    them in a host sheet. C and that item's recommended option both move the
    type into `comparison-evidence.css`. Do them in one change, or do that
    item first.
  - `plans/follow-ups/weight-comments-name-deleted-inspector.md`: the same
    `changes-panel.css`. C removes the type rules below the comment that that
    item rewords at the top of the sheet. Reword the comment with C or after
    it.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same Compared
    frames list. C moves the type of its outcome lines into the package
    sheet, and D of that item moves its marker rule into a list component.
    Keep the type rule on the list's own class.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same
    `comparison-evidence.css`. C moves the type into it, and C of that item
    moves the part rule out of it. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
    `comparison-evidence.css`. C moves the type into it, and that item deletes
    the clipping rule of the count label from it. They do not conflict.
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same text of the
    Browse evidence. Its option D lets that text wrap a long word, and C here
    gives the text its type. They do not conflict.
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    evidence hosts. Its option C changes the props of each host, and C here
    changes the host sheets. They do not conflict.
  - `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md`: the
    same evidence hosts. Its option C changes each host, and C here changes
    the host sheets. They do not conflict.
  - `plans/follow-ups/canvas-side-by-side-pair-rules.md`: the same
    `examples/basic/design-canvas-changes.css`. C deletes lines 90-125 of it,
    which moves the wide hide rules that that item cites at lines 136-145.
    Update that pointer with C. They do not conflict.
  - `plans/follow-ups/cloud-sheets-name-private-package-classes.md`: a weak
    link, the same class. A cloud sheet that names a private package class is
    the cloud's form of a host sheet that names `.mbk-comparison-evidence`.
    That item weighs checks for the class. They do not conflict.
- **Recommendation:** C. One package sheet then gives every placement the
  same evidence, and the viewer's Browse evidence matches its approved
  design.
- **Action:** fix after merge, apply C, because C changes the type of the
  viewer's Browse evidence, which the file cards did not need.
