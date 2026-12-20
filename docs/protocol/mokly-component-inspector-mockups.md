# Component Inspector Mockups

This continues the [component inspector design](./mokly-component-inspector-design.md#design-mockups).
It holds the rules of the artboards that depict the right panel, and it lists
those artboards.

## Navigation And Metadata

Artboards contain no navigation footer for browsing mockup states. The Design
catalogue hierarchy links every owning page and its child galleries.
Saved-variant, usage, component, and instance links stay inside the depicted
product where they belong. Canvas links stay inside the Canvas family: a
control opens the Canvas artboard that shows its outcome, and a control without
one is a picture of itself. Every `aria-current="page"` link must point to the
rendered artboard's path, even when multiple states share a component/screen
title. Selection within a component or tree can use non-page current-item
semantics.

Display labels never identify the current destination or synthesize a
filename. Each depicted component shows the same display name, id, source
path, and description in the head of the Browse tab and in its source
references. The mockups' tabs, folded sections, toggles and sheets need no
script, so they work in sandboxed Browse frames and directly from disk. Each
artboard declares its tab, its unfolded sections and the section that the
panel opens scrolled to.

## Artboards

The `viewer-design/canvas/**` family depicts the right panel in both viewports. Each
entry's files derive from its path under the
[artifact path contract](./mokly-artifact-paths.md):

| Entry                                       | State                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `viewer-design/canvas/inspect/unchanged`    | An unmodified, light-only screen on the Browse tab, with no Changes tab                                                                                                                                                                                                                                                                                                                                                          |
| `viewer-design/canvas/inspect/selection`    | An instance selected on Mobile · Light, with its row marked in the Layers tree; saved states select the Toolbar and its Actions                                                                                                                                                                                                                                                                                                  |
| `viewer-design/canvas/inspect/sections`     | Usage unfolded below the selection and the Layers tree                                                                                                                                                                                                                                                                                                                                                                           |
| `viewer-design/canvas/inspect/props`        | Props unfolded below the Layers tree                                                                                                                                                                                                                                                                                                                                                                                             |
| `viewer-design/canvas/inspect/frames`       | The Frames filter of the Browse tab with Dark off and Highlight components on                                                                                                                                                                                                                                                                                                                                                    |
| `viewer-design/canvas/elements/selected`    | The first Action's button selected by a click inside that selected Action, with its path open in the Layers tree                                                                                                                                                                                                                                                                                                                 |
| `viewer-design/canvas/elements/hover`       | The hover outline of the element that the next click selects; a saved state outlines a nested Action                                                                                                                                                                                                                                                                                                                             |
| `viewer-design/canvas/elements/outside`     | An element outside every component; a saved state selects Invoice's pay button                                                                                                                                                                                                                                                                                                                                                   |
| `viewer-design/canvas/elements/path`        | The Toolbar's top element selected from its Layers row; a saved state selects the row one step down                                                                                                                                                                                                                                                                                                                              |
| `viewer-design/canvas/elements/unavailable` | A frame without element details, where component inspection stays and the Layers tree shows component rows only                                                                                                                                                                                                                                                                                                                  |
| `viewer-design/canvas/stage/component-set`  | A variant set on the Browse tab; saved states choose a variant, show the set on Inspect, and select the Toolbar's Actions on Inspect; on the Browse tab, a selection made in Inspect stays, which the canvas does not draw                                                                                                                                                                                                       |
| `viewer-design/canvas/outcomes/added`       | Details, an added screen, on the Browse tab; saved states show Changes, Details on Inspect with nothing selected and no phone sheet (`inspect`), the same state with the Inspect sheet open (`inspect-sheet`), and its instances selected                                                                                                                                                                                        |
| `viewer-design/canvas/browse/link`          | Welcome on the Browse tab with the pointer on a link: no outline, and a click follows the link                                                                                                                                                                                                                                                                                                                                   |
| `viewer-design/canvas/browse/highlight`     | Highlight components on in the Browse tab: the masks and the labels draw, and the links still follow                                                                                                                                                                                                                                                                                                                             |
| `viewer-design/canvas/browse/variant`       | The Toolbar's variant set on the Browse tab, with Default chosen in Variants                                                                                                                                                                                                                                                                                                                                                     |
| `viewer-design/canvas/browse/page`          | An unchanged page, which has no Inspect tab, so its panel shows the Browse tab alone                                                                                                                                                                                                                                                                                                                                             |
| `viewer-design/canvas/browse/selection`     | Welcome on the Browse tab while a selection made in Inspect stays, which the canvas does not draw                                                                                                                                                                                                                                                                                                                                |
| `viewer-design/canvas/layers/default`       | Inspect with nothing selected and the Layers tree at its default depth; saved states close the phone sheet (`closed`), turn Highlight components on (`highlight`), select a nested Action at the highlight's nested depth with the phone sheet open or closed (`highlight-nested`, `highlight-nested-closed`), and show element details loading with nothing or the View details Action selected (`loading`, `loading-selected`) |
| `viewer-design/canvas/layers/element`       | An element selected, with its path and its own row open in the Layers tree; a saved state shows a row hover and its canvas outline (`hover`)                                                                                                                                                                                                                                                                                     |
| `viewer-design/canvas/layers/slot`          | Slot content selected: the chip and the pill name the Toolbar, and the slot row names Welcome as the writer                                                                                                                                                                                                                                                                                                                      |
| `viewer-design/canvas/layers/components`    | A frame without element details, with component rows only, nested as the usage ranges nest on the page                                                                                                                                                                                                                                                                                                                           |
| `viewer-design/canvas/layers/sheet`         | Inspect split at a dragged separator; on a phone, the Inspect sheet holds the tree above the details, with no separator                                                                                                                                                                                                                                                                                                          |

Decision of the element inspection orchestrator on 2026-12-04: the
[pending state](./mokly-viewer-layers.md#head) of element details is two saved
states of the default Layers screen, because the Layers folder already holds
five screens, the most that a
[Canvas folder](./mokly-shell-canvas-inventory.md#inventory) holds, and the
default screen holds the other states of Inspect on Welcome. Decision of the
element inspection orchestrator on 2026-12-04: `highlight-nested-closed` shows
the nested Action under the highlight with the phone's sheet closed, because
the product reaches a closed sheet at every phone height.

The [comparison pane designs](./mokly-comparison-pane-designs.md) list the
artboards of the Changes tab.

## Related Docs

- [Component inspector design](./mokly-component-inspector-design.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Comparison pane design references](./mokly-comparison-pane-designs.md)
- [Artifact paths](./mokly-artifact-paths.md)
