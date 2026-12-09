# Phone frame picks keep the old panel

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: the wider fix of
  finding 5 of its first review, with a problem outside the scope that the
  check of that finding found. Its second review replaced the option with the
  wider fix of finding 17.
- **Location:** the phone pan, which places the one drawn selection of each
  stage and so must place the selection of each picked frame under option A:
  `examples/basic/specs/design/canvas/parts/sheet_pan.ts:156-177`
  (`useSheetPan`) and `examples/basic/design-canvas-pan.css:31-100`;
  `examples/basic/specs/design/canvas/props/parts/inspect.tsx:46`
  (`ChosenVariantInspect`),
  `examples/basic/specs/design/canvas/parts/set_inspect.tsx:29`
  (`ActionInspect`),
  `examples/basic/specs/design/canvas/components/parts/inspect_default.tsx:81`
  (`DefaultInspect`),
  `examples/basic/specs/design/canvas/stories/parts/inspect.tsx:84`
  (`FailedStoryInspect`),
  `examples/basic/specs/design/canvas/components/parts/inspect_states.tsx:53`
  (`RemovedInspect`), `examples/basic/specs/design/canvas/parts/inspect_sets.tsx`,
  `examples/basic/specs/design/canvas/components/parts/browse.tsx:18` and
  `:52` (`DefaultBrowse` and `RemovedBrowse`), and
  `examples/basic/specs/design/canvas/stories/parts/browse.tsx:75`
  (`MenuBrowse`), which draw Browse's Variants for a chosen variant or story,
  `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:124`
  (`ScreenInspect`), `examples/basic/specs/design/canvas/parts/selection.tsx:210`
  and `:231` (`SelectionPill` and `ElementPill`),
  `examples/basic/specs/design/canvas/parts/layer_components.ts:54-60`
  (`ACTION_LAYERS`),
  `examples/basic/specs/design/canvas/parts/component_props.tsx:53-63`
  (`ACTION_SAVED`), `examples/basic/design-canvas-compact.css:123-139`,
  `:141-178`, and `:206-239`, and
  `examples/basic/design-canvas-components.css:175-180` and `:266-280`, the
  picker rules,
  `examples/basic/specs/design/canvas/parts/inspect_layers.tsx:33-52`
  (`shownFrames`), and the product's pick in
  `packages/viewer/src/shell/workspace_picks.ts:48-61`,
  `packages/viewer/src/shell/canvas_compact.ts:101-109`, and
  `packages/viewer/src/shell/canvas_selection.ts:153-154` (in `reconciled`).
- **Reason:** The fix reaches about 59 phone states of screens and variant
  sets, and the stale panel is older than the branch that found it.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Canvas artboard:** one static design page under
    `examples/basic/specs/design/canvas`, published as `design/canvas/**`,
    that draws the Mokly viewer in one state. It runs no script.
  - **Browse and Inspect:** the first two tabs of the viewer's right panel:
    Browse shows the entry with its Variants, and Inspect shows the Layers
    tree and the selection.
  - **Frame picker:** the native select named `Frame` at the end of the
    phone's entry bar. It lists the entry's frames
    (`docs/protocol/mokly-shell-device-chrome.md:124-129`).
  - **Variant set:** a component's section on the canvas, with a frame for
    each scheme of the component's own example and of each saved variant,
    such as `Default · Light`.
  - **Panel sheet:** the right panel on a phone, a bottom sheet that holds
    the tab that the artboard shows.
