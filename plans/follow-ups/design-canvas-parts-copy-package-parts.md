# Design canvas parts redraw package parts

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the branch `calummoore/live-presence-cursors-implementation-degj`, the viewer components milestone of live presence.
- **Location:**
  - Under `examples/basic/specs/design/library/canvas/`: `selection.view.tsx`, `canvas-frame.view.tsx`, `zoom-pill.view.tsx`, `swipe-divider.view.tsx`, and `glyphs.tsx`.
  - Under `examples/basic/specs/design/library/panels/`: `change-stepper.view.tsx`, `compare-modes.view.tsx` with `compare_icons.tsx`, `floating-panel.view.tsx`, `panel-tabs.view.tsx`, and `phone-dock.view.tsx`.
  - Under `examples/basic/specs/design/library/inspector/`: `frames-filter.view.tsx` and `box-model.view.tsx`.
  - The sheet of each of these eleven views, with the same name under `examples/basic/design-library/{group}/`.
  - The package parts under `packages/ui/src/`: `canvas-selection/`, `canvas-frame/`, `canvas-zoom-pill/`, `swipe-divider/`, `change-stepper/`, `compare-modes/`, `floating-panel/`, `panel-tabs/`, `canvas-dock/`, `frames-filter/`, `inspect-selection/box-model.tsx`, and `icons/canvas-icons.tsx`.
  - The shared Canvas sheets under `examples/basic/` that select the classes and the `data-` hooks of these parts: `design-canvas.css`, `design-canvas-changes.css`, `design-canvas-compact.css`, `design-canvas-components.css`, `design-canvas-flows.css`, `design-canvas-inspect.css`, `design-canvas-loading.css`, `design-canvas-outcomes.css`, `design-canvas-presence.css`, `design-canvas-props.css`, `design-canvas-sections.css` and `design-canvas-shell.css`.
  - `docs/protocol/mokly-design-component-library-canvas.md` lines 6 to 10, and `AGENTS.md` lines 213 to 221.
- **Reason:** The copies were on `origin/main` before this branch, and each move changes the requirement at `mokly-design-component-library-canvas.md` lines 6 to 10, which needs the user.

- **Terms:**
  - **Design library part:** a shared component of the design mockups under `examples/basic/specs/design/library`, with its own sheet under `examples/basic/design-library`.
  - **Package part:** a component of `@mokly/ui` under `packages/ui/src`, which the product renders. The package exports each folder as a subpath.
  - **Static depiction:** a render that runs no script, such as a design artboard. There, a package control draws as a picture of itself, or as a link where the part takes an address.
  - **Design link:** a link in a design view to the artboard that shows the outcome of a control. `docs/protocol/mokly-design-links-navigation.md` lines 11 and 12 require it where such an artboard exists.
  - **Keyboard-stop check:** `keyboardStopViolations` in `tests/helpers/design_rules.ts` lines 110 to 128. On a design screen, it reports each enabled button. It also reports each element with a `tabindex` other than `-1`, unless the element is an `a` element.
