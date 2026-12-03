# Phone frame picks keep the old variant's panel

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: the wider fix of
  finding 5 of its first review, with a problem outside the scope that the
  check of that finding found.
- **Location:** `examples/basic/specs/design/canvas/props/parts/inspect.tsx:46`
  (`ChosenVariantInspect`),
  `examples/basic/specs/design/canvas/parts/set_inspect.tsx:29`
  (`ActionInspect`),
  `examples/basic/specs/design/canvas/components/parts/inspect_default.tsx:81`
  (`DefaultInspect`), `examples/basic/specs/design/canvas/parts/inspect_sets.tsx`
  (Browse's Variants for a chosen variant),
  `examples/basic/specs/design/canvas/parts/layer_components.ts:54-60`
  (`ACTION_LAYERS`),
  `examples/basic/specs/design/canvas/parts/component_props.tsx:52-62`
  (`ACTION_SAVED`), `examples/basic/design-canvas-compact.css:123-139` and
  `:179-200`, the picker rules,
  `examples/basic/specs/design/canvas/parts/inspect_layers.tsx:34-47`
  (`shownFrames`), and `packages/viewer/src/shell/workspace_picks.ts:50-63`,
  the product's pick.
- **Reason:** The fix draws up to ten copies of the panel in each of 27 phone
  artboards, and the stale panel is older than the branch that found it.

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
    (`docs/protocol/mokly-shell-device-chrome.md:121-126`).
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
    Default.
  - The design links contract says that the frame picker works in place and
    opens no destination (`docs/protocol/mokly-design-links.md:51-52` and
    `:82-83`). On a phone artboard, a CSS rule for each picker option shows
    the frame whose `data-cv-frame` matches the picked option:
    `design-canvas-compact.css:130-139` for a screen's frames and `:179-200`
    for a variant set's frames.
  - In the product, a phone pick of a frame of the routed row selects that
    frame. A pick of another row opens that row's entry, whose route then
    selects its frame (`packages/viewer/src/shell/workspace_picks.ts:50-63`).
    So the panel follows the picked frame. The device chrome page shows the
    selected frame of a variant set alone with the picker, and it lets a pick
    set the selected viewport and scheme of a screen
    (`docs/protocol/mokly-shell-device-chrome.md:127-138`).
  - A review of 2026-12-03 found that the Layers head named the old frame
    after a pick. Commit `b86d3471e` fixed it for the screen artboards with
    nothing selected. `shownFrames` (`canvas/parts/inspect_layers.tsx:34-47`)
    draws one head label for each picker frame, tagged with the frame's id.
    The picker's own rule shows the picked label through the class
    `.cv-layers-pick` (`design-canvas-compact.css:123-139`). The picker's
    glyph follows the pick in the same way
    (`examples/basic/design-canvas-inspect.css:239-242`).
  - Three parts draw Inspect for one chosen frame of a variant set:
    `ChosenVariantInspect`, `ActionInspect`, and `DefaultInspect`. Each takes
    one frame and draws `InspectFrameSelected` with a fixed variant. Browse's
    Variants marks the chosen variant (`canvas/parts/inspect_sets.tsx`).
  - The mockups hold saved props only for Default and Disabled: `ACTION_SAVED`
    (`canvas/parts/component_props.tsx:52-62`) and the type `ChosenVariant`
    (`canvas/props/parts/inspect.tsx:16`). The Layers rows differ by variant:
    `ACTION_LAYERS` gives Default a hint paragraph that the own example and
    Disabled do not have (`canvas/parts/layer_components.ts:54-60`).
- **Problem:**
  - On 27 phone artboards, a frame of a variant set is selected and the panel
    sheet is open, each under `design/canvas/`.
    - On Inspect, 20: `components/compare/props`, `components/usage`,
      `components/usage/failed`, `components/usage/loading`,
      `props/editing`, `props/editing/edited`, `props/editing/reset`,
      `props/editing/unset`, `props/loading`, `props/loading/failed`,
      `props/preparing`, `props/preparing/failed`, `props/read-only`,
      `props/read-only/disabled`, `props/states`, `props/states/error`,
      `props/states/expired`, `props/states/invalid`,
      `props/states/invalid-together`, and
      `stage/component-set/disabled-inspect`.
    - On Browse, 7: `browse/variant`, `components/removed/browse`,
      `components/usage/browse`, `props/read-only/browse`,
      `props/read-only/disabled-browse`, `stage/component-set/default`, and
      `stage/component-set/disabled`.
  - On each, a pick swaps the shown frame, but the panel keeps the selected
    frame's variant. Inspect keeps its Layers tree, Selection, and Props.
    Browse keeps its Variants mark. For example, the phone render of
    `props/read-only` offers eight frames, from `Action · Light` to
    `Secondary · Dark`. After a pick of `Disabled · Light`, its panel still
    names `Default · Light` and shows Default's saved props.
  - The stale panel is older than the Layers tree. Commit `c128a77ed`, which
    has no Layers tree, already drew Selection for one frame with the same
    in-place picker (`props/parts/inspect.tsx:86` at that commit).
- **Impact if no action:** A phone reader who picks another frame sees a panel
  that describes a frame that is no longer shown. The mockups then contradict
  the product's rule that a pick selects the picked frame.
- **Root question:** How does a phone artboard of a variant set with a
  selected frame show the panel of the frame that the reader picks?
- **Options:**
  - **A.** Every panel part that depends on the picked frame follows the
    pick. On Inspect, draw the Layers tree, Selection, and Props once for each
    picker option. On Browse, draw the Variants mark once for each option.
    Tag each copy with the frame's id, so that the frame's own picker rule
    shows the picked copy, as it shows the Layers head with nothing selected.
    The cost is up to ten panel copies in each of the 27 artboards. The
    Action's own example and Secondary also need new Selection and Props
    drawings, because only Default and Disabled have saved props. Effort:
    Large.
- **Left out:**
  - A picker that opens one artboard for each frame, because the contract
    says that the picker opens no destination.
  - A frozen or hidden picker, because the device chrome page gives the
    phone's entry bar a picker that lists the entry's frames.
  - A closed panel sheet on these phone artboards, because the controls
    design opens the phone's panel sheet at Props over the chosen frame
    (`docs/protocol/mokly-component-controls-design.md:10-11`).
  - A note under the artboard, because a note does not make the panel agree
    with the frame.
  - Change nothing, because the panel keeps contradicting the product's pick
    rule.
  - These leave one real approach that keeps the in-place picker and the open
    sheet.
- **Wider fix:** A. One copy for each picker option, shown by the picker's own
  rule, keeps every panel part in step with the shown frame, as the Layers
  head and the picker's glyph already do.
- **Previous examples:** The Layers head of the screen artboards with nothing
  selected named the old frame after a pick, until commit `b86d3471e` gave it
  one label for each picker option.
- **Related:**
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md):
    several of these artboards are ends of the recorded tab pairs, such as
    `props/read-only` and `props/read-only/browse`. After a pick, the tab of
    such an artboard still opens the pair of the selected variant, so the two
    fixes must agree on which state a tab keeps.
  - [affected-component-artboards.md](affected-component-artboards.md) names
    `inspect_default.tsx` for the Affected list in Usage. A copies no Usage,
    so the two changes touch different parts of that file.
- **Recommendation:** A. It is the only approach that keeps the in-place
  picker, the open sheet, and a panel that names the shown frame.
- **Action:** fix after merge, apply A, because it draws up to ten panel
  copies in each of 27 artboards. A follows the device chrome page, which
  shows a variant set's selected frame alone, so the shown frame and the
  panel's frame must be one.
