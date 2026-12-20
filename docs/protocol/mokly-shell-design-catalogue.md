# Depicted Design Catalogue

## Depicted Catalogue

The artboards browse one fixture catalogue in the path model, so the
navigation, the entry paths and the details agree across screens:

- Specs lists `Example`, `Account`, and `Design`; the catalogue's order record
  names Example first. Example's README is the folder's own page and its first
  row, `Overview`, above `Screens` (Welcome and Details),
  `Example tour`, and the `Getting started` page. `Account` holds
  `Billing & Payments`, titled by its folder record because its slug is
  `billing`, with the Invoice screen and the Payment terms document. Invoice
  is an HTML screen.
- `Account` also holds the `Profile` folder after `Billing & Payments`,
  because both are folder rows sorted by title. Its first row is `Profile`, a
  screen at `account/profile` that is the folder's own page because its module
  is `account/profile/index.mockup.tsx`. The tree lists no variants, so its
  `Unverified email` variant has no row. The folder's `Notifications` and
  `Security` screens follow it. Canonical All states keep the folder closed.
- Components lists the same `Example` folder above its `Components` library,
  so a folder holding both kinds appears in each section with only that
  section's children.
- The Path row of the Browse tab and the path chips show paths such as
  `example/screens/welcome`. A component's details add the shown entry's
  path, a document's details name its Markdown source, and a moved entry's
  details add a `Moved from` row with its previous path. A removed entry's
  details keep the base commit's record, with a `Location` row that names the
  folders that held it.

## Depicted Branches