- **Background:**
  - `AGENTS.md` lines 213 to 221, under Product, say that for a shared component that `@mokly/ui` provides, the design view imports the package component. The sheet imports the package stylesheets of that component and of each package component that it renders.
  - `mokly-design-component-library-canvas.md` lines 6 to 10 say that each of its parts implements its own markup and stylesheet, apart from the cursor and the row readers, and that the selection draws another person's selection with the `@mokly/ui` selection of other readers.
  - PR #488, commit `6d4f4f6cf` of 2026-11-24, added these design parts, their package parts, and that sentence. On `origin/main`, the sentence gives the reason that `@mokly/ui` does not provide these parts. The package parts of the same commit made that reason false, and this branch removed it.
  - Some design files render package parts already. `canvas/cursor.view.tsx` renders `CanvasCursor`, and `examples/basic/design-library/canvas/cursor.css` line 3 imports its stylesheet. `examples/basic/specs/design/library/chrome/row-readers.view.tsx` renders `RowReaders`. `canvas/selection.view.tsx` renders `CanvasSelection` for another person's selection, at line 99, and `examples/basic/design-library/canvas/selection.css` line 12 imports its stylesheet.
  - `canvas/frame_compare.tsx` lines 7 and 8 import the package `comparison-pane` and `comparison-stage`. `canvas-frame.view.tsx` imports `FrameComparison` from it at line 9, and `examples/basic/design-library/canvas/canvas-frame.css` lines 8 and 9 import their stylesheets.
  - The presence change added a `people` form to the package `CanvasSelection` and a `remote` variant to the design selection. Since 2026-12-05 that variant renders the `people` form with its one person. The other variants of the design selection keep their own markup.
  - The design parts and the package parts that they copy:

    | Design part                                      | Package part                                                 |
    | ------------------------------------------------ | ------------------------------------------------------------ |
    | `canvas/selection`                               | `CanvasSelection` in `canvas-selection/`                     |
    | `canvas/canvas-frame`                            | `CanvasFrame` in `canvas-frame/`                             |
    | `canvas/zoom-pill`                               | `CanvasZoomPill` in `canvas-zoom-pill/`                      |
    | `canvas/swipe-divider`                           | `SwipeDivider` in `swipe-divider/`                           |
    | `panels/change-stepper`                          | `ChangeStepper` in `change-stepper/`                         |
    | `panels/compare-modes`, with `compare_icons.tsx` | `CompareModes` in `compare-modes/`, with `compare-icons.tsx` |
    | `panels/floating-panel`                          | `FloatingPanel` in `floating-panel/`                         |
    | `panels/panel-tabs`                              | `PanelTabs` in `panel-tabs/`                                 |
    | `panels/phone-dock`                              | `CanvasDock` in `canvas-dock/`                               |
    | `inspector/frames-filter`                        | `FramesFilter` in `frames-filter/`                           |
    | `inspector/box-model`                            | `BoxModel` in `inspect-selection/box-model.tsx`              |
    | `CanvasGlyph` in `canvas/glyphs.tsx`             | `CanvasIcon` in `icons/canvas-icons.tsx`                     |

  - `CanvasGlyph` has 20 names and `CanvasIcon` has 22. The 15 names that both sets hold draw the same strokes.
  - The design `minus`, `plus` and `folder-branch` draw the strokes of the package `zoom-out`, `zoom-in` and `branch`. The design `chevron-up` is the package `chevron` turned 180 degrees, as the sheet of `ChangeStepper` turns it.
  - The design `refresh` draws the strokes of `RefreshGlyph`, which only `packages/ui/src/compare-modes/compare-icons.tsx` holds, at a fixed 15 pixels.
