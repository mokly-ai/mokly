# Design Mockup Navigation Links

This page is part of the [design mockup links
contract](./mokly-design-links.md). That page owns the scope, the link
behavior, and the canonical destinations of every design link.
This page lists the destinations of the navigation controls and of the screen
variants.

## Navigation Controls

Canvas links stay inside the Canvas family: a control opens the Canvas
artboard that shows its outcome, and a control without one is a depiction.

| Control/context                                                                         | Destination or behavior                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Brand, missing-route recovery                                                           | `viewer-design/canvas/stage/home`                                                                                                                                                                                        |
| Home: Open the first screen                                                             | `viewer-design/canvas/overview`                                                                                                                                                                                          |
| All catalogue: Welcome / Details / Profile                                              | `viewer-design/canvas/overview` / `viewer-design/canvas/outcomes/added` / `viewer-design/canvas/inspect/unchanged`                                                                                                       |
| All catalogue: Action / Toolbar / Payment terms                                         | `viewer-design/canvas/stage/component-set` / `viewer-design/canvas/stage/component-set/toolbar` / `viewer-design/canvas/stage/document`                                                                                  |
| All catalogue: Example tour / Getting started                                           | `viewer-design/canvas/flows/tour` / `viewer-design/canvas/browse/page`                                                                                                                                                   |
| All catalogue on Inspect: Welcome / Details                                             | `viewer-design/canvas/layers/default` / `viewer-design/canvas/outcomes/added/inspect`                                                                                                                                    |
| All catalogue on Inspect: Action / Toolbar                                              | `viewer-design/canvas/stage/component-set/inspect` / `viewer-design/canvas/stage/component-set/toolbar-inspect`                                                                                                          |
| Changed catalogue on Browse or Inspect: Welcome / Invoice / Payment terms               | `viewer-design/canvas/stage/catalogue` / `viewer-design/canvas/outcomes/moved/inspect` / `viewer-design/canvas/stage/document`                                                                                           |
| Changed catalogue: Details, on Browse / on Inspect                                      | `viewer-design/canvas/outcomes/added` / `viewer-design/canvas/outcomes/added/inspect`                                                                                                                                    |
| Changed catalogue on Changes: Welcome / Details / Invoice                               | `viewer-design/canvas/changes/current` / `viewer-design/canvas/outcomes/added/changes` / `viewer-design/canvas/outcomes/moved`                                                                                           |
| Changed catalogue: Example tour, on Changes / on Browse or Inspect                      | `viewer-design/canvas/flows/tour/changes` / `viewer-design/canvas/flows/tour`                                                                                                                                            |
| Changed catalogue: Farewell, on Changes / on Browse or Inspect                          | `viewer-design/canvas/outcomes/removed` / `viewer-design/canvas/outcomes/removed/inspect`                                                                                                                                |
| Changed catalogue: Survey / Invite / Archive / Timeline                                 | `viewer-design/canvas/outcomes/removed/long` / `…/loading` / `…/unavailable` / `…/no-view`                                                                                                                               |
| Welcome Changes filter / catalogue All filter                                           | `viewer-design/canvas/stage/catalogue` / `viewer-design/canvas/overview`                                                                                                                                                 |
| Dock Catalogue / catalogue sheet close                                                  | `viewer-design/canvas/stage/catalogue` / `viewer-design/canvas/overview`                                                                                                                                                 |
| Right panel: Browse / Inspect / Changes tab                                             | The artboard of the same entry on that tab, such as `viewer-design/canvas/overview` / `viewer-design/canvas/layers/default` / `viewer-design/canvas/changes/current` for Welcome                                         |
| Zoom pill: Zoom in                                                                      | `viewer-design/canvas/stage/zoomed` from Welcome                                                                                                                                                                         |
| Zoom pill: Fit                                                                          | The fitted artboard of the same state: the artboard itself, or `viewer-design/canvas/overview` from `viewer-design/canvas/stage/zoomed`, `viewer-design/canvas/browse/link`, and `viewer-design/canvas/browse/highlight` |
| Zoom pill: Fit on an open tag picker                                                    | The destination of the Close picker row of the [tag states](./mokly-design-links-comparisons.md#scheme-comparison-and-tag-states)                                                                                        |
| Zoom pill: Fit where a selection, or the highlight on Inspect, holds a screen at 100%   | A depiction, because no artboard shows that state at another zoom                                                                                                                                                        |
| Layers row, highlight label                                                             | The artboard that selects that component or element, such as `viewer-design/canvas/inspect/selection`                                                                                                                    |
| Dock's current tab, selection pill                                                      | The artboard with the panel sheet open, such as `viewer-design/canvas/inspect/sections` from `viewer-design/canvas/inspect/selection`                                                                                    |
| Selection head, Used by row                                                             | The artboard of that component or consumer, such as `viewer-design/canvas/stage/component-set`                                                                                                                           |
| A screen's Used by chip of the Example tour                                             | `viewer-design/canvas/flows/tour`                                                                                                                                                                                        |
| Sketch links on the Browse tab: Open the details screen / View details / Browse details | `viewer-design/canvas/outcomes/added`                                                                                                                                                                                    |
| Sketch links on the Browse tab: Return to welcome / Browse welcome / Open Welcome       | `viewer-design/canvas/overview`                                                                                                                                                                                          |
| Use-case step title                                                                     | Welcome: `viewer-design/canvas/overview`; Details: `viewer-design/canvas/outcomes/added`                                                                                                                                 |
| Handbook removal: Getting started / Field guide / Printing tips / Style notes           | `viewer-design/canvas/outcomes/removed-document` / `…/long` / `…/loading` / `…/unavailable`                                                                                                                              |
| Removal branch: Farewell in Compact's affected list, or its row on Browse or Inspect    | `viewer-design/canvas/components/removed/consumer`                                                                                                                                                                       |
| Removal branch: Farewell's row on Changes, or Compact's Previous change                 | `viewer-design/canvas/components/removed/consumer-changes`                                                                                                                                                               |

A catalogue row opens the link that the tab strip of its destination draws
for the current tab, so the row keeps the right panel's tab where its entry
has an artboard on that tab. Where that strip has no link for the tab, the
row opens its destination, or on Inspect the strip's Browse link where one
exists. The selected row opens the artboard that draws it. The All filter of a
removed screen of the canonical branch opens `viewer-design/canvas/stage/home`,
because the removed entry is not in All. The handbook removal, the light-only
removal and the variant removal are branches of their own, so their All
filter is a depiction.

These pairs show one subject on the Browse tab and on Inspect. The tab of
each artboard of a pair opens the other, so the subject stays across the
tabs:

| Subject                                | Browse tab                                                          | Inspect                                                      |
| -------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| Welcome, nothing selected              | `viewer-design/canvas/overview`                                     | `viewer-design/canvas/layers/default`                        |
| Welcome's View details Action selected | `viewer-design/canvas/browse/selection`                             | `viewer-design/canvas/inspect/selection`                     |
| Welcome with Highlight components on   | `viewer-design/canvas/browse/highlight`                             | `viewer-design/canvas/layers/default/highlight`              |
| Details, nothing selected              | `viewer-design/canvas/outcomes/added`                               | `viewer-design/canvas/outcomes/added/inspect`                |
| The Action's set                       | `viewer-design/canvas/stage/component-set`                          | `viewer-design/canvas/stage/component-set/inspect`           |
| The Toolbar's set                      | `viewer-design/canvas/stage/component-set/toolbar`                  | `viewer-design/canvas/stage/component-set/toolbar-inspect`   |
| Default chosen                         | `viewer-design/canvas/stage/component-set/default`                  | `viewer-design/canvas/props/editing`                         |
| Disabled chosen                        | `viewer-design/canvas/stage/component-set/disabled`                 | `viewer-design/canvas/stage/component-set/disabled-inspect`  |
| Default chosen in a static build       | `viewer-design/canvas/props/read-only/browse`                       | `viewer-design/canvas/props/read-only`                       |
| Disabled chosen in a static build      | `viewer-design/canvas/props/read-only/disabled-browse`              | `viewer-design/canvas/props/read-only/disabled`              |
| The Toolbar's first Action selected    | `viewer-design/canvas/stage/component-set/toolbar-browse`           | `viewer-design/canvas/stage/component-set/toolbar-primary`   |
| The Toolbar's second Action selected   | `viewer-design/canvas/stage/component-set/toolbar-secondary-browse` | `viewer-design/canvas/stage/component-set/toolbar-secondary` |

The Browse tab of Welcome's other states on Inspect opens
`viewer-design/canvas/overview`, and that of `viewer-design/canvas/inspect/sections` opens
`viewer-design/canvas/browse/selection`. The Browse tab of
`viewer-design/canvas/layers/default/highlight-nested` and of
`viewer-design/canvas/layers/default/highlight-nested-closed` opens
`viewer-design/canvas/browse/highlight`. The Browse tab of each state of the
`editing`, `states`, and `preparing` screens of `viewer-design/canvas/props` opens
`viewer-design/canvas/stage/component-set/default`. The Inspect tab of
`viewer-design/canvas/inspect/frames` opens `viewer-design/canvas/layers/default`, and the
Inspect tab of `viewer-design/canvas/outcomes/added/changes` opens
`viewer-design/canvas/outcomes/added/inspect`.

On `viewer-design/canvas/layers/default/highlight`, the Action · primary row opens
`viewer-design/canvas/layers/default/highlight-nested`, which keeps Highlight
components on. While element details load, as on
`viewer-design/canvas/layers/default/loading`, the Action · details row opens
`viewer-design/canvas/layers/default/loading-selected`, which keeps that state. A
highlight label of an entry without an Inspect tab, such as
the Example tour, is a depiction. The links inside a page sketch
follow only on an artboard of the Browse tab: the sketches of Welcome and
Details, the Toolbar's set, and the Getting started page. On Inspect, on the
Changes tab, in a library sample, and on a branch of its own, these links are
depictions. The dock of `viewer-design/canvas/layers/default/closed` opens
`viewer-design/canvas/layers/default`, and the dock of
`viewer-design/canvas/outcomes/added/inspect` opens
`viewer-design/canvas/outcomes/added/inspect-sheet`. The selection pill and the dock
of `viewer-design/canvas/layers/default/highlight-nested-closed` open
`viewer-design/canvas/layers/default/highlight-nested`.

Folder rows and folder-only crumbs are not link targets: a folder row only
expands or collapses, and a folder crumb opens the folder's own page only when
one exists ([folder rules](./mokly-folders.md#rows-and-clicks)). The depicted
tree's groups are text or native disclosure markup. Its leaves link to
explicit paths or stay depictions. A depicted home crumb has a distinct label
and the home destination.

A sheet's close control opens the artboard that shows the canvas without that
sheet, and stays a depiction where no artboard shows it. Close panel of
`viewer-design/canvas/inspect/props` and of `viewer-design/canvas/layers/default` opens
`viewer-design/canvas/layers/default/closed`, and that of
`viewer-design/canvas/layers/default/highlight-nested` opens
`viewer-design/canvas/layers/default/highlight-nested-closed`. Close panel of
`viewer-design/canvas/props/read-only/no-props` and of
`viewer-design/canvas/outcomes/added/inspect-sheet` opens
`viewer-design/canvas/outcomes/added/inspect`. An icon-only close control needs an
accessible label. Do not imply a preserved origin screen or simulate closing a
sheet by linking back to the open state.

The right panel's data and links must describe the depicted subject. Each
entry's Browse tab shows its own subject's path, tags, and description, not
Welcome's. Removed screens have no live product target or live-use-case link;
their Browse tab names the previous version's base commit. Related-doc labels
without a portable public document stay plain text. A related doc that names
a document links to that document's design destination, as the product's
Related docs row does under the [documents contract](./mokly-documents.md).

## Screen Variants

A screen's variants are ordinary catalogue entries of their parent. The
catalogue lists no variants, so the parent row keeps its own destination and
stands for them. A Variants row of the Browse tab without an authored
destination stays a depiction: no artboard of the canonical branch shows a
Welcome variant, so Welcome's Variants rows are depictions there.

The Variants section of a component's Browse tab opens the artboard that
chooses each variant on the same branch, also on the Browse tab: from
`viewer-design/canvas/stage/component-set`, Default opens
`viewer-design/canvas/stage/component-set/default` and Disabled opens
`viewer-design/canvas/stage/component-set/disabled`. In a static build, Default and
Disabled open `viewer-design/canvas/props/read-only/browse` and
`viewer-design/canvas/props/read-only/disabled-browse`. The Toolbar's Default opens
`viewer-design/canvas/browse/variant`. A variant without such an artboard is a
depiction.

`viewer-design/canvas/outcomes/removed-variant` depicts a removed variant, Welcome's
`Save failed`, under its surviving parent, on a branch of its own. Its parent
row is a depiction: the deletion is a later state of the same group, so it
must not open another scenario. Its All filter is a depiction too, because no
artboard shows that branch in All. Its Browse tab,
`viewer-design/canvas/outcomes/removed-variant/inspect`, lists `Save failed · Removed`
after Welcome's current variants, whose rows are depictions. The removed
variant has no live product destination and no compare mode; its canvas shows
the variant's inert previous version, and its two tabs open each other.

## Related Docs

- [Design mockup links](./mokly-design-links.md)
- [Design mockup comparison and tag links](./mokly-design-links-comparisons.md)
