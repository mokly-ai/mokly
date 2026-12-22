# Design Mockup Navigation Links

This page is part of the [design mockup links
contract](./mokly-design-links.md). That page owns the scope, the link
behavior, and the canonical destinations of every design link.
This page lists the destinations of the navigation controls and of the screen
variants.

## Navigation Controls

Canvas links stay inside the Canvas family: a control opens the Canvas
artboard that shows its outcome, and a control without one is a depiction.

| Control/context                                                                         | Destination or behavior                                                                                                                                                          |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brand, missing-route recovery                                                           | `app/viewer/stage/home`                                                                                                                                                          |
| Home: Open the first screen                                                             | `app/viewer/overview`                                                                                                                                                            |
| All catalogue: Welcome / Details / Profile                                              | `app/viewer/overview` / `app/viewer/outcomes/added` / `app/viewer/inspect/unchanged`                                                                                             |
| All catalogue: Action / Toolbar / Payment terms                                         | `app/viewer/stage/component-set` / `app/viewer/stage/component-set/toolbar` / `app/viewer/stage/document`                                                                        |
| All catalogue: Example tour / Getting started                                           | `app/viewer/flows/tour` / `app/viewer/browse/page`                                                                                                                               |
| All catalogue on Inspect: Welcome / Details                                             | `app/viewer/layers/default` / `app/viewer/outcomes/added/inspect`                                                                                                                |
| All catalogue on Inspect: Action / Toolbar                                              | `app/viewer/stage/component-set/inspect` / `app/viewer/stage/component-set/toolbar-inspect`                                                                                      |
| Changed catalogue on Browse or Inspect: Welcome / Invoice / Payment terms               | `app/viewer/stage/catalogue` / `app/viewer/outcomes/moved/inspect` / `app/viewer/stage/document`                                                                                 |
| Changed catalogue: Details, on Browse / on Inspect                                      | `app/viewer/outcomes/added` / `app/viewer/outcomes/added/inspect`                                                                                                                |
| Changed catalogue on Changes: Welcome / Details / Invoice                               | `app/viewer/changes/current` / `app/viewer/outcomes/added/changes` / `app/viewer/outcomes/moved`                                                                                 |
| Changed catalogue: Example tour, on Changes / on Browse or Inspect                      | `app/viewer/flows/tour/changes` / `app/viewer/flows/tour`                                                                                                                        |
| Changed catalogue: Farewell, on Changes / on Browse or Inspect                          | `app/viewer/outcomes/removed` / `app/viewer/outcomes/removed/inspect`                                                                                                            |
| Changed catalogue: Survey / Invite / Archive / Timeline                                 | `app/viewer/outcomes/removed/long` / `…/loading` / `…/unavailable` / `…/no-view`                                                                                                 |
| Welcome Changes filter / catalogue All filter                                           | `app/viewer/stage/catalogue` / `app/viewer/overview`                                                                                                                             |
| Dock Catalogue / catalogue sheet close                                                  | `app/viewer/stage/catalogue` / `app/viewer/overview`                                                                                                                             |
| The overview's dock Catalogue                                                           | `app/viewer/search/field/closed`, the sheet in All                                                                                                                               |
| Search toggle / Close search of an open search                                          | `app/viewer/search/field` / `app/viewer/search/field/closed`, which a second press on the toggle also opens                                                                      |
| Right panel: Browse / Inspect / Changes tab                                             | The artboard of the same entry on that tab, such as `app/viewer/overview` / `app/viewer/layers/default` / `app/viewer/changes/current` for Welcome                               |
| Zoom pill: Zoom in                                                                      | `app/viewer/stage/zoomed` from Welcome                                                                                                                                           |
| Zoom pill: Fit                                                                          | The fitted artboard of the same state: the artboard itself, or `app/viewer/overview` from `app/viewer/stage/zoomed`, `app/viewer/browse/link`, and `app/viewer/browse/highlight` |
| Zoom pill: Fit on an open tag picker                                                    | The destination of the Close picker row of the [tag states](./mokly-design-links-comparisons.md#scheme-comparison-and-tag-states)                                                |
| Zoom pill: Fit where a selection, or the highlight on Inspect, holds a screen at 100%   | A depiction, because no artboard shows that state at another zoom                                                                                                                |
| Layers row, highlight label                                                             | The artboard that selects that component or element, such as `app/viewer/inspect/selection`                                                                                      |
| Dock's current tab, selection pill                                                      | The artboard with the panel sheet open, such as `app/viewer/inspect/sections` from `app/viewer/inspect/selection`                                                                |
| Selection head, Used by row                                                             | The artboard of that component or consumer, such as `app/viewer/stage/component-set`                                                                                             |
| A screen's Used by chip of the Example tour                                             | `app/viewer/flows/tour`                                                                                                                                                          |
| Sketch links on the Browse tab: Open the details screen / View details / Browse details | `app/viewer/outcomes/added`                                                                                                                                                      |
| Sketch links on the Browse tab: Return to welcome / Browse welcome / Open Welcome       | `app/viewer/overview`                                                                                                                                                            |
| Use-case step title                                                                     | Welcome: `app/viewer/overview`; Details: `app/viewer/outcomes/added`                                                                                                             |
| Handbook removal: Getting started / Field guide / Printing tips / Style notes           | `app/viewer/outcomes/removed-document` / `…/long` / `…/loading` / `…/unavailable`                                                                                                |
| Removal branch: Farewell in Compact's affected list, or its row on Browse or Inspect    | `app/viewer/components/removed/consumer`                                                                                                                                         |
| Removal branch: Farewell's row on Changes, or Compact's Previous change                 | `app/viewer/components/removed/consumer-changes`                                                                                                                                 |

A catalogue row opens the link that the tab strip of its destination draws
for the current tab, so the row keeps the right panel's tab where its entry
has an artboard on that tab. Where that strip has no link for the tab, the
row opens its destination, or on Inspect the strip's Browse link where one
exists. The selected row opens the artboard that draws it. The All filter of a
removed screen of the canonical branch opens `app/viewer/stage/home`,
because the removed entry is not in All. The handbook removal, the light-only
removal and the variant removal are branches of their own, so their All
filter is a depiction.

These pairs show one subject on the Browse tab and on Inspect. The tab of
each artboard of a pair opens the other, so the subject stays across the
tabs:

| Subject                                | Browse tab                                                | Inspect                                            |
| -------------------------------------- | --------------------------------------------------------- | -------------------------------------------------- |
| Welcome, nothing selected              | `app/viewer/overview`                                     | `app/viewer/layers/default`                        |
| Welcome's View details Action selected | `app/viewer/browse/selection`                             | `app/viewer/inspect/selection`                     |
| Welcome with Highlight components on   | `app/viewer/browse/highlight`                             | `app/viewer/layers/default/highlight`              |
| Details, nothing selected              | `app/viewer/outcomes/added`                               | `app/viewer/outcomes/added/inspect`                |
| The Action's set                       | `app/viewer/stage/component-set`                          | `app/viewer/stage/component-set/inspect`           |
| The Toolbar's set                      | `app/viewer/stage/component-set/toolbar`                  | `app/viewer/stage/component-set/toolbar-inspect`   |
| Default chosen                         | `app/viewer/stage/component-set/default`                  | `app/viewer/props/editing`                         |
| Disabled chosen                        | `app/viewer/stage/component-set/disabled`                 | `app/viewer/stage/component-set/disabled-inspect`  |
| Default chosen in a static build       | `app/viewer/props/read-only/browse`                       | `app/viewer/props/read-only`                       |
| Disabled chosen in a static build      | `app/viewer/props/read-only/disabled-browse`              | `app/viewer/props/read-only/disabled`              |
| The Toolbar's first Action selected    | `app/viewer/stage/component-set/toolbar-browse`           | `app/viewer/stage/component-set/toolbar-primary`   |
| The Toolbar's second Action selected   | `app/viewer/stage/component-set/toolbar-secondary-browse` | `app/viewer/stage/component-set/toolbar-secondary` |

The Browse tab of Welcome's other states on Inspect opens
`app/viewer/overview`, and that of `app/viewer/inspect/sections` opens
`app/viewer/browse/selection`. The Browse tab of
`app/viewer/layers/default/highlight-nested` and of
`app/viewer/layers/default/highlight-nested-closed` opens
`app/viewer/browse/highlight`. The Browse tab of each state of the
`editing`, `states`, and `preparing` screens of `app/viewer/props` opens
`app/viewer/stage/component-set/default`. The Inspect tab of
`app/viewer/inspect/frames` opens `app/viewer/layers/default`, and the
Inspect tab of `app/viewer/outcomes/added/changes` opens
`app/viewer/outcomes/added/inspect`.

On `app/viewer/layers/default/highlight`, the Action · primary row opens
`app/viewer/layers/default/highlight-nested`, which keeps Highlight
components on. While element details load, as on
`app/viewer/layers/default/loading`, the Action · details row opens
`app/viewer/layers/default/loading-selected`, which keeps that state. A
highlight label of an entry without an Inspect tab, such as
the Example tour, is a depiction. The links inside a page sketch
follow only on an artboard of the Browse tab: the sketches of Welcome and
Details, the Toolbar's set, and the Getting started page. On Inspect, on the
Changes tab, in a library sample, and on a branch of its own, these links are
depictions. The dock of `app/viewer/layers/default/closed` opens
`app/viewer/layers/default`, and the dock of
`app/viewer/outcomes/added/inspect` opens
`app/viewer/outcomes/added/inspect-sheet`. The selection pill and the dock
of `app/viewer/layers/default/highlight-nested-closed` open
`app/viewer/layers/default/highlight-nested`.

Folder rows and folder-only crumbs are not link targets: a folder row only
expands or collapses, and a folder crumb opens the folder's own page only when
one exists ([folder rules](./mokly-folders.md#rows-and-clicks)). The depicted
tree's groups are text or native disclosure markup. Its leaves link to
explicit paths or stay depictions. A depicted home crumb has a distinct label
and the home destination.

A sheet's close control opens the artboard that shows the canvas without that
sheet, and stays a depiction where no artboard shows it. Close panel of
`app/viewer/inspect/props` and of `app/viewer/layers/default` opens
`app/viewer/layers/default/closed`, and that of
`app/viewer/layers/default/highlight-nested` opens
`app/viewer/layers/default/highlight-nested-closed`. Close panel of
`app/viewer/props/read-only/no-props` and of
`app/viewer/outcomes/added/inspect-sheet` opens
`app/viewer/outcomes/added/inspect`. An icon-only close control needs an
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
`app/viewer/stage/component-set`, Default opens
`app/viewer/stage/component-set/default` and Disabled opens
`app/viewer/stage/component-set/disabled`. In a static build, Default and
Disabled open `app/viewer/props/read-only/browse` and
`app/viewer/props/read-only/disabled-browse`. The Toolbar's Default opens
`app/viewer/browse/variant`. A variant without such an artboard is a
depiction.

`app/viewer/outcomes/removed-variant` depicts a removed variant, Welcome's
`Save failed`, under its surviving parent, on a branch of its own. Its parent
row is a depiction: the deletion is a later state of the same group, so it
must not open another scenario. Its All filter is a depiction too, because no
artboard shows that branch in All. Its Browse tab,
`app/viewer/outcomes/removed-variant/inspect`, lists `Save failed · Removed`
after Welcome's current variants, whose rows are depictions. The removed
variant has no live product destination and no compare mode; its canvas shows
the variant's inert previous version, and its two tabs open each other.

## Related Docs

- [Design mockup links](./mokly-design-links.md)
- [Design mockup comparison and tag links](./mokly-design-links-comparisons.md)
