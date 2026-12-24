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
references. The mockups' tabs, toggles and sheets need no script, so they work in sandboxed Browse frames and directly from disk. Each
artboard declares its panel tab, the icon tab of its selection, and the
section that the panel opens scrolled to.

## Artboards

The `app/viewer/**` family depicts the right panel in both viewports. Each
entry's files derive from its path under the
[artifact path contract](./mokly-artifact-paths.md):

| Entry                             | State                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/viewer/inspect/unchanged`    | An unmodified, light-only screen on the Browse tab, with no Changes section                                                                                                                                                                                                                                                                                                                                                      |
| `app/viewer/inspect/selection`    | An instance selected on Mobile · Light, with its row marked in the Layers tree; saved states select the Toolbar and its Actions, and show the same instance on the Props tab, with the form of its props (`props`)                                                                                                                                                                                                               |
| `app/viewer/inspect/sections`     | Selection with its tab strip in all the height below the Layers tree                                                                                                                                                                                                                                                                                                                                                             |
| `app/viewer/inspect/props`        | A frame of Welcome selected from its row in the Layers tree, with the page's own controls on the Props tab; a saved state shows the same frame on Detail (`detail`)                                                                                                                                                                                                                                                              |
| `app/viewer/inspect/frames`       | The Frames filter of the Browse tab with Dark off and Highlight components on                                                                                                                                                                                                                                                                                                                                                    |
| `app/viewer/elements/selected`    | The first Action's button selected by a click inside that selected Action, with its path open in the Layers tree                                                                                                                                                                                                                                                                                                                 |
| `app/viewer/elements/hover`       | The hover outline of the element that the next click selects; a saved state outlines a nested Action                                                                                                                                                                                                                                                                                                                             |
| `app/viewer/elements/outside`     | An element outside every component; a saved state selects Invoice's pay button                                                                                                                                                                                                                                                                                                                                                   |
| `app/viewer/elements/path`        | The Toolbar's top element selected from its Layers row; a saved state selects the row one step down                                                                                                                                                                                                                                                                                                                              |
| `app/viewer/elements/unavailable` | A frame without element details, where component inspection stays and the Layers tree shows component rows only                                                                                                                                                                                                                                                                                                                  |
| `app/viewer/stage/component-set`  | A variant set on the Browse tab; saved states choose a variant, show the set on Inspect, and select the Toolbar's Actions on Inspect; on the Browse tab, a selection made in Inspect stays, which the canvas does not draw                                                                                                                                                                                                       |
| `app/viewer/outcomes/added`       | Details, an added screen, on the Browse tab; saved states show Details on Inspect with nothing selected and no phone sheet (`inspect`), the same state with the Inspect sheet open (`inspect-sheet`), and its instances selected                                                                                                                                                                                                 |
| `app/viewer/browse/link`          | Welcome on the Browse tab with the pointer on a link: no outline, and a click follows the link                                                                                                                                                                                                                                                                                                                                   |
| `app/viewer/browse/highlight`     | Highlight components on in the Browse tab: the masks and the labels draw, and the links still follow                                                                                                                                                                                                                                                                                                                             |
| `app/viewer/browse/variant`       | The Toolbar's variant set on the Browse tab, with Default chosen in Variants                                                                                                                                                                                                                                                                                                                                                     |
| `app/viewer/browse/page`          | An unchanged page, which has no Inspect tab, so its panel shows the Browse tab alone                                                                                                                                                                                                                                                                                                                                             |
| `app/viewer/browse/selection`     | Welcome on the Browse tab while a selection made in Inspect stays, which the canvas does not draw                                                                                                                                                                                                                                                                                                                                |
| `app/viewer/layers/default`       | Inspect with nothing selected and the Layers tree at its default depth; saved states close the phone sheet (`closed`), turn Highlight components on (`highlight`), select a nested Action at the highlight's nested depth with the phone sheet open or closed (`highlight-nested`, `highlight-nested-closed`), and show element details loading with nothing or the View details Action selected (`loading`, `loading-selected`) |
| `app/viewer/layers/element`       | An element selected, with its path and its own row open in the Layers tree; a saved state shows a row hover and its canvas outline (`hover`)                                                                                                                                                                                                                                                                                     |
| `app/viewer/layers/slot`          | Slot content selected: the chip and the pill name the Toolbar, and the slot row names Welcome as the writer                                                                                                                                                                                                                                                                                                                      |
| `app/viewer/layers/components`    | A frame without element details, with component rows only, nested as the usage ranges nest on the page                                                                                                                                                                                                                                                                                                                           |
| `app/viewer/layers/sheet`         | Inspect split at a dragged separator; on a phone, the Inspect sheet holds the tree above the details, with no separator                                                                                                                                                                                                                                                                                                          |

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
artboards of the Changes section.

## Related Docs

- [Component inspector design](./mokly-component-inspector-design.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Comparison pane design references](./mokly-comparison-pane-designs.md)
- [Artifact paths](./mokly-artifact-paths.md)
