# Canvas Loading, Search And Evidence Inventory

This continues the [Canvas design inventory](./mokly-shell-canvas-inventory.md).
It lists three folders of the `app/viewer` family: Loading and recovery,
Search, and Comparison evidence. It also holds the rules of the use case and
the removed entries of the Canvas inventory. The columns of the
[Canvas inventory](./mokly-shell-canvas-inventory.md#inventory) and its
[family rules](./mokly-shell-canvas-inventory.md#family-rules) apply to every
entry here.

## Inventory

| Entry                                        | Folder                         | State                                                                       | Tab    | Phone sheet      |
| -------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------- | ------ | ---------------- |
| `app/viewer/loading/catalogue`               | Loading and recovery           | `Loading catalogue…` in place of the whole viewer                           | None   | None             |
| `app/viewer/loading/catalogue/failed`        | Loading and recovery (variant) | The catalogue could not be loaded, with Try again                           | None   | None             |
| `app/viewer/loading/catalogue/version`       | Loading and recovery (variant) | A catalogue from another Mokly version, with Reload                         | None   | None             |
| `app/viewer/loading/entry`                   | Loading and recovery           | Welcome's section from the index: a late first load, the head waits         | Browse | Browse           |
| `app/viewer/loading/entry/switch`            | Loading and recovery (variant) | A late switch from Details to Welcome: Details' pages dim                   | Browse | Browse           |
| `app/viewer/loading/entry/failed`            | Loading and recovery (variant) | Welcome's detail could not be loaded, with Try again                        | Browse | Browse           |
| `app/viewer/loading/entry/component`         | Loading and recovery (variant) | The Action's set from the index: a late first load, the head waits          | Browse | Browse           |
| `app/viewer/loading/entry/component-failed`  | Loading and recovery (variant) | The Action's detail could not be loaded, with Try again                     | Browse | Browse           |
| `app/viewer/loading/entry/live-failed`       | Loading and recovery (variant) | Welcome's live screens did not start: static pages, with Try again          | Browse | None             |
| `app/viewer/loading/changes`                 | Loading and recovery           | The Changes filter checks for changes, with Welcome on the canvas           | Browse | Catalogue        |
| `app/viewer/loading/changes/preparing`       | Loading and recovery (variant) | `Preparing comparison`, the one message with a second line                  | Browse | Catalogue        |
| `app/viewer/loading/changes/unavailable`     | Loading and recovery (variant) | Changes unavailable, with a dash in the count                               | Browse | Catalogue        |
| `app/viewer/loading/changes/empty`           | Loading and recovery (variant) | A branch without changes: the count reads 0                                 | Browse | Catalogue        |
| `app/viewer/loading/changes/without-changes` | Loading and recovery (variant) | A catalogue without comparison data: no filter and no base                  | Browse | Catalogue        |
| `app/viewer/loading/missing`                 | Loading and recovery           | Item not found on the canvas, with a link to the catalogue home             | None   | None             |
| `app/viewer/search/field`                    | Search                         | Welcome with the search open and its field empty                            | Browse | Catalogue        |
| `app/viewer/search/field/query`              | Search (variant)               | The query `welcome`, which keeps Welcome alone                              | Browse | Catalogue        |
| `app/viewer/search/field/closed`             | Search (variant)               | The search closed again: no query, and the whole catalogue in All           | Browse | Catalogue        |
| `app/viewer/search/tags`                     | Search                         | Welcome with an empty query and the tag picker open                         | Browse | Catalogue        |
| `app/viewer/search/tags/forms`               | Search (variant)               | `tag:forms`, picker closed: Welcome, Details and the Action stay            | Browse | Catalogue        |
| `app/viewer/search/tags/forms-picker`        | Search (variant)               | The forms filter with the picker open                                       | Browse | Catalogue        |
| `app/viewer/search/tags/onboarding`          | Search (variant)               | `tag:onboarding`, picker closed: Welcome alone stays                        | Browse | Catalogue        |
| `app/viewer/search/tags/onboarding-picker`   | Search (variant)               | The onboarding filter with the picker open                                  | Browse | Catalogue        |
| `app/viewer/evidence/styles`                 | Comparison evidence            | Welcome in Side by side: the matched stylesheet, then the excluded one      | Browse | Browse           |
| `app/viewer/evidence/styles/unresolved`      | Comparison evidence (variant)  | A stylesheet change that can apply anywhere on Welcome                      | Browse | Browse           |
| `app/viewer/evidence/styles/unnamed`         | Comparison evidence (variant)  | The same reach with no style name, so no list follows                       | Browse | Browse           |
| `app/viewer/evidence/styles/excluded`        | Comparison evidence (variant)  | The same branch in All: Welcome's Changes section in Current                | Browse | Browse           |
| `app/viewer/evidence/unchanged`              | Comparison evidence            | Details outside Changes, on a branch with an excluded stylesheet            | Browse | Browse, expanded |
| `app/viewer/evidence/unchanged/action`       | Comparison evidence (variant)  | The unmodified Action, outside Changes, on its stylesheet branch            | Browse | Browse, expanded |
| `app/viewer/evidence/page`                   | Comparison evidence            | The changed Getting started page: its Changes section names each stylesheet | Browse | Browse           |
| `app/viewer/evidence/ignored`                | Comparison evidence            | Welcome with only excluded content changed, outside Changes                 | Browse | Browse, expanded |

## Loading And Recovery

- The three startup states of `app/viewer/loading/catalogue` depict the
  shell before its catalogue index arrives, the index failure, and the version
  failure of the [viewer namespace](./mokly-viewer-namespace.md), under
  [shell delivery](./mokly-shell-delivery.md). The reader's appearance applies
  before the catalogue arrives, so they render in both schemes too.
- `app/viewer/loading/entry` depicts the stage while the selected entry's
  detail loads and its frames are late, and after the detail failed. Its
  states show Welcome, a screen, and the Action, a component. They keep the
  catalogue and the Browse tab. The Browse tab's head waits for the detail,
  as the [Canvas family rules](./mokly-shell-canvas-inventory.md#family-rules)
  say.
- While the detail loads, the section shows from the catalogue index, with
  the zoom pill on desktop and Fit in the dock on a phone. Each frame is a
  [late frame](./mokly-shell-device-chrome.md#canvas-frames). The parent
  entry and `component` depict a first page load, so each frame shows the
  `Loading…` note alone. `switch` depicts a switch from Details to Welcome,
  so each frame dims Details' page under the note.
- After the detail failed, the stage holds the failure with Try again in
  place of the section. The canvas then holds no section, so the `failed`
  states draw no zoom pill on desktop and no Fit in the dock on a phone, as
  the [canvas stage](./mokly-shell-canvas-stage.md#canvas) requires.
- `live-failed` depicts Welcome on Browse after its live screens did not
  start. Each frame keeps its static page, clear and open to input, and holds
  a note at its bottom with Try again, which opens `app/viewer/overview`.
- The Changes states keep the filter, the count slot and the tree in their
  places, so nothing moves when the result arrives, under the
  [catalogue panel design](./mokly-shell-design-navigation.md#catalogue-panel).
  Entries carry no change status until the comparison is ready, so Welcome has
  no Changes section and no change stepper while Changes checks, prepares or is
  unavailable.
- `app/viewer/loading/missing` names the requested path and links to the
  catalogue home. The catalogue stays beside it. Nothing is selected, so no
  right panel shows.

## Search And Evidence

- The search states open the row of the search field in the catalogue. On a
  phone they open the catalogue sheet, which holds it.
- The tag search states agree on the query, the picker, the tag chips of the
  Browse tab and the catalogue rows. A filter keeps the rows that declare its
  tag. The forms filter keeps the Action, because its definition declares
  `forms`.
- The comparison evidence states depict branches of their own, which the
  [depicted catalogue](./mokly-shell-design-catalogue.md#depicted-branches)
  names. [Changes and evidence](./mokly-component-inspector-design.md#changes-and-evidence)
  says which entries show evidence. The [CSS evidence in the shell](./mokly-css-evidence-shell.md)
  and the [CSS evidence presentation](./mokly-css-evidence-presentation.md)
  give the words of the evidence.
- `app/viewer/evidence/styles` and each of its variants list one
  stylesheet with outcomes, whose card starts open.
  `app/viewer/evidence/page` lists two, so both of its cards start closed.
- The comparison details of a Changes section are a closed fold. The states of
  `app/viewer/evidence/styles` and `app/viewer/evidence/page` draw it open,
  because the evidence is their subject.
- A page is read whole and never compared, so the Changes section of
  `app/viewer/evidence/page` holds the comparison details and no compare modes.

## Use Case And Removed Entries

These rules apply to the Use cases entries and the removed entries of the
Change outcomes folder, which the
[Canvas inventory](./mokly-shell-canvas-inventory.md#inventory) lists.

- `app/viewer/flows/tour` depicts the Example tour of the canonical branch
  as one section of two step frames, Welcome and then Details, under the
  [use case](./mokly-shell-canvas-use-case.md) rules. The branch
  changed both step screens, so Changes lists the tour, and its Changes
  section links each changed step. Its saved variants show Mobile, Dark, and every
  view in the Frames filter, and pick the second step in the phone's frame picker. Its
  `loading` and `failed` variants show the tour while its details load and
  after they failed. While they load, its step frames show from the index.
- The removed outcomes depict a removed entry's previous version under the
  [removed previews](./mokly-removed-previews.md#behavior) rules. Their
  `long`, `loading`, `unavailable` and `no-view` states show other removed
  entries of the parent's Changes list, each selected the way a reader
  selects it. The
  [depicted catalogue](./mokly-shell-design-catalogue.md#depicted-branches)
  names their branches.
- The `loading` and `unavailable` states of the removed screen and the removed
  variant show Browse while the previous version of Invite, Archive or Save
  failed loads, and after it failed. A removed screen's previous version comes
  with its detail, so the stage and the head wait and fail together. Each Try
  again of Save failed opens its `loading` state. No artboard shows Archive
  loading, so each of its Try again controls is a picture.
- A removed page or document loads its reading frame apart from its detail.
  So the `detail-loading` and `detail-unavailable` states of the removed
  document show Payment terms' previous version while its head waits for the
  detail, and after the detail failed. The stage holds no Try again, and the
  head's Try again opens the `detail-loading` state.
- While a previous version loads, or after it failed, the canvas holds that
  state in place of the section, so the artboard draws no zoom pill and no
  dock Fit, while it keeps the change stepper.
- Served and built previews are identical, so no static-delivery state is
  designed.

## Related Docs

- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Depicted design catalogue](./mokly-shell-design-catalogue.md)
- [Shell delivery](./mokly-shell-delivery.md)
- [Shell navigation design](./mokly-shell-design-navigation.md)
- [CSS evidence in the shell](./mokly-css-evidence-shell.md)
- [Removed content previews](./mokly-removed-previews.md)