- **Problem:** Eleven design parts and the design glyphs copy the package parts in the table above, against the rule of `AGENTS.md`. Only the cursor, the row readers and the `remote` variant of the selection render their package parts.
- **Impact if no action:** Each change to a package part needs a matching hand edit of its design copy. The drawings can show a part that the product no longer draws.
- **Root question:** How do the design parts of the Canvas viewer stay the same as the parts that the product renders?
- **Options:**
  - **A.** Change nothing. Each change of a package part then needs a hand edit of its copy. Effort: Small.
  - **B.** Move the five parts and the glyphs that need no new package form, and keep the other six as copies. Name the six in lines 6 to 10 of the canvas library doc. Effort: Large.
    - The selection draws each variant with `CanvasSelection`, as its `remote` variant does. The design stylesheets hide the tags of the reader's own selection through `.cv-sel-name`, `.cv-sel-size` and `.cv-sel-pad`, and each tag of the package selection through `.mbk-canvas-tag`, at `examples/basic/design-canvas-compact.css` lines 194 to 197 and `examples/basic/design-canvas-shell.css` lines 147 to 150.
    - The package writes `.mbk-canvas-tag` on each of its tags: the name, the size, the redline and the tag of other readers. So after the move `.mbk-canvas-tag` hides every tag, and B deletes the three `.cv-sel-` hooks from both rules.
    - The package redline of the selection reads `--mbk-canvas-frame-scale`, which the design frame does not set. The design redline reads `--cv-frame-scale`.
    - The change stepper draws each variant with `previousHref` and `nextHref`.
    - The compare modes draw each variant with `interactive={false}`. The package link form lacks the `aria-keyshortcuts` that the design tile has at `compare-modes.view.tsx` line 75.
    - The package marks the shown tile with `aria-current="page"`. The design marks a tile `"page"` when its link opens the rendered artboard, and else marks the shown tile `"true"`, at `compare-modes.view.tsx` lines 66 and 74.
    - `tests/browser/design_scroll_together_cases.ts` lines 112 and 130 read the design class `cv-mode-refresh`.
    - The Frames filter draws each variant as native controls. The design inputs carry `data-cv-frames`, and the package inputs carry `data-frames-toggle`.
    - The Canvas stylesheets read `data-cv-frames` to hide frames: `examples/basic/design-canvas-shell.css` lines 126 to 132, `design-canvas.css` lines 225, 231 and 273, `design-canvas-flows.css` lines 28 and 34, and `design-canvas-outcomes.css` lines 125 and 128. `tests/browser/design_canvas_cases.ts` and `tests/browser/component_workspace_cases.ts` read it too.
    - The box model draws each variant with the `sizes` prop of `BoxModel`.
    - The glyphs map by the strokes above. The design needs a package glyph for `refresh`, so the package exports `RefreshGlyph` or adds `refresh` to `CanvasIcon`.
    - `CanvasGlyph` has 27 call sites in 14 files besides `glyphs.tsx`. Nine of the files are library views of the table above. Five are under `examples/basic/specs/design/canvas/parts/`: `catalogue.tsx`, `inspect.tsx`, `inspect_selection.tsx`, `selection.tsx` and `stage.tsx`.
    - `CanvasGlyph` writes the class `cv-glyph`, at `glyphs.tsx` line 127. `CanvasIcon` writes only `mbk-reset`, at `packages/ui/src/icons/canvas-icons.tsx` line 186.
    - So six `.cv-glyph` rules then match nothing: `examples/basic/design-canvas-compact.css` line 303, `design-canvas-inspect.css` lines 188, 193 and 232, and `design-canvas-sections.css` lines 137 and 239. B gives each rule another hook.
    - Cost: six copies stay, the canvas frame among them. `tests/fixtures/design/adoption.json` requires the canvas frame on each Canvas screen that shows a frame.
  - **C.** Add the package forms that the other six parts need, then move all eleven parts and the glyphs. Effort: Large.
    - The zoom pill draws each control as a design link, at `zoom-pill.view.tsx` lines 12 to 14 and 42, to the three destinations of `zoom-pill.tsx` lines 16 to 18. `CanvasZoomPill` draws buttons or pictures only, so it needs a link form.
    - The `fit` presentation of `zoom-pill.tsx` line 15 is the dock's Fit on a phone, at `zoom-pill.view.tsx` lines 54 and 64 to 71 and `phone-dock.view.tsx` lines 76 to 78. `CanvasDock` draws its own Fit, so with the dock moved, `CanvasZoomPill` needs no `fit` form.
    - The package grip of the swipe divider, at `packages/ui/src/swipe-divider/swipe-divider.tsx` lines 146 to 157, always has `role="slider"` and `tabIndex={0}`. The keyboard-stop check reports it on the Swipe screen, `examples/basic/specs/design/canvas/changes/swipe.tsx`. So `SwipeDivider` needs a grip without a tab stop for a static depiction.
    - The design draws the sheet's close control as a design link, at `floating-panel.view.tsx` lines 8, 9 and 24. Each tab is a design link at `panel-tabs.view.tsx` lines 11 to 13 and 44. Each dock control is a design link at `phone-dock.view.tsx` lines 20, 21 and 37.
    - `FloatingPanel`, `PanelTabs` and `CanvasDock` draw buttons or pictures only, so each needs a link form. `ChangeStepper` and `CompareModes` already take an address for each control.
    - The design panel writes the class `cv-float` and `data-sheet`, at `floating-panel.view.tsx` lines 48 and 49. The package panel writes `mbk-float`, `data-floating-panel` and `data-sheet-open`, at `packages/ui/src/floating-panel/floating-panel.tsx` lines 129 to 133.
    - `.cv-float` is on 30 lines of `design-canvas-compact.css`, `design-canvas-inspect.css`, `design-canvas-loading.css`, `design-canvas-presence.css` and `design-canvas-shell.css`. `[data-sheet]` is on nine lines: `examples/basic/design-canvas-compact.css` lines 8, 12, 35, 40, 56 and 279, `design-canvas-inspect.css` lines 256 and 261, and `design-canvas-loading.css` line 17.
    - The design tabs write the class `cv-ptab`, which `design-canvas-inspect.css` lines 256 and 261 select.
    - `CanvasFrame` lacks the `zoom` and the `entry` of `canvas-frame.tsx` lines 33 and 30. It reads the inherited `--mbk-canvas-zoom` and takes no style, and it draws no entry name.
    - The design frame writes `data-cv-frame` and the other `data-cv-` attributes at `canvas-frame.view.tsx` lines 113 to 118. The package frame writes `data-canvas-frame` with the frame's kind only.
    - 27 lines of `design-canvas-changes.css`, `design-canvas-compact.css` and `design-canvas-components.css`, and 24 lines in 12 files under `tests/`, read `data-cv-frame`. Three more lines of those sheets read the attribute `data-cv-frame-pick` of the frame picker. Examples are `tests/browser/component_controls_cases.ts` line 14 and `tests/helpers/design_view_facts.ts` line 61.
    - The classes that the design frame writes, such as `cv-frame` and `cv-frame-label`, are on 58 lines of `design-canvas.css`, `design-canvas-changes.css`, `design-canvas-compact.css`, `design-canvas-components.css`, `design-canvas-outcomes.css` and `design-canvas-props.css`. The package frame writes `mbk-canvas-frame` classes.
    - `CanvasFrame` has no comparison form for the `compare` prop of `canvas-frame.tsx` line 34, which `frame_compare.tsx` draws. It is not known how much of it the `children` and `overlay` slots of the package frame can hold.
    - The package frame link has no current mark, where the design link sets `aria-current` at `canvas-frame.view.tsx` line 41. Its chevron is the 24-unit `ChevronIcon`, where the design draws the 16-unit canvas `chevron`.
    - The viewer renders each of these package parts, so each new form needs package tests, and the viewer must keep its behaviour.
    - Cost: the package gains forms that only the design uses.
  - **D.** C, and add a check that fails when a design library view draws a part that `@mokly/ui` provides without rendering it. The check needs a list that pairs design parts with package parts. It is a new gate, which needs the user. Effort: Large.
  - B, C and D also change lines 6 to 10 of the canvas library doc. The design library READMEs need no change: since 2026-12-04 they only link that doc for which Canvas parts render their package part (`examples/basic/README.md` lines 189 to 192 and `examples/basic/specs/design/library/README.md` lines 12 to 15).
  - B, C and D also move each rule of the shared Canvas sheets, `examples/basic/design-canvas*.css`, that selects a hook that the package part does not write. A missed selector then matches nothing, and no build fails. The counts above leave out comment lines.
  - B, C and D also update the design tests and fixtures. 24 files under `tests/` name the paths of these parts, the classes and the `data-` hooks that their views write, or the glyphs:
    - The fixtures `tests/fixtures/design/adoption.json`, `tests/fixtures/design/expectations.json` and `tests/fixtures/design-library/browser-inventory.json`.
    - The helpers `tests/helpers/design_reasons.ts`, whose line 202 reads `cv-ptab`, `tests/helpers/design_sources.ts` and `tests/helpers/design_view_facts.ts`.
    - The tests `tests/design_appearance.test.ts`, `tests/design_boundaries.test.ts` and `tests/design_catalogue.test.ts`.
    - 15 files under `tests/browser/`: `comparison_design_cases.ts`, `component_controls_cases.ts`, `component_design_cases.ts`, `component_design_inspection_cases.ts`, `component_design_navigation.spec.ts`, `component_evidence_cases.ts`, `component_workspace_cases.ts`, `design_canvas_cases.ts`, `design_comparison_stacks_cases.ts`, `design_component_stacks_cases.ts`, `design_highlight.spec.ts`, `design_library_cases.ts`, `design_scroll_together_cases.ts`, `design_stylesheet_evidence_cases.ts` and `shell_props_delivery.spec.ts`.
    - The stage class `cv-frames` is not a hook of these parts, so `tests/browser/design_portable_cases.ts` line 101 is not in the list.
