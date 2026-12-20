# Component Design Inventory

This continues the [component explorer design](./mokly-component-design.md).
It lists the Component explorer, Props and controls, and Storybook stories
folders of the [Canvas design inventory](./mokly-shell-canvas-inventory.md).
The columns of the
[Canvas inventory](./mokly-shell-canvas-inventory.md#inventory) and its
[family rules](./mokly-shell-canvas-inventory.md#family-rules) apply to every
entry here.

## Owning Catalogue

The artboards are the entries under `viewer-design/canvas/components/`,
`viewer-design/canvas/props/`, and `viewer-design/canvas/stories/` of the
[design mockups](./repository-layout.md#mockup-catalogues). Mokly renders each
artboard as its path-derived `index.<viewport>.html` views under the
[artifact path contract](./mokly-artifact-paths.md). The Component explorer
and Props and controls folders each hold five screens, and the Storybook
stories folder holds two. Saved variants stay under their screens in authored
order.

| Entry                                                           | Folder                       | State                                                                    | Tab     | Phone sheet       |
| --------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------ | ------- | ----------------- |
| `viewer-design/canvas/components/compare`                       | Component explorer           | The changed Default in Overlay on every frame of its variant set         | Changes | None              |
| `viewer-design/canvas/components/compare/current`               | Component explorer (variant) | Default's Changes tab in Current                                         | Changes | Changes           |
| `viewer-design/canvas/components/compare/side-by-side`          | Component explorer (variant) | Default · Light's two versions side by side, a chip for each frame       | Changes | None              |
| `viewer-design/canvas/components/compare/difference`            | Component explorer (variant) | Difference on every frame of the set                                     | Changes | None              |
| `viewer-design/canvas/components/compare/props`                 | Component explorer (variant) | Inspect while Overlay stays chosen: current frames, editable Props       | Inspect | Inspect           |
| `viewer-design/canvas/components/usage`                         | Component explorer           | Default in Current: Used by and the affected screens                     | Inspect | Inspect           |
| `viewer-design/canvas/components/usage/loading`                 | Component explorer (variant) | The family file loads: the stage, Props and Usage wait                   | Inspect | Inspect           |
| `viewer-design/canvas/components/usage/failed`                  | Component explorer (variant) | The family file failed: the stage, Props and Usage say so                | Inspect | Inspect           |
| `viewer-design/canvas/components/usage/browse`                  | Component explorer (variant) | Default's frame selected: Variants checks it, with the changed marks     | Browse  | Browse            |
| `viewer-design/canvas/components/affected`                      | Component explorer           | Unmodified Welcome, which the Action affects, in Side by side            | Changes | None              |
| `viewer-design/canvas/components/affected/details`              | Component explorer (variant) | The same for Details                                                     | Changes | None              |
| `viewer-design/canvas/components/affected/direct`               | Component explorer (variant) | Welcome's own prop change beside the Action, with paired props           | Changes | Changes           |
| `viewer-design/canvas/components/inspection`                    | Component explorer           | Details while the usage of its view is pending                           | Inspect | Inspect, expanded |
| `viewer-design/canvas/components/inspection/unavailable`        | Component explorer (variant) | Details without inspection metadata                                      | Inspect | Inspect, expanded |
| `viewer-design/canvas/components/inspection/browse`             | Component explorer (variant) | Details while its usage is pending: Highlight components waits           | Browse  | Browse, expanded  |
| `viewer-design/canvas/components/inspection/unavailable-browse` | Component explorer (variant) | Details without inspection metadata: Highlight components is unavailable | Browse  | Browse, expanded  |
| `viewer-design/canvas/components/removed`                       | Component explorer           | The removed Compact on its parent's set, with no current version         | Inspect | None              |
| `viewer-design/canvas/components/removed/browse`                | Component explorer (variant) | Compact's frame selected: Variants checks `Compact · Removed`            | Browse  | Browse            |
| `viewer-design/canvas/components/removed/changes`               | Component explorer (variant) | Compact's version before beside its missing current version              | Changes | None              |
| `viewer-design/canvas/components/removed/consumer`              | Component explorer (variant) | Farewell, a removed former consumer, in its Removed state                | Browse  | None              |
| `viewer-design/canvas/components/removed/consumer-changes`      | Component explorer (variant) | Farewell's Changes tab, the first of the branch's two changes            | Changes | Changes           |
| `viewer-design/canvas/props/editing`                            | Props and controls           | Default chosen: Props edits each control type, Reset off                 | Inspect | Inspect           |
| `viewer-design/canvas/props/editing/edited`                     | Props and controls (variant) | Label, Corner radius and Emphasis edited on both Default frames          | Inspect | Inspect           |
| `viewer-design/canvas/props/editing/unset`                      | Props and controls (variant) | The optional Hint unset, which differs from an empty hint                | Inspect | Inspect           |
| `viewer-design/canvas/props/editing/reset`                      | Props and controls (variant) | Default's saved props restored, Reset off again                          | Inspect | Inspect           |
| `viewer-design/canvas/props/states`                             | Props and controls           | `Updating preview`: each frame keeps its last valid preview              | Inspect | Inspect           |
| `viewer-design/canvas/props/states/invalid`                     | Props and controls (variant) | Corner radius 40 rejected, with its field error                          | Inspect | Inspect           |
| `viewer-design/canvas/props/states/invalid-together`            | Props and controls (variant) | Values not valid together: no field marked, Reset the one way back       | Inspect | Inspect           |
| `viewer-design/canvas/props/states/error`                       | Props and controls (variant) | The first render failed: the edits stay, with Try again                  | Inspect | Inspect           |
| `viewer-design/canvas/props/states/later-edit`                  | Props and controls (variant) | A later edit failed: the frames keep the edit that rendered              | Inspect | Inspect           |
| `viewer-design/canvas/props/states/later-pending`               | Props and controls (variant) | Try again of the later edit: `Updating preview` on the earlier edit      | Inspect | Inspect           |
| `viewer-design/canvas/props/states/expired`                     | Props and controls (variant) | The temporary preview expired: the edits stay, with Update preview       | Inspect | Inspect           |
| `viewer-design/canvas/props/preparing`                          | Props and controls           | Read-only fields under `Preparing to edit props…`                        | Inspect | Inspect           |
| `viewer-design/canvas/props/preparing/failed`                   | Props and controls (variant) | `Editing could not start.`, with Try again                               | Inspect | Inspect           |
| `viewer-design/canvas/props/read-only`                          | Props and controls           | A static build: Default's saved props read-only                          | Inspect | Inspect           |
| `viewer-design/canvas/props/read-only/disabled`                 | Props and controls (variant) | A static build with Disabled chosen, read-only                           | Inspect | Inspect           |
| `viewer-design/canvas/props/read-only/browse`                   | Props and controls (variant) | A static build: Default's frame selected, and Variants checks it         | Browse  | Browse            |
| `viewer-design/canvas/props/read-only/disabled-browse`          | Props and controls (variant) | A static build with Disabled chosen in Variants                          | Browse  | Browse            |
| `viewer-design/canvas/props/read-only/no-props`                 | Props and controls (variant) | Details, a screen without props, with Props unfolded                     | Inspect | Inspect           |
| `viewer-design/canvas/props/loading`                            | Props and controls           | `Loading props…` and no fields while the route's details load            | Inspect | Inspect           |
| `viewer-design/canvas/props/loading/failed`                     | Props and controls (variant) | The route's details failed: the stage, Props and Usage say so            | Inspect | Inspect           |
| `viewer-design/canvas/stories/failed`                           | Storybook stories            | The failed Expanded story, with the error document in its frames         | Browse  | Browse            |
| `viewer-design/canvas/stories/failed/inspect`                   | Storybook stories (variant)  | Expanded's Light frame selected: Props edits the story's args            | Inspect | Inspect           |
| `viewer-design/canvas/stories/failed/changes`                   | Storybook stories (variant)  | Side by side: Expanded's last render beside the error document           | Changes | None              |
| `viewer-design/canvas/stories/storybook`                        | Storybook stories            | The Menu's own page from All: Story and Storybook rows in Details        | Browse  | Browse            |
| `viewer-design/canvas/stories/storybook/changes-filter`         | Storybook stories (variant)  | The Menu's own page with the Changes filter active                       | Browse  | Browse            |
| `viewer-design/canvas/stories/storybook/added`                  | Storybook stories (variant)  | The added Disabled from Changes: a Story row and no Storybook row        | Browse  | Browse            |

## Component Explorer

- The compare, usage and affected states depict the Action branch of the
  [depicted catalogue](./mokly-shell-design-catalogue.md#depicted-branches).
  `viewer-design/canvas/components/affected/direct` depicts the direct-change branch,
  and `viewer-design/canvas/components/removed` and its variants depict the removal
  branch. Screen inspection depicts Details on the canonical branch.
- A saved variant opens its parent's variant set with its Light frame
  selected. A changed component compares on its variant set row by row, and a
  row that does not compare keeps its current frames. On the Action branch
  every row changed, so every frame of the set compares, its own example's
  frames included. Each compared frame holds both versions of its view at one
  size, the larger width and the larger height of the two. On the Action
  branch, no version before is larger than its current version, so each frame
  keeps the size of its current version. In Side by side, a chip names each
  frame of a compared row as the frame's label does, the own example's frames
  first.
- The changed Default's compare modes link Current to
  `viewer-design/canvas/components/compare/current`, Side by side to
  `viewer-design/canvas/components/compare/side-by-side`, Overlay to
  `viewer-design/canvas/components/compare` and Difference to
  `viewer-design/canvas/components/compare/difference`. Swipe is a picture of
  itself, because no artboard shows the set in Swipe.
- An affected screen keeps no Changes row of its own, so its Changes tab has
  no stepper. A screen that also changes the props that it supplies keeps its
  own Changes row, and its comparison details pair those props in each view.
- A removed saved variant stays on its parent's set after the current
  variants. Each of its frames says that it has no current version, and Props
  keeps its saved props read-only. Its comparison falls back to Side by side.
- Compact's affected list keeps Farewell, a removed former consumer. Its row
  reads `Farewell · Removed` and opens
  `viewer-design/canvas/components/removed/consumer`, which shows Farewell's
  previous version under the
  [removed previews](./mokly-removed-previews.md#behavior) rules. Farewell's
  Changes tab, `viewer-design/canvas/components/removed/consumer-changes`, is the
  first of the branch's two changes, and its Next change opens Compact's
  comparison.

## Props And Controls

The [component controls design](./mokly-component-controls-design.md#owning-catalogue)
owns the states of Inspect's Props section. Each Props state shows a saved
variant of the Action on its variant set, except
`viewer-design/canvas/props/read-only/no-props`, which shows Details. The folder's
Browse states, `viewer-design/canvas/props/read-only/browse` and
`viewer-design/canvas/props/read-only/disabled-browse`, show the chosen variant of
the static build on the Browse tab. Their Variants rows and their Inspect tab
open only states of the static build.

## Storybook Stories

- The Storybook stories states depict the stories branch of the
  [component explorer design](./mokly-component-design.md#storybook-stories).
  Variants in the Browse tab lists the Menu's own example and the Expanded
  and Disabled variants. It marks both variants as changed. No artboard shows
  the choice of the Menu's own frame, so its example in Variants is a
  picture.
- On a phone, each state on the Browse tab opens the Browse sheet over the
  stage. The section
  [Storybook Stories](./mokly-component-design.md#storybook-stories) of the
  component explorer design gives the Details rows of each story page.
- The catalogue shows one Menu row, with the changed mark of its variants.
  In the Changes filter, the row opens the Menu's own page,
  `viewer-design/canvas/stories/storybook/changes-filter`, and keeps the filter, on
  every tab. The Menu's page has no Inspect or Changes artboard, so the row
  opens that page on the Browse tab.
- The states of a story open from the Changes filter. On the Browse tab, the
  story's Light frame is selected. `viewer-design/canvas/stories/failed/inspect`
  selects the same frame on Inspect, where Props edits the story's args. No
  artboard shows Disabled on Inspect, so the Inspect tab of
  `viewer-design/canvas/stories/storybook/added` is a picture. The Menu's own page
  opens from All or Changes with no frame selected. It has no Inspect
  artboard, so no artboard draws its Props asking for a variant.
- Expanded's Changes tab, `viewer-design/canvas/stories/failed/changes`, is the first
  of the branch's two changes. Its Side by side has a chip for each of
  Expanded's frames. No artboard shows Disabled's Changes tab, the pair of
  Expanded · Dark, or another compare mode. So Disabled's Changes tab,
  Expanded's Next change, the chip of Expanded · Dark, and the other compare
  modes are pictures.
- The Menu's own page is unmodified, but its set shows the changed Expanded
  row, so its panel has Changes. No artboard shows the Menu's page on the
  Inspect tab or on the Changes tab, so these two tabs are pictures.
- The `Open in Storybook` link of Details has no design entry to open, so the
  artboards draw it without an address, under the
  [design links contract](./mokly-design-links.md#link-behavior). It opens
  nothing and adds no keyboard stop.
