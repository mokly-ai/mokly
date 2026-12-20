# Canvas Design Inventory

This page is part of the [shell design inventory](./mokly-shell-design-inventory.md).
It lists the `viewer-design/canvas` family, which depicts the Canvas viewer: the
[canvas stage](./mokly-shell-canvas-stage.md), the floating panels, the
[right panel's](./mokly-component-inspector-design.md#right-panel) Browse,
Inspect, and Changes tabs, the [Layers tree](./mokly-viewer-layers.md), and
the [compact layout](./mokly-shell-device-chrome.md#compact-layout). This page
lists nine of the family's sixteen folders: the `Canvas viewer` folder and its
Canvas stage, Browse, Browse and Inspect, Layers, Element selection, Changes,
Change outcomes, and Use cases folders. The
[presence inventory](./mokly-shell-canvas-inventory-presence.md) lists the
Presence folder. The
[loading, search and evidence inventory](./mokly-shell-canvas-inventory-states.md)
lists the Loading and recovery, Search, and Comparison evidence folders, and it
holds the rules of the use case and the removed entries. The
[component design inventory](./mokly-component-design-inventory.md) lists the
Component explorer, Props and controls, and Storybook stories folders. The
family rules below apply to every entry of the four pages.

## Inventory

The screens are the `viewer-design/canvas` entries of the
[design mockups](./repository-layout.md#mockup-catalogues), rendered as each
entry's path-derived `index.<viewport>.html` views under the
[artifact path contract](./mokly-artifact-paths.md). The Entry column names
each entry by its complete path under the [path contract](./mokly-paths.md).
The Folder column is the resolved title of the entry's folder: the
`Canvas viewer` folder below the `Design` folder, or one of its child folders.
The Tab column names the tab that the right panel shows, which the dock of the
mobile render names too. None means that no right panel shows. The Phone
sheet column names the sheet that the mobile render opens: the catalogue
sheet, the panel sheet at its Browse, Inspect, or Changes tab, or the tag
picker's sheet. None means that no sheet opens. A panel sheet opens at its
compact height unless the column says expanded.

| Entry                                                                | Folder                       | State                                                                  | Tab     | Phone sheet       |
| -------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------- | ------- | ----------------- |
| `viewer-design/canvas/overview`                                      | Canvas viewer                | Welcome as four frames, nothing selected                               | Browse  | None              |
| `viewer-design/canvas/stage/zoomed`                                  | Canvas stage                 | Welcome at 100%, panned onto Desktop · Light                           | Browse  | None              |
| `viewer-design/canvas/stage/component-set`                           | Canvas stage                 | The Action opened as its variant set                                   | Browse  | None              |
| `viewer-design/canvas/stage/component-set/inspect`                   | Canvas stage (variant)       | The Action's set with nothing selected: Props asks for a variant       | Inspect | Inspect           |
| `viewer-design/canvas/stage/component-set/default`                   | Canvas stage (variant)       | Default chosen in Variants: its Light frame selected                   | Browse  | Browse            |
| `viewer-design/canvas/stage/component-set/disabled`                  | Canvas stage (variant)       | Disabled chosen in Variants: its Light frame selected                  | Browse  | Browse            |
| `viewer-design/canvas/stage/component-set/disabled-inspect`          | Canvas stage (variant)       | Disabled's frame selected: Props edits the Disabled variant            | Inspect | Inspect           |
| `viewer-design/canvas/stage/component-set/toolbar`                   | Canvas stage (variant)       | The Toolbar's variant set, with Highlight components available         | Browse  | None              |
| `viewer-design/canvas/stage/component-set/toolbar-inspect`           | Canvas stage (variant)       | The Toolbar's set: the Layers tree open down to its two Actions        | Inspect | Inspect           |
| `viewer-design/canvas/stage/component-set/toolbar-primary`           | Canvas stage (variant)       | The Toolbar's first Action selected on Toolbar · Light                 | Inspect | None              |
| `viewer-design/canvas/stage/component-set/toolbar-secondary`         | Canvas stage (variant)       | The Toolbar's second Action selected on Toolbar · Light                | Inspect | None              |
| `viewer-design/canvas/stage/component-set/toolbar-browse`            | Canvas stage (variant)       | The Toolbar's first Action stays selected, and no selection draws      | Browse  | Browse            |
| `viewer-design/canvas/stage/component-set/toolbar-secondary-browse`  | Canvas stage (variant)       | The Toolbar's second Action stays selected, and no selection draws     | Browse  | Browse            |
| `viewer-design/canvas/stage/document`                                | Canvas stage                 | Payment terms as one reading frame                                     | Browse  | None              |
| `viewer-design/canvas/stage/document/light-only`                     | Canvas stage (variant)       | Payment terms without a dark page: Light only under Dark               | Browse  | None              |
| `viewer-design/canvas/stage/document/loading`                        | Canvas stage (variant)       | Payment terms while its detail loads: the head waits                   | Browse  | Browse            |
| `viewer-design/canvas/stage/document/failed`                         | Canvas stage (variant)       | Payment terms' detail failed, with Try again                           | Browse  | Browse            |
| `viewer-design/canvas/stage/catalogue`                               | Canvas stage                 | The catalogue in the Changes filter, naming its base                   | Browse  | Catalogue         |
| `viewer-design/canvas/stage/home`                                    | Canvas stage                 | Home guidance on the canvas, no right panel                            | None    | Catalogue         |
| `viewer-design/canvas/browse/link`                                   | Browse                       | Welcome with the pointer on a link: no outline, and the link follows   | Browse  | None              |
| `viewer-design/canvas/browse/highlight`                              | Browse                       | Highlight components at 100%: masks and labels draw, links follow      | Browse  | None              |
| `viewer-design/canvas/browse/variant`                                | Browse                       | The Toolbar's set with Default chosen in Variants                      | Browse  | Browse            |
| `viewer-design/canvas/browse/page`                                   | Browse                       | The Getting started page, whose panel has the Browse tab alone         | Browse  | Browse            |
| `viewer-design/canvas/browse/selection`                              | Browse                       | Welcome's View details Action stays selected, and no outline draws     | Browse  | None              |
| `viewer-design/canvas/inspect/unchanged`                             | Browse and Inspect           | Light-only Profile: the Browse and Inspect tabs, no Changes tab        | Browse  | Browse            |
| `viewer-design/canvas/inspect/selection`                             | Browse and Inspect           | Welcome's View details Action selected on Mobile · Light               | Inspect | None              |
| `viewer-design/canvas/inspect/selection/toolbar`                     | Browse and Inspect (variant) | Welcome's Toolbar selected, padded on four sides                       | Inspect | None              |
| `viewer-design/canvas/inspect/selection/primary`                     | Browse and Inspect (variant) | The Toolbar's first Action selected                                    | Inspect | None              |
| `viewer-design/canvas/inspect/selection/secondary`                   | Browse and Inspect (variant) | The Toolbar's second Action selected                                   | Inspect | None              |
| `viewer-design/canvas/inspect/sections`                              | Browse and Inspect           | Usage unfolded below the selected View details Action                  | Inspect | Inspect           |
| `viewer-design/canvas/inspect/props`                                 | Browse and Inspect           | Props unfolded with Welcome's one prop, below the Layers tree          | Inspect | Inspect           |
| `viewer-design/canvas/inspect/frames`                                | Browse and Inspect           | Frames filter with Dark off and the highlight on                       | Browse  | None              |
| `viewer-design/canvas/layers/default`                                | Layers                       | Nothing selected: the Layers tree at its default depth                 | Inspect | Inspect, expanded |
| `viewer-design/canvas/layers/default/closed`                         | Layers (variant)             | Nothing selected, with the phone's Inspect sheet closed                | Inspect | None              |
| `viewer-design/canvas/layers/default/highlight`                      | Layers (variant)             | Highlight components on, and nothing selected                          | Inspect | Inspect           |
| `viewer-design/canvas/layers/default/highlight-nested`               | Layers (variant)             | The Toolbar's first Action selected at the highlight's nested depth    | Inspect | Inspect           |
| `viewer-design/canvas/layers/default/highlight-nested-closed`        | Layers (variant)             | The same nested Action, with the phone's Inspect sheet closed          | Inspect | None              |
| `viewer-design/canvas/layers/default/loading`                        | Layers (variant)             | Nothing selected while element details load: component rows alone      | Inspect | Inspect           |
| `viewer-design/canvas/layers/default/loading-selected`               | Layers (variant)             | The View details Action selected while element details load            | Inspect | Inspect           |
| `viewer-design/canvas/layers/element`                                | Layers                       | The View details Action's link selected, its path open in the tree     | Inspect | None              |
| `viewer-design/canvas/layers/element/hover`                          | Layers (variant)             | The navigation's row under the pointer, its outline on the canvas      | Inspect | Inspect           |
| `viewer-design/canvas/layers/slot`                                   | Layers                       | Welcome's paragraph in the Toolbar's slot: `children · from Welcome`   | Inspect | None              |
| `viewer-design/canvas/layers/components`                             | Layers                       | No element details: component rows alone, as the usage ranges nest     | Inspect | Inspect           |
| `viewer-design/canvas/layers/sheet`                                  | Layers                       | The Toolbar's second Action selected, and the separator dragged down   | Inspect | Inspect           |
| `viewer-design/canvas/elements/selected`                             | Element selection            | The first Action's button selected in Welcome's Toolbar                | Inspect | None              |
| `viewer-design/canvas/elements/hover`                                | Element selection            | The first Action selected, and its button outlined for the next click  | Inspect | Inspect           |
| `viewer-design/canvas/elements/hover/nested`                         | Element selection (variant)  | The Toolbar selected, and its first Action outlined for the next click | Inspect | Inspect           |
| `viewer-design/canvas/elements/outside`                              | Element selection            | Welcome's heading, selected by a first click                           | Inspect | None              |
| `viewer-design/canvas/elements/outside/invoice`                      | Element selection (variant)  | Invoice's pay button, in a screen without components                   | Inspect | None              |
| `viewer-design/canvas/elements/path`                                 | Element selection            | The Toolbar's top element, selected from its row in the Layers tree    | Inspect | Inspect           |
| `viewer-design/canvas/elements/path/actions`                         | Element selection (variant)  | One step down: the Toolbar's row of Actions                            | Inspect | Inspect           |
| `viewer-design/canvas/elements/unavailable`                          | Element selection            | No element details; the Toolbar stays selected                         | Inspect | Inspect           |
| `viewer-design/canvas/changes/current`                               | Changes                      | Welcome's Changes tab in Current                                       | Changes | Changes           |
| `viewer-design/canvas/changes/side-by-side`                          | Changes                      | Side by side on Desktop · Light                                        | Changes | None              |
| `viewer-design/canvas/changes/overlay`                               | Changes                      | Overlay on every frame                                                 | Changes | None              |
| `viewer-design/canvas/changes/difference`                            | Changes                      | Difference on every frame                                              | Changes | None              |
| `viewer-design/canvas/changes/swipe`                                 | Changes                      | Swipe's divider on every frame                                         | Changes | None              |
| `viewer-design/canvas/outcomes/added`                                | Change outcomes              | Added Details, with the Browse, Inspect, and Changes tabs              | Browse  | None              |
| `viewer-design/canvas/outcomes/added/changes`                        | Change outcomes (variant)    | Added Details' Changes tab, with Current alone                         | Changes | Changes           |
| `viewer-design/canvas/outcomes/added/inspect`                        | Change outcomes (variant)    | Details with nothing selected, with the phone's Inspect sheet closed   | Inspect | None              |
| `viewer-design/canvas/outcomes/added/inspect-sheet`                  | Change outcomes (variant)    | The same state with the phone's Inspect sheet open                     | Inspect | Inspect           |
| `viewer-design/canvas/outcomes/added/welcome`                        | Change outcomes (variant)    | Details' own Action selected from its Layers tree                      | Inspect | None              |
| `viewer-design/canvas/outcomes/added/toolbar`                        | Change outcomes (variant)    | Details' Toolbar selected                                              | Inspect | None              |
| `viewer-design/canvas/outcomes/added/primary`                        | Change outcomes (variant)    | The first Action of Details' Toolbar selected                          | Inspect | None              |
| `viewer-design/canvas/outcomes/added/secondary`                      | Change outcomes (variant)    | The second Action of Details' Toolbar selected                         | Inspect | None              |
| `viewer-design/canvas/outcomes/moved`                                | Change outcomes              | Invoice · Moved in Overlay on its Light frames                         | Changes | None              |
| `viewer-design/canvas/outcomes/moved/inspect`                        | Change outcomes (variant)    | Invoice's head, with its Moved from row                                | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed`                              | Change outcomes              | Removed Farewell's previous version, on its Changes tab                | Changes | None              |
| `viewer-design/canvas/outcomes/removed/inspect`                      | Change outcomes (variant)    | Farewell's head, which keeps the base commit's record                  | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed/long`                         | Change outcomes (variant)    | The Survey, a long screen, scrolls inside each frame                   | Changes | None              |
| `viewer-design/canvas/outcomes/removed/loading`                      | Change outcomes (variant)    | Invite's previous version loads: no section, no zoom pill              | Changes | None              |
| `viewer-design/canvas/outcomes/removed/unavailable`                  | Change outcomes (variant)    | Archive's previous version failed, with Try again                      | Changes | None              |
| `viewer-design/canvas/outcomes/removed/no-view`                      | Change outcomes (variant)    | Timeline: a note in place of its Mobile frame                          | Browse  | None              |
| `viewer-design/canvas/outcomes/removed/inspect-loading`              | Change outcomes (variant)    | Farewell's head while its previous version loads                       | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed/inspect-unavailable`          | Change outcomes (variant)    | Farewell's head after its previous version failed                      | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed-document`                     | Change outcomes              | The removed Getting started page as one reading frame                  | Changes | None              |
| `viewer-design/canvas/outcomes/removed-document/long`                | Change outcomes (variant)    | The Field guide, a long page, scrolls inside its frame                 | Changes | None              |
| `viewer-design/canvas/outcomes/removed-document/loading`             | Change outcomes (variant)    | Printing tips' previous version loads                                  | Changes | None              |
| `viewer-design/canvas/outcomes/removed-document/unavailable`         | Change outcomes (variant)    | Style notes' previous version failed, with Try again                   | Changes | None              |
| `viewer-design/canvas/outcomes/removed-document/light-only`          | Change outcomes (variant)    | Payment terms: a light-only previous version                           | Browse  | None              |
| `viewer-design/canvas/outcomes/removed-document/inspect-loading`     | Change outcomes (variant)    | Payment terms' head waits for its detail; its frame shows              | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed-document/inspect-unavailable` | Change outcomes (variant)    | Payment terms' detail failed: the head offers Try again                | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed-variant`                      | Change outcomes              | Welcome's removed Save failed as four frames                           | Changes | Changes           |
| `viewer-design/canvas/outcomes/removed-variant/inspect`              | Change outcomes (variant)    | Save failed in Variants, after Welcome's current variants              | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed-variant/inspect-loading`      | Change outcomes (variant)    | Save failed in Variants while its previous version loads               | Browse  | Browse            |
| `viewer-design/canvas/outcomes/removed-variant/inspect-unavailable`  | Change outcomes (variant)    | Save failed in Variants after its previous version failed              | Browse  | Browse            |
| `viewer-design/canvas/flows/tour`                                    | Use cases                    | The Example tour: one Desktop · Light frame for each step              | Browse  | None              |
| `viewer-design/canvas/flows/tour/changes`                            | Use cases (variant)          | The tour's Changes tab: changed steps, no compare mode                 | Changes | Changes           |
| `viewer-design/canvas/flows/tour/mobile`                             | Use cases (variant)          | The Frames filter chooses Mobile                                       | Browse  | Browse            |
| `viewer-design/canvas/flows/tour/dark`                               | Use cases (variant)          | The Frames filter chooses Dark                                         | Browse  | None              |
| `viewer-design/canvas/flows/tour/second-step`                        | Use cases (variant)          | The phone's frame picker on step 2, Details                            | Browse  | None              |
| `viewer-design/canvas/flows/tour/loading`                            | Use cases (variant)          | The tour while its details load: the head waits                        | Browse  | Browse            |
| `viewer-design/canvas/flows/tour/failed`                             | Use cases (variant)          | The tour's details failed, with Try again                              | Browse  | Browse            |

The entries marked as variants stay under their parent screen in authored
order rather than becoming folder members. The family holds 60 screens and 110
saved variants. `viewer-design/canvas/overview` is the family's canonical screen,
and each folder holds at most five screens.

## Family Rules

- Every Canvas screen and variant renders in both schemes and in both
  viewports. The outer viewer shows the two renders of an entry under the
  [preview scheme rules](./mokly-shell-device-chrome.md#color-scheme). In both
  renders, each frame on the canvas shows its own scheme's view. A Markdown
  document's reading frame, such as the one of `viewer-design/canvas/stage/document`,
  follows the rendered appearance. A page's reading frame keeps the page's own
  light document in both renders. A document without a dark render keeps its
  light version in both renders, as in
  `viewer-design/canvas/stage/document/light-only` and
  `viewer-design/canvas/outcomes/removed-document/light-only`.
- Every Canvas artboard draws the top bar with its one Appearance selector,
  which names the scheme that its file was rendered for. The exception is the
  three startup states of `viewer-design/canvas/loading/catalogue`. The shell draws
  no chrome before the catalogue arrives, so they draw one status line in
  place of the whole viewer, in the reader's appearance.
- A desktop render draws the floating catalogue and the right panel of a
  selected entry, and turns compact below the shell's breakpoint. It draws
  the zoom pill only while the canvas holds a section, under the
  [canvas stage](./mokly-shell-canvas-stage.md#canvas). A mobile render draws
  the compact layout at every width: the entry bar of a selected entry, with
  the frame picker that the
  [compact layout](./mokly-shell-device-chrome.md#compact-layout) gives it,
  the dock, and only the sheet that the Phone sheet column names. The dock
  holds Fit only while the canvas holds a section.
- While the selected entry's detail loads, or after it failed, the Browse
  tab's head waits for it as the
  [inspector design](./mokly-component-inspector-design.md#browse) says. A
  mobile render of such a state on the Browse tab opens the Browse sheet.
- Each Canvas screen browses the
  [depicted catalogue](./mokly-shell-design-catalogue.md#canvas-states) on the
  canonical branch or on one of the Canvas branches that the depicted
  catalogue names. Its links stay inside the family, under the
  [Canvas transitions](./mokly-shell-design-catalogue.md#transitions).
- The Canvas screens draw the
  [Canvas viewer parts](./mokly-design-component-library-canvas.md) and the
  shipped parts of the [design library](./mokly-design-component-library.md),
  in the Canvas palette of `@mokly/ui`.
- An artboard links to a Canvas state wherever a depicted control opens that
  state. Catalogue navigation reaches every entry, and it alone reaches a
  state that no depicted control opens, such as the one state of a branch of
  its own. A state that only a runtime transition reaches takes a link only
  from its failure state's retry, under the
  [loading-state retries](./mokly-shell-design-inventory.md#loading-state-retries).
- A catalogue row opens the link of its destination's tab strip for the
  current tab. Where the strip has no link for that tab, the row opens the
  destination, or on Inspect the strip's Browse link where one exists. The
  row of the selected entry opens the artboard that draws it.

## Inspect States And Sheets

- `viewer-design/canvas/layers/default` shows Welcome on Inspect with nothing
  selected. It has six saved states:
  - `closed` shows the same Inspect with no phone sheet. Its dock opens
    `viewer-design/canvas/layers/default`.
  - `highlight` shows Inspect with Highlight components on and nothing
    selected. The Action · primary row of its Layers tree opens
    `highlight-nested`.
  - `highlight-nested` shows the Toolbar's first Action selected at the
    highlight's nested depth: the masks draw the Toolbar's two Actions, and
    the rest of the page dims. The labels stand where the
    [label rule](./mokly-component-workspace-design.md#frames-filter-and-highlighting)
    puts them. On Mobile · Light, the selection's name tag stands in the place
    of the first Action's label, and the size tag keeps its place below that
    Action. On both phone frames, the label of the second Action stands below
    its box.
  - `highlight-nested-closed` shows the same selection with no phone sheet,
    so a phone shows the name tag, the size tag, the label below the second
    Action, and the selection pill above the dock. Its pill and its dock open
    `highlight-nested`.
  - `loading` shows Inspect right after it opens, while each frame loads its
    element details. The Layers head and the Selection section show the
    loading line, and the tree lists the component rows alone, closed.
  - `loading-selected` shows the View details Action selected on
    Mobile · Light while element details load. The Action · details row of
    `loading` opens it.
- A phone opens the Inspect sheet on `highlight` and `highlight-nested`. The
  Browse tab of the three highlighted states opens
  `viewer-design/canvas/browse/highlight`, whose Inspect tab opens
  `viewer-design/canvas/layers/default/highlight`.
- `viewer-design/canvas/outcomes/added` shows Details on the Browse tab. Its Inspect
  tab, and that of `viewer-design/canvas/outcomes/added/changes`, open
  `viewer-design/canvas/outcomes/added/inspect`: Details on Inspect with nothing
  selected and no phone sheet. The dock of that state opens
  `viewer-design/canvas/outcomes/added/inspect-sheet`, the same state with the
  Inspect sheet open.
- Close panel of `viewer-design/canvas/inspect/props` and of
  `viewer-design/canvas/layers/default` opens `viewer-design/canvas/layers/default/closed`,
  and that of `viewer-design/canvas/layers/default/highlight-nested` opens
  `viewer-design/canvas/layers/default/highlight-nested-closed`. Close panel of
  `viewer-design/canvas/props/read-only/no-props` and of
  `viewer-design/canvas/outcomes/added/inspect-sheet` opens
  `viewer-design/canvas/outcomes/added/inspect`.

## Related Docs

- [Shell design inventory](./mokly-shell-design-inventory.md)
- [Canvas loading, search and evidence inventory](./mokly-shell-canvas-inventory-states.md)
- [Canvas presence inventory](./mokly-shell-canvas-inventory-presence.md)
- [Component design inventory](./mokly-component-design-inventory.md)
- [Depicted design catalogue](./mokly-shell-design-catalogue.md)
- [Shell design contract](./mokly-shell-design.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Removed content previews](./mokly-removed-previews.md)
- [Design mockup links](./mokly-design-links.md)
