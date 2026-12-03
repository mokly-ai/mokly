# Canvas tab links pair states by hand

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: the wider fix of
  findings 2 and 3 of its first review.
- **Location:** `examples/basic/specs/design/canvas/parts/tab_pairs.ts`, the
  pair record; `examples/basic/specs/design/canvas/parts/navigation_states.ts:67-71`,
  `:81-83`, and `:175-185`, the tab targets of Welcome's states, and `:114-116`,
  those of the Details selections;
  `examples/basic/specs/design/canvas/elements/parts/navigation.ts:12-17`;
  `examples/basic/specs/design/canvas/layers/parts/navigation.ts:7`;
  `examples/basic/specs/design/canvas/browse/parts/navigation.ts:12-19`; the
  other navigation files under
  `examples/basic/specs/design/canvas/{components,evidence,flows,outcomes,props,search}/parts/navigation.ts`;
  `docs/protocol/mokly-design-links.md:17-26`; and
  `docs/protocol/mokly-design-links-navigation.md:27`.
- **Reason:** The fix rewrites the tab links of every Canvas folder and turns
  each unpaired state into an explicit choice, which is more than the review
  fix of the branch needed.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Canvas family:** the design artboards under
    `examples/basic/specs/design/canvas`, published as `design/canvas/**`,
    which draw the Mokly viewer.
  - **Browse and Inspect:** the first two tabs of the viewer's right panel:
    Browse shows the entry, and Inspect shows the Layers tree and the
    selection.
  - **Tab link:** a tab of a static artboard's right panel, drawn as a link to
    the artboard that shows the entry on that tab.
  - **Pair:** two artboards that show one state of an entry, one on Browse
    and one on Inspect, whose tab links open each other.
- **Background:**
  - The artboards depict an example catalogue. Welcome and Details are
    screens. The Action is a component with the saved variants Default and
    Disabled, and the Toolbar is a component that holds two Actions. The
    overview, `design/canvas/overview`, is Welcome's main artboard on Browse.
    Overlay is a compare mode of the Changes tab.
  - The artboards are static pages, so each tab of the right panel is a link
    to another artboard. Some depict Serve, the local server, where Props
    edits a saved variant. Others depict a static build, where Props reads
    the saved props.
  - The design links contract says that a destination artboard depicts its
    own canonical state, and that the earlier panel tab, query, sheet, zoom,
    and frame state do not carry over. Only the paired states that the
    navigation links page and the comparison links page define keep their
    subject or their compare mode
    (`docs/protocol/mokly-design-links.md:17-26`). The tab row of the
    navigation links page is `docs/protocol/mokly-design-links-navigation.md:27`.
  - `canvas/parts/tab_pairs.ts` holds the one pair record, `TabPair`: a
    Browse destination and an Inspect destination. `SET_PAIRS` pairs the
    Action's set and the Toolbar's set with nothing selected, and the
    Toolbar's set with each of its two Actions selected. `CHOSEN_PAIRS` pairs
    the Action's Default and Disabled chosen, in Serve and in a static build.
    The tab links and the Variants links of these states read the record.
  - Every other state names its tab targets by hand: 38 lines in 10
    navigation files set a `browseTab` or an `inspectTab` value. For example,
    Welcome's shared `tabs` object (`navigation_states.ts:67-71`) sends the
    Browse tab of a Welcome state to the overview and its Inspect tab to
    `design/canvas/layers/default`. Only `inspect/selection` and
    `inspect/sections` override it, with `design/canvas/browse/selection`,
    which keeps their selection.
  - The design tests check that every link opens an existing design entry
    (`tests/helpers/design_rules.ts:63-69`). They check the exact target of
    each link that `tests/fixtures/design/expectations.json` lists, 64 of
    them on the tab strip. A few browser cases also follow tab links, such as
    the published journey in `tests/browser/component_controls_cases.ts:195-211`.
- **Problem:**
  - A review of 2026-12-03 found two defects of this class. The branch fixed
    both with the pair record in commit `b86d3471e`. From the published
    Default, the Browse tab and then the Inspect tab led into the editable
    Serve examples. Both Toolbar Action selections shared one Browse
    artboard, whose Inspect tab always opened the primary Action.
  - Other states still fall back on a round trip through Browse. Welcome's
    selections of the Toolbar and of its two Actions, the element selections,
    and the Layers selections open the overview from their Browse tab, and
    the overview's Inspect tab opens Layers with nothing selected. The
    Action's Overlay comparison opens `design/canvas/components/usage/browse`
    from its Browse tab, whose Inspect tab opens
    `design/canvas/components/usage` without Overlay. The Inspect tab of
    `design/canvas/browse/highlight` opens `design/canvas/layers/default`,
    where Highlight components is off (`browse/parts/navigation.ts:12-19`
    and `:33`).
  - The contract's canonical-state rule allows these fallbacks. But no record
    says which states are pairs and which fall back, so each new state
    chooses again. A wrong pair passes the tests unless the fixture or a
    browser case checks its link.
- **Impact if no action:** A new Canvas state can link its tabs to a state
  with another subject or another build, as the two defects did. A reader
  then returns to another state than the one that they left.
- **Root question:** How does every Canvas state get the artboard of each
  tab, as a stated pair that keeps its subject or as a stated fallback?
- **Options:**
  - **A.** Keep the targets by hand, and add a test that the tab link of a
    Browse or Inspect artboard opens an artboard whose tab link returns,
    unless a list names the state as a fallback. It finds a wrong pair but
    does not prevent one. A test for the class needs the user's approval.
    Effort: Medium.
  - **B.** One pairing record for every Browse and Inspect pair of the Canvas
    family, keyed by the state that the pair keeps. Each unpaired state gets
    an explicit default destination, which is its destination today, or its
    tab stays a picture where it is one today. The tab links and the Variants
    links of every folder come from the record. B keeps each current
    destination, so it rewrites the navigation files of every folder but
    changes no link. A later change that turns a fallback into a pair adds a
    promise to the navigation links page, so it is a separate choice.
    Effort: Large.
- **Left out:**
  - A Browse artboard for every Inspect state and the reverse, because it
    doubles the family, and the contract allows a canonical fallback.
  - Change nothing, because each new state then chooses its targets again,
    which is the cause of the two defects.
- **Wider fix:** B. When every tab link reads one record, each pair and each
  fallback is a stated choice, and a new state cannot skip the choice.
- **Previous examples:** The two defects above, fixed in commit `b86d3471e`.
  The comparison links keep the chosen compare mode across tabs through
  destinations that are paired by hand: the Default variant's Inspect tab in
  Overlay opens `components/compare/props`, where Overlay stays chosen
  (`docs/protocol/mokly-design-links-comparisons.md:31-33`).
- **Related:** [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md)
  covers phone artboards that are ends of the recorded pairs, such as
  `props/read-only` and `stage/component-set/disabled-inspect`. Once a phone
  pick shows another variant's panel, the tab of that artboard still opens
  the pair of the selected variant. The two fixes must agree on which state
  a tab keeps.
- **Recommendation:** B. It extends the record that fixed the variant sets to
  every folder, and it makes each fallback a visible choice.
- **Action:** fix after merge, apply B, because it rewrites the tab links of
  every Canvas folder and turns each unpaired state into an explicit choice.
  B keeps each current destination, so it changes no requirement and removes
  no link.