- **Left out:** Drawing the controls of the six parts as pictures, so that the package picture forms fit. `docs/protocol/mokly-design-links-navigation.md` lines 11 and 12 require a link where an artboard shows the outcome.
- **Wider fix:** D. B and C remove the copies of today, but only a check stops a new copy.
- **Previous examples:**
  - Commits `14c6f9ec4` (#249), `7edabc306` (#251), `9f68de169` (#253) and `8eb2b9a0f` (#255), on 2026-10-30 and 2026-10-31, moved the chrome, the controls, the inspector, and the layout and theme of the design library to `@mokly/ui`.
  - `plans/follow-ups/canvas-glyphs-lack-shape-test.md` calls `glyphs.tsx` the design library's own copy of the Canvas glyphs.
- **Related:**
  - `plans/follow-ups/docs-deny-package-canvas-parts.md`: the same problem, from the element inspection work. It lists the same eleven copies and the glyph copy, and its options C, D and E also make the design parts and glyphs render `@mokly/ui`. Answer the two items together, and let the branch of the answer close both.
  - `plans/follow-ups/canvas-glyphs-lack-shape-test.md`: the same cause. With the glyphs moved, its shape test of `CanvasIcon` covers the glyphs of the design mockups too.
  - `plans/follow-ups/ui-design-package-import.md`: B, C and D add view and sheet imports of `@mokly/ui` by repository path. The answer there decides the form of those imports.
  - `plans/follow-ups/canvas-side-by-side-pair-rules.md`: the same code. Its fix derives the frame name as `canvas-frame.view.tsx` lines 100 to 113 do. C and D replace that markup with `CanvasFrame`, which writes no frame name. So they must keep the frame name, and the branch that lands second moves the derivation.
  - `plans/follow-ups/design-stop-check-skips-focusable-anchors.md`: the same check. It names the package grip at `swipe-divider.tsx` line 156, which the keyboard-stop check reports under C and D. They do not conflict.
  - `plans/follow-ups/design-rows-anchor-readers-by-css.md`: the same cause, a design part that does not follow its package part. That item lacks a field of a package record, and this item copies package markup.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same code. Its option C gives a shared class to the hidden step word of the design frame, at `examples/basic/design-library/canvas/canvas-frame.css` line 94 and `canvas-frame.view.tsx` line 136. C and D here replace that markup with `CanvasFrame`, whose step word is a package copy that its option C covers too. They do not conflict.
  - `plans/follow-ups/canvas-mockup-contrast-and-overlap.md`: the same code. It fixes the sheet of the design floating panel, `examples/basic/design-library/panels/floating-panel.css`. Under C and D, that part renders the package `FloatingPanel`, so its fix moves to the package sheet.
  - `plans/follow-ups/canvas-phone-sheet-explicit.md`: the same code. Its facts read the `data-sheet` of the design sheet form, at `floating-panel.view.tsx` lines 45 to 63. Under C and D, the package writes `data-sheet-open` in its place, so the compact rules that it names move to that hook.
  - `plans/follow-ups/package-pictures-act-like-controls.md`: the same picture forms. B, C and D make the design views draw the picture forms of `@mokly/ui`, such as the compare modes with `interactive={false}`. Its one picture rule then styles them in the design views too. They do not conflict.
  - `plans/follow-ups/design-views-draw-unregistered-links.md`: a shared wider fix, in part. Its option D checks that the root element of each shared component in a design view lies in an instance range of its registered part. D here checks that a design view renders the package part where `@mokly/ui` provides one. Both checks need a map from design parts to package parts.
- **Recommendation:** C. Every design part then renders the part that the product renders, as `AGENTS.md` asks, and no copy is left to drift. D best protects the codebase, because only a check stops a new copy.
- **Action:** ask the user, because B, C and D change the requirement of `mokly-design-component-library-canvas.md` lines 6 to 10 that each part draws its own markup, and no user decision covers that change.