The canonical branch changed Welcome, added Details, moved `billing` under
`account`, and removed five screens: Farewell, Survey, Invite, Archive and
Timeline. The Example tour's steps name Welcome and Details, so Changes lists
the tour as changed, under the
[use case rule](./mokly-changes.md#changes-membership). Changes counts eleven
entries in folder order: Welcome and Details in `Screens`, the Example tour
after that folder, the moved entries, and the removed screens last. Invoice
moved with edits; its Overdue variant and Payment terms moved unchanged. Each
keeps one row labelled `· Moved` at its new place. The
[Canvas states](#canvas-states) browse this branch, and so does the kept tag
picker screen.

The Canvas states that the canonical branch cannot show depict branches of
their own:

| Branch               | Change                                                                                                                                   | Changes count                                                  | Canvas states                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Action               | The Action's render changed the corners and the padding of its button                                                                    | 4: the Action and its three saved variants                     | `viewer-design/canvas/components/compare`, `usage`, `affected` and their variants, except `direct`               |
| Direct change        | The Action branch's change, and Welcome changed the label of its own Action from `Continue` to `View details`                            | 5: Welcome, the Action and its saved variants                  | `viewer-design/canvas/components/affected/direct`                                                                |
| Removal              | The Action's saved variant Compact was removed, and so was Farewell, a screen that rendered the Action                                   | 2: Farewell and Compact                                        | `viewer-design/canvas/components/removed` and its variants                                                       |
| Storybook stories    | The catalogue also holds the Menu stories file, its Expanded story could not render, and the branch adds its Disabled story              | 2: Expanded and Disabled                                       | `viewer-design/canvas/stories/failed`, `viewer-design/canvas/stories/storybook`, and their variants              |
| Handbook removal     | Example's `Handbook` folder was removed with its four pages                                                                              | 4: Getting started, Field guide, Printing tips and Style notes | `viewer-design/canvas/outcomes/removed-document` and its variants, except `light-only`                           |
| Variant removal      | Welcome's saved variant `Save failed` was removed                                                                                        | 1: Save failed                                                 | `viewer-design/canvas/outcomes/removed-variant` and its variant                                                  |
| Light-only removal   | Payment terms was removed after the catalogue enabled Dark, so its previous version has a light render only                              | 1: Payment terms                                               | `viewer-design/canvas/outcomes/removed-document/light-only`                                                      |
| Light-only catalogue | The catalogue rendered Light and Dark at the branch point and renders Light only now, and the Action's saved variant Compact was removed | 14: the 13 entries that lost their dark render, and Compact    | `viewer-design/canvas/stage/document/light-only`                                                                 |
| Stylesheets          | `generated/styles.css` changed styles of Welcome, and `generated/excluded.css` changed styles that apply to neither Welcome nor Details  | 1: Welcome                                                     | `viewer-design/canvas/evidence/styles` and its `excluded` variant, and `viewer-design/canvas/evidence/unchanged` |
| Unresolved styles    | `generated/styles.css` changed in a way that can apply anywhere on Welcome                                                               | 1: Welcome                                                     | `viewer-design/canvas/evidence/styles/unresolved`                                                                |
| Unnamed styles       | The same reach, from a changed rule that names no style                                                                                  | 1: Welcome                                                     | `viewer-design/canvas/evidence/styles/unnamed`                                                                   |
| Action styles        | Only `styles/actions.css` changed, and none of its changed styles apply to the Action                                                    | 0                                                              | `viewer-design/canvas/evidence/unchanged/action`                                                                 |
| Handbook             | One `.action` rule and the Getting started page's own stylesheet changed                                                                 | 5: the page, the Action and its saved variants                 | `viewer-design/canvas/evidence/page` and its variant                                                             |
| Excluded content     | Only the content of Welcome's navigation changed, which the example excludes from comparisons                                            | 0                                                              | `viewer-design/canvas/evidence/ignored`                                                                          |
| No changes           | Nothing changed                                                                                                                          | 0                                                              | `viewer-design/canvas/loading/changes/empty`                                                                     |

The handbook removal lists its four pages flat in Changes, because their
folder is gone. On the light-only catalogue branch, the removed Compact's
previous version keeps its dark render, so the shell still offers Dark.

`viewer-design/canvas/loading/changes` and its `preparing` and `unavailable` variants
depict Changes before a comparison result, so no entry carries a change
status. `viewer-design/canvas/loading/changes/without-changes` depicts a catalogue
built without comparison data, and the startup states depict the shell before
any catalogue arrives.

## Canvas States

The Canvas states of the canonical branch depict these entries:

- Welcome, which the branch changed, stands on the overview as four frames,
  with its Changes tab and the five compare modes. It is also the subject of
  the selection, the element selection, the Layers states, the Browse states
  of a link, a highlight and a kept selection, the tag search, the entry
  loading states and the Presence states.
- Details, which the branch added, depicts an added entry, whose Changes tab
  offers Current alone. It is also the subject of screen inspection.
- Profile, which the branch did not modify and which renders in Light only,
  depicts an entry without Changes: its panel has the Browse tab and Inspect,
  and its canvas shows the Light frames alone.
- Payment terms, which moved unchanged, opens as one reading frame, and its
  right panel also has Changes.
- The `Getting started` page opens as one reading frame. A page has no
  Inspect tab, and the branch did not modify this page, so it has no Changes
  tab. Its panel shows the Browse tab alone.
- Invoice, which moved with edits, compares in Overlay on its Light frames
  with the version at its previous path. It is an HTML screen without
  components, so an element selected on it shows Invoice's source file
  without a line.
- The Action and the Toolbar, two unmodified components, open as their variant
  sets, and the Props states edit and show the Action's saved variants.
- The Example tour, a use case whose steps are Welcome and Details, opens as
  one section of step frames with the Changed status. Its Changes tab holds
  the stepper, Compared and the comparison details, with one
  `Changed step:` line for each changed step, and no compare mode.
- The five removed screens open their previous versions: Farewell on its
  Changes tab and on the Browse tab, the Survey as a long screen, Invite while
  its previous version loads, Archive after the request failed, and Timeline,
  which has no mobile view, on the Browse tab.

## Transitions

These transitions follow the [design links contract](./mokly-design-links.md).
Canvas links stay inside the Canvas family. A control opens the Canvas
artboard that shows its outcome, and a control without one is a picture of
itself:

- From All, Welcome opens `viewer-design/canvas/overview`, Details
  `viewer-design/canvas/outcomes/added`, Profile `viewer-design/canvas/inspect/unchanged`,
  Payment terms `viewer-design/canvas/stage/document`, the Action
  `viewer-design/canvas/stage/component-set`, the Toolbar
  `viewer-design/canvas/stage/component-set/toolbar`, the Example tour
  `viewer-design/canvas/flows/tour` and the `Getting started` page
  `viewer-design/canvas/browse/page`. The other rows, such as the README's
  `Overview`, are pictures.
- From All on Inspect, Welcome opens `viewer-design/canvas/layers/default`, Details
  `viewer-design/canvas/outcomes/added/inspect`, the Action
  `viewer-design/canvas/stage/component-set/inspect` and the Toolbar
  `viewer-design/canvas/stage/component-set/toolbar-inspect`. The
  [navigation controls](./mokly-design-links-navigation.md#navigation-controls)
  give the tab that each catalogue row keeps.
- In Changes, `Example tour` opens `viewer-design/canvas/flows/tour/changes`, or
  `viewer-design/canvas/flows/tour` from an artboard on the Browse tab or on Inspect.
  `Invoice · Moved` opens `viewer-design/canvas/outcomes/moved`, or
  `viewer-design/canvas/outcomes/moved/inspect` from an artboard on the Browse tab or
  on Inspect, and `Payment terms · Moved` opens `viewer-design/canvas/stage/document`.
  `Farewell · Removed` opens `viewer-design/canvas/outcomes/removed`, or
  `viewer-design/canvas/outcomes/removed/inspect` from an artboard on the Browse tab
  or on Inspect. The rows of Survey, Invite, Archive and Timeline open the
  `long`, `loading`, `unavailable` and `no-view` states of
  `viewer-design/canvas/outcomes/removed`.
- The moved Invoice's Related docs row opens `viewer-design/canvas/stage/document`.
  The stepper's Previous change and Next change open the Changes artboards of
  Welcome, Details, the Example tour, Invoice, Farewell, Survey, Invite and
  Archive in the order of the Changes filter. A control whose neighbour has no
  Changes artboard, such as Payment terms before Farewell or Timeline after
  Archive, is a picture.
- The brand opens `viewer-design/canvas/stage/home`. The dock's Catalogue opens
  `viewer-design/canvas/stage/catalogue`, whose All filter returns to
  `viewer-design/canvas/overview`. The top bar draws no menu. On the canonical branch, the All filter of a
  removed screen's artboard opens `viewer-design/canvas/stage/home`, because the
  removed entry is not in All.
- Welcome's Changes tab opens `viewer-design/canvas/changes/current`, each compare
  mode opens the Welcome artboard of that mode, and the Browse tab there
  returns to the overview. Welcome's Inspect tab opens
  `viewer-design/canvas/layers/default`, whose Browse tab returns to the overview.
  Details' tabs move between `viewer-design/canvas/outcomes/added`,
  `viewer-design/canvas/outcomes/added/inspect` and
  `viewer-design/canvas/outcomes/added/changes`, so Details' Inspect tab opens
  `viewer-design/canvas/outcomes/added/inspect`. Farewell's tabs move between
  `viewer-design/canvas/outcomes/removed` and
  `viewer-design/canvas/outcomes/removed/inspect`. The Changes tab of each Browse
  state of the Example tour opens `viewer-design/canvas/flows/tour/changes`, whose
  Browse tab returns to `viewer-design/canvas/flows/tour`.
- In the use case, a step's title opens the artboard of its screen: Welcome
  opens `viewer-design/canvas/overview` and Details `viewer-design/canvas/outcomes/added`.
  On its Changes tab, the title in a `Changed step:` line opens that screen's
  Changes: Welcome `viewer-design/canvas/changes/current` and Details
  `viewer-design/canvas/outcomes/added/changes`. The `Used by` chips of Welcome and
  Details open `viewer-design/canvas/flows/tour`.
- Zoom in on the overview opens `viewer-design/canvas/stage/zoomed`, whose Fit
  returns to the overview. Every other Fit follows the Fit rows of the
  [navigation controls](./mokly-design-links-navigation.md#navigation-controls).
- A Layers row, a highlight label and the owner chip open the artboard that
  shows their component or element selected, and a variant in the Browse tab
  opens the artboard that shows it chosen. Each is a picture where no such
  artboard exists. The
  [navigation controls](./mokly-design-links-navigation.md#navigation-controls)
  give three exceptions: a Layers row of
  `viewer-design/canvas/layers/default/highlight`, the Action · details row while
  element details load, and the highlight labels of the Example tour. A
  sheet's close opens the artboard that shows the sheet closed.
- Payment terms has no Changes artboard, so its Changes tab is a picture.
- On a branch of its own, a row or a control opens an artboard of that branch,
  and every other row or control is a picture.

## Related Docs

- [Shell design inventory](./mokly-shell-design-inventory.md)
- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Design mockup links](./mokly-design-links.md)
- [Folders](./mokly-folders.md)
- [Variant navigation and Changes](./mokly-variant-navigation.md)
- [Markdown documents](./mokly-documents.md)
- [Moves](./mokly-moves.md)
- [Removed content previews](./mokly-removed-previews.md)