- **Background:**
  - The Action is the example's component. Its set has a frame for each
    scheme of its own example and of its saved variants Default, Disabled,
    and Secondary. On the removal branch, the set also holds the removed
    Compact. The Toolbar is a component whose set holds its own example and
    Default. On the Storybook stories branch, the Menu is a component whose
    set holds its own example and its stories Expanded and Disabled. Welcome
    and Details are screens.
  - On a phone, a pill above the dock names the selection, and the panel
    sheet shows the selection's Layers tree, Selection, and Props.
  - The design links contract says that the frame picker works in place and
    opens no destination (`docs/protocol/mokly-design-links.md:51-52` and
    `:82-83`). On a phone artboard, a CSS rule for each picker option shows
    the frame whose `data-cv-frame` matches the picked option:
    `design-canvas-compact.css:130-139` for a screen's frames, `:218-239` for
    the frames of the Action and the Toolbar, and
    `design-canvas-components.css:175-180` and `:266-280` for the frames of
    Compact and of the Menu.
  - In the product, a phone pick of a frame of the routed row selects that
    frame. A pick of another row opens that row's entry, whose route then
    selects its frame (`packages/viewer/src/shell/workspace_picks.ts:48-61`).
    So on a variant set, the panel follows the picked frame. The device
    chrome page shows the selected frame of a variant set alone with the
    picker, and it lets a pick set the selected viewport and scheme of a
    screen (`docs/protocol/mokly-shell-device-chrome.md:130-141`).
  - On a screen, a phone pick shows the picked frame alone and hides the
    others (`pickedAlone`, `packages/viewer/src/shell/canvas_compact.ts:101-109`).
    The canvas selection clears when its frame no longer shows
    (`packages/viewer/src/shell/canvas_selection.ts:153-154` (in `reconciled`)). So a pick away
    from the selection's frame clears the selection, and the pill goes. The
    Layers tree then lists the picked frame at its default depth.
  - The first review of 2026-12-03 found that the Layers head named the old
    frame after a pick. Commit `b86d3471e` fixed it for the screen artboards
    with nothing selected. `shownFrames` (`canvas/parts/inspect_layers.tsx:40-52`)
    draws one head label for each picker frame, tagged with the frame's id.
    The picker's own rule shows the picked label through the class
    `.cv-layers-pick` (`design-canvas-compact.css:123-139`). The picker's
    glyph follows the pick in the same way
    (`examples/basic/design-canvas-inspect.css:239-242`).
  - The second review found the same problem on a screen with a selection. On
    the phone's `design/canvas/layers/sheet`, a pick of `Desktop · Light` hid
    `Mobile · Light`, but Layers still named Mobile and marked its secondary
    Action, and Selection kept that Action. The fix round of the branch made
    a pick clear a screen's selection, as the product does:
    - `ScreenInspect` (`canvas/parts/inspect_screen.tsx:124`) draws the
      selected panel and a cleared copy of it. The selected copy carries the
      selection's frame in `data-cv-selection-frame`. The cleared copy holds
      the Layers tree of the picker's frames at its default depth, with a
      head label for each frame, and the Selection hint. Welcome's Props
      field takes its input id from the instance scope, so that the two
      copies do not repeat an id.
    - `SelectionPill` and `ElementPill` (`canvas/parts/selection.tsx:210` and
      `:231`) carry their frame in `data-cv-selection-frame` too.
    - In the compact form, one rule for each screen frame
      (`design-canvas-compact.css:141-178`) shows the selected copy and the
      pill while the picker shows the selection's frame. Otherwise the
      cleared copy shows, and the pill hides.
    - A desktop render draws both copies too, because it turns compact below
      the shell's breakpoint of 56.25rem (`design-canvas-compact.css:7`).
      The wide canvas never shows the cleared copy. In a desktop render,
      `shownFrames` lists the first shown frame first, which the wide canvas
      names.
    - In a strict build of commit `bb430c1b7`, 23 states of a screen follow
      a pick in this way on a phone: 10 with the Inspect sheet open, and 14
      with the pill of a screen selection.
      `design/canvas/layers/default/highlight-nested` has both.
  - Five parts draw Inspect for one chosen frame of a variant set:
    `ChosenVariantInspect`, `ActionInspect`, and `DefaultInspect` for the
    Action and the Toolbar, `RemovedInspect` for the removed Compact, and
    `FailedStoryInspect` for the Menu's failed story. Each takes one frame
    and draws `InspectFrameSelected` with a fixed variant. Browse's Variants
    marks the chosen variant (`canvas/parts/inspect_sets.tsx`, and
    `DefaultBrowse` and `RemovedBrowse` in `canvas/components/parts/browse.tsx`)
    or story (`MenuBrowse`, `canvas/stories/parts/browse.tsx:75`).
  - The mockups hold saved props only for Default and Disabled: `ACTION_SAVED`
    (`canvas/parts/component_props.tsx:53-63`) and the type `ChosenVariant`
    (`canvas/props/parts/inspect.tsx:16`). The Layers rows differ by variant:
    `ACTION_LAYERS` gives Default a hint paragraph that the own example and
    Disabled do not have (`canvas/parts/layer_components.ts:54-60`).
- **Problem:**
  - About 59 phone states depend on the picked frame: 36 states of a variant
    set and 23 states of a screen with a selection. The screen states solve
    the pick through the cleared copy of `ScreenInspect`, and the states of
    a variant set do not solve it. The counts come from a strict build of
    commit `bb430c1b7`.
  - On 34 phone artboards, a frame of a variant set is selected and the panel
    sheet is open, each under `design/canvas/`.
    - On Inspect, 23: `components/compare/props`, `components/usage`,
      `components/usage/failed`, `components/usage/loading`,
      `props/editing`, `props/editing/edited`, `props/editing/reset`,
      `props/editing/unset`, `props/loading`, `props/loading/failed`,
      `props/preparing`, `props/preparing/failed`, `props/read-only`,
      `props/read-only/disabled`, `props/states`, `props/states/error`,
      `props/states/expired`, `props/states/invalid`,
      `props/states/invalid-together`, `props/states/later-edit`,
      `props/states/later-pending`, `stage/component-set/disabled-inspect`,
      and `stories/failed/inspect`.
    - On Browse, 11: `browse/variant`, `components/removed/browse`,
      `components/usage/browse`, `props/read-only/browse`,
      `props/read-only/disabled-browse`, `stage/component-set/default`,
      `stage/component-set/disabled`, `stage/component-set/toolbar-browse`,
      `stage/component-set/toolbar-secondary-browse`, `stories/failed`, and
      `stories/storybook/added`.
  - On 2 more, the sheet is closed and the pill names a Toolbar Action that
    is selected on the Toolbar's own frame:
    `stage/component-set/toolbar-primary` and
    `stage/component-set/toolbar-secondary`.
  - On each, the panel or the pill keeps the selected frame's variant after
    a pick. Inspect keeps its Layers tree, Selection, and Props. Browse keeps
    its Variants mark. Each state that draws frames also swaps the shown
    frame. The four loading states `components/usage/failed`,
    `components/usage/loading`, `props/loading`, and `props/loading/failed`
    draw no frame. For example, the phone render of `props/read-only` offers
    eight frames, from `Action · Light` to `Secondary · Dark`. After a pick
    of `Disabled · Light`, its panel still names `Default · Light` and shows
    Default's saved props.
  - The cleared copy covers only a screen, where a pick clears the
    selection. A variant set needs a selected copy for each frame that the
    picker offers, because a pick there selects the picked frame.
  - The stale panel is older than the Layers tree. Commit `c128a77ed`, which
    has no Layers tree, already drew Selection for one frame with the same
    in-place picker (`props/parts/inspect.tsx:86` at that commit).
- **Screenshot:** The second review marked, on the phone's
  `design/canvas/layers/sheet` after a pick of `Desktop · Light`, the frame
  picker and the Layers head that still named `Mobile · Light`. The fix round
  fixed that screen state. A variant set looks the same today: after a pick
  of `Disabled · Light` on the phone render of `props/read-only`, the open
  sheet still names `Default · Light`.
- **Impact if no action:** A phone reader who picks another frame of a
  variant set sees a panel that describes a frame that is no longer shown.
  The mockups then contradict the product's rule that a pick selects the
  picked frame, and each new phone state solves the pick again.
- **Root question:** How does every phone artboard show the panel and the
  pill of the frame that the reader picks?
- **Options:**
  - **A.** One mechanism at the shell for screens and variant sets: the
    panel and the pill are functions of the picked frame. On a screen, a pick
    away from the selection's frame shows the cleared panel and no pill. On a
    variant set, a pick shows the picked frame selected, with its Layers
    tree, Selection, and Props on Inspect, and its Variants mark on Browse.
    Each copy carries its frame's id, and the frame's own picker rule shows
    it. It reaches about 59 phone states, with up to ten copies on a variant
    set. The Action's own example and Secondary also need new Selection and
    Props drawings, because only Default and Disabled have saved props. The
    Menu's own example and its Disabled story need the same, because only
    the failed Expanded story has a Props drawing. Effort: Large.
- **Left out:**
  - A picker that opens one artboard for each frame, because the contract
    says that the picker opens no destination.
  - A frozen or hidden picker, because the device chrome page gives the
    phone's entry bar a picker that lists the entry's frames.
  - A closed panel sheet on these phone artboards, because the controls
    design opens the phone's panel sheet at Props over the chosen frame
    (`docs/protocol/mokly-component-controls-design.md:11-12`).
  - Marks that hide in place while another frame shows, because the tree
    would keep the open path, and a tree whose frame changes opens at its
    default depth.
  - A script, or a saved state for each pick, because the artboards are
    static and the picker works in place.
  - A note under the artboard, because a note does not make the panel agree
    with the frame.
  - Change nothing, because the panel keeps contradicting the product's pick
    rule.
  - These leave one real approach that keeps the in-place picker and the open
    sheet.
- **Wider fix:** A. One mechanism that derives every panel part and the pill
  from the picked frame keeps them in step with the shown frame on every
  phone state, as the Layers head and the picker's glyph already do.
- **Previous examples:** The Layers head of the screen artboards with nothing
  selected named the old frame after a pick, until commit `b86d3471e` gave it
  one label for each picker option. The Layers sheet of a selected screen
  kept the hidden frame, until commit `d871af327`, the second fix round of
  the branch, drew a cleared copy.
- **Related:**
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
    deleted on 2026-12-07: the same Inspect copies. Cal chose its option B on
    2026-12-06, and `layersMarkViolations` in
    `tests/helpers/design_layers_marks.ts` now checks the Layers mark of
    every Inspect copy that draws the Layers tree and the Selection section.
    The tree marks exactly one row when Selection shows a selected instance
    or element, and no row when it shows the hint or a selected frame of a
    variant set. The check reads the cleared copy that A here rebuilds, at
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:124-157`.
    That check must hold for the rebuilt copy too. Each copy that A here adds
    for a picked frame of a variant set shows a selected frame, so its tree
    must mark no row. Neither answer depends on the other.
  - The same cleared copy shows the pending state of element details, under
    Cal's answer A of 2026-12-04 to
    [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md).
    Milestone 19 of the element inspection plan built the last part of that
    answer on 2026-12-09 and deleted the item. The pending views include the
    copy of Inspect with the selection cleared, in `ScreenInspect` at
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:124-157`.
    That copy keeps the loading line and the rows that open
    `loading-selected` while element details load, through the `loadingTo`
    field of `examples/basic/specs/design/canvas/parts/layers.ts:32`. When A
    here rebuilds the cleared copy, it must keep both. Neither answer
    depends on the other.
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md):
    several of these artboards are ends of the recorded tab pairs, such as
    `props/read-only` and `props/read-only/browse`. After a pick, the tab of
    such an artboard still opens the pair of the selected variant, so the two
    fixes must agree on which state a tab keeps.
  - [selection-rules-omit-hidden-frame.md](selection-rules-omit-hidden-frame.md):
    the protocol pages do not yet say that a selection clears when its frame
    no longer shows. A follows the product's rule.
  - [affected-component-artboards.md](affected-component-artboards.md) names
    `inspect_default.tsx` for the Affected list in Usage. A copies no Usage,
    so the two changes touch different parts of that file.
  - [canvas-side-by-side-pair-rules.md](canvas-side-by-side-pair-rules.md):
    the same per-frame rules of the compact picker. Its option D makes the
    checked picker option the one source of the shown pair in both layouts,
    so A here and that option change the same rules and must agree.
  - The same artboards take the phone pan. Cal chose option C of
    [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md)
    on 2026-12-04: on a phone, the canvas pans a selection above the open
    sheet. Milestones 18 and 19 of the element inspection plan built it, and
    Milestone 19 deleted the item on 2026-12-09. That item named
    `design/canvas/browse/variant` and `design/canvas/stories/failed` among
    the artboards with a frame selected under the open sheet. Since
    Milestone 30 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-30-mockups-of-answer-144), the canvas pans the frame
    of `browse/variant` above the sheet. Under Cal's answer A of 2026-12-05
    to
    [the item `selection-taller-than-sheet-strip.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/selection-taller-than-sheet-strip.md),
    it pans the frame of `stories/failed` until the frame's label meets the
    bottom of the entry bar. Milestone 19 deleted that item too. The section
    "Compact Layout" of `docs/protocol/mokly-shell-device-chrome.md` states
    both rules. A selection that does not fit pans until the top of its name
    tag, or of a selected frame's label, meets the bottom of the entry bar.
    Under A here, the selected frame follows the frame picker, so the pan
    must place the selection of each picked frame.
  - [inspect-body-owns-selection-section.md](inspect-body-owns-selection-section.md):
    the same part. Its option D gives `InspectBody` in
    `examples/basic/specs/design/canvas/parts/inspect_layers.tsx` a required
    `selection` prop, and one shared wrapper writes the Selection section of
    every Inspect copy. The cleared copy that A here rebuilds, and each copy
    that A adds for a picked frame of a variant set, then pass their
    Selection section through that prop. Neither answer depends on the
    other.
  - [phone-variant-route-keeps-desktop-size.md](./phone-variant-route-keeps-desktop-size.md): the same frame picker of the compact layout. A pick of another variant's frame there keeps the desktop size. Neither answer depends on the other.
- **Recommendation:** A. It is the only approach that keeps the in-place
  picker, the open sheet, and a panel and a pill that name the shown frame.
- **Action:** fix after merge, apply A, because it reaches about 59 phone
  states. A follows the product, which selects the picked frame of a variant
  set and clears a selection whose frame a pick hides, as the fix round of
  the branch already draws for the screen states.
